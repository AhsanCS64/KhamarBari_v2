import kb from './knowledge.json' with { type: 'json' }
import { z } from 'zod'
import { env } from '../config/env.js'
import { systemInstruction } from './prompt.js'
import { normalize, restricted, languages, language, requestedMetric, metrics, matchFaq, countText, asksAboutCreator } from './policy.js'
import { readPublicTotal } from './statistics.js'

const topics = Object.keys(kb)
const topic = z.enum(topics)
const lang = z.enum(languages)
const label = z.enum([...topics, ...metrics])
export const request = z.object({
  message: z.string().max(500).transform(normalize).pipe(z.string().min(1)),
  previous: z.array(label).max(6).default([]),
  language: lang.default('en'),
}).strict()

const linkIds = [
  'features', 'about', 'signup', 'login', 'recovery', 'contact', 'scene',
  'portfolio', 'github', 'linkedin', 'adnanGithub', 'adnanLinkedin', 'hemeGithub', 'hemeLinkedin',
]
const reply = z.object({
  text: z.string().min(1).max(1800),
  links: z.array(z.enum(linkIds)).max(linkIds.length),
  topics: z.array(label).min(1).max(2),
  language: lang,
  mode: z.enum(['faq', 'assistant', 'stats', 'refusal']),
}).strict()
const choice = z.object({ language: lang, topics: z.array(topic).min(1).max(2) }).strict()
const routeName = 'select_answer'
const toolNames = { farms: 'public_farm_total', users: 'public_user_total' }
const route = {
  name: routeName, description: 'Select reviewed answers and language. ' +
    topics.map(key => key + '=' + kb[key].keywords.split('|').slice(0, 3).join('/')).join(', '),
  parameters: { type: 'OBJECT', properties: {
    language: { type: 'STRING', enum: languages },
    topics: { type: 'ARRAY', items: { type: 'STRING', enum: topics }, minItems: 1, maxItems: 2 },
  }, required: ['language', 'topics'] },
}

export function plan(input) {
  const metric = requestedMetric(input.message, input.previous)
  const declarations = metric ? [] : [route]
  if (metric) declarations.push({ name: toolNames[metric], description: 'Return a platform-wide active ' + metric + ' total without filters.' })
  return { metric, declarations }
}

async function generate(input, declarations) {
  const { GoogleGenAI } = await import('@google/genai')
  // Gemini requires a request deadline of at least 10 seconds.
  const timeout = 12000
  const ai = new GoogleGenAI({ apiKey: env.chatbot.key, httpOptions: { timeout, retryOptions: { attempts: 1 } } })
  const response = await ai.models.generateContent({
    model: env.chatbot.model,
    contents: JSON.stringify({ question: input.message, recentTopics: input.previous, priorLanguage: input.language }),
    config: {
      systemInstruction, maxOutputTokens: 256, abortSignal: AbortSignal.timeout(timeout + 500),
      tools: [{ functionDeclarations: declarations }],
      toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: declarations.map(d => d.name) } },
    },
  })
  return response.functionCalls
}

function render(ids, language, mode) {
  const rows = ids.map(id => kb[id])
  return reply.parse({
    text: rows.map(row => row[language]).join('\n\n'),
    links: [...new Set(rows.flatMap(row => row.links))],
    topics: ids, language, mode,
  })
}
export function fallback(input) {
  const id = matchFaq(kb, input.message, input.previous)
  const response = render([id], language(input.message, input.language), id === 'decline' ? 'refusal' : 'faq')
  const requested = requestedMetric(input.message, input.previous)
  if (requested && id === 'unavailable') response.topics = [requested]
  return response
}

export async function answer(input, invoke = generate, read = readPublicTotal) {
  if (restricted(input.message) || asksAboutCreator(input.message)) return fallback(input)
  const { metric, declarations } = plan(input)
  const locale = language(input.message, input.language)
  try {
    const calls = await invoke(input, declarations)
    if (!Array.isArray(calls) || calls.length !== 1) return fallback(input)
    const call = calls[0]
    if (metric && call.name === toolNames[metric] && z.object({}).strict().safeParse(call.args ?? {}).success) {
      const value = await read(metric)
      if (!Number.isSafeInteger(value) || value < 20 || value % 10) return fallback(input)
      return reply.parse({ text: countText(metric, value, locale), language: locale, topics: [metric], links: [], mode: 'stats' })
    }
    if (metric || call.name !== routeName) return fallback(input)
    const result = choice.parse(call.args)
    if (result.topics.includes('decline')) return render(['decline'], locale, 'refusal')
    return render([...new Set(result.topics)], /[\u0980-\u09ff]/u.test(input.message) ? 'bn' : result.language, 'assistant')
  } catch {
    return fallback(input)
  }
}
