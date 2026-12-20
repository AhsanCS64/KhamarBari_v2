import kb from './knowledge.json' with { type: 'json' }
import { z } from 'zod'
import { env } from '../config/env.js'
import { systemInstruction } from './prompt.js'
import { normalize, plainReply, restricted, languages, language, requestedMetric, metrics, matchFaq, countText, asksAboutCreator, capabilityQuestion } from './policy.js'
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
const choice = z.object({
  language: lang,
  topics: z.array(topic).min(1).max(2),
  text: z.string().min(1).max(1600),
}).strict()
const routeName = 'select_answer'

const route = {
  name: routeName, description: 'Select reviewed topics, answer language and a concise grounded reply. ' +
    topics.map(key => key + '=' + kb[key].keywords.split('|').slice(0, 3).join('/')).join(', '),
  parameters: { type: 'OBJECT', properties: {
    language: { type: 'STRING', enum: languages },
    topics: { type: 'ARRAY', items: { type: 'STRING', enum: topics }, minItems: 1, maxItems: 2 },
    text: { type: 'STRING', description: 'A natural, concise answer using only the supplied approved answer text.' },
  }, required: ['language', 'topics', 'text'] },
}

async function generate(input) {
  const { GoogleGenAI } = await import('@google/genai')
  // Gemini requires a request deadline of at least 10 seconds.
  const timeout = 12000
  const ai = new GoogleGenAI({ apiKey: env.chatbot.key, httpOptions: { timeout, retryOptions: { attempts: 1 } } })
  const response = await ai.models.generateContent({
    model: env.chatbot.model,
    contents: JSON.stringify({
      question: input.message,
      recentTopics: input.previous,
      priorLanguage: input.language,
      approvedAnswers: Object.fromEntries(topics.map(id => [id, {
        en: kb[id].en, bn: kb[id].bn, latin: kb[id].latin,
      }])),
    }),
    config: {
      systemInstruction, maxOutputTokens: 768, abortSignal: AbortSignal.timeout(timeout + 500),
      tools: [{ functionDeclarations: [route] }],
      toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [routeName] } },
    },
  })
  return response.functionCalls
}

function render(ids, language, mode, text) {
  const rows = ids.map(id => kb[id])
  return reply.parse({
    text: text || rows.map(row => row[language]).join('\n\n'),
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
  const metric = requestedMetric(input.message, input.previous)
  const locale = language(input.message, input.language)
  const faq = matchFaq(kb, input.message, input.previous)
  if (['greeting', 'thanks', 'identity'].includes(faq) || capabilityQuestion(input.message)) return fallback(input)
  try {
    if (metric) {
      const value = await read(metric)
      if (!Number.isSafeInteger(value) || value < 0) return fallback(input)
      if (metric === 'users' && (value < 20 || value % 10)) return fallback(input)
      return reply.parse({ text: countText(metric, value, locale), language: locale, topics: [metric], links: [], mode: 'stats' })
    }
    const calls = await invoke(input)
    if (!Array.isArray(calls) || calls.length !== 1) return fallback(input)
    const call = calls[0]
    if (call.name !== routeName) return fallback(input)
    const result = choice.parse(call.args)
    if (result.topics.includes('decline')) return render(['decline'], locale, 'refusal')
    return render([...new Set(result.topics)], /[\p{Script=Bengali}&&\p{L}]/v.test(input.message) ? 'bn' : result.language,
      'assistant', plainReply(result.text))
  } catch {
    return fallback(input)
  }
}
