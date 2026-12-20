import { z } from 'zod'
import { apiFetch, queryString } from '@/lib/api'
import { farmAnswer } from './farmAnswers'
import { allowed, destination, enclosureLookupName, verifiedFallbackQuestion } from './farmQuestions'
import { agentAnswer, agentRequest, roleAccessAnswer } from './agentAnswer'
import { teamProfiles } from '@/lib/teamProfiles'
import en from '@/i18n/en.json'
import bn from '@/i18n/bn.json'

export const links = {
  signup: ['/signup', 'Create farm account', 'অ্যাকাউন্ট খুলুন'],
  login: ['/login', 'Sign in', 'লগইন'],
  recovery: ['/forgot-password', 'Access help', 'লগইন সহায়তা'],
  contact: ['/contact', 'Contact', 'যোগাযোগ'],
  features: ['/#features', 'Features', 'সুবিধা'],
  about: ['/about', 'Meet the team', 'আমাদের দল'],
  scene: ['/farm-scene', 'Explore farm', 'খামার দেখুন'],
  portfolio: ['https://ahsanhabibkushal.vercel.app/', 'Kushal’s portfolio', 'কুশলের পোর্টফোলিও'],
  github: [teamProfiles.kushal.github, 'Kushal’s GitHub', 'কুশলের GitHub'],
  linkedin: [teamProfiles.kushal.linkedin, 'Kushal’s LinkedIn', 'কুশলের LinkedIn'],
  adnanGithub: [teamProfiles.adnan.github, 'Adnan’s GitHub', 'আদনানের GitHub'],
  adnanLinkedin: [teamProfiles.adnan.linkedin, 'Adnan’s LinkedIn', 'আদনানের LinkedIn'],
  hemeGithub: [teamProfiles.heme.github, 'Homayra’s GitHub', 'হিমির GitHub'],
  hemeLinkedin: [teamProfiles.heme.linkedin, 'Homayra’s LinkedIn', 'হিমির LinkedIn'],
}
const linkIds = Object.keys(links)
const teamLinks = ['about', 'portfolio', 'github', 'linkedin', 'adnanGithub', 'adnanLinkedin', 'hemeGithub', 'hemeLinkedin']
const response = z.object({
  text: z.string().min(1).max(1800),
  topics: z.array(z.string().regex(/^[a-z]{2,24}$/)).min(1).max(2),
  links: z.array(z.enum(linkIds)).max(linkIds.length),
  language: z.enum(['en', 'bn', 'latin']),
  mode: z.enum(['faq', 'refusal', 'stats', 'assistant']),
}).strict()

const base = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/+$/, '')

export async function askDashboard(message, history, user, branchId, bn, signal) {
  const result = await apiFetch('/dashboard/chashi/ask', {
    method: 'POST', signal, cache: 'no-store',
    body: JSON.stringify(agentRequest(message, history, branchId, bn)),
  })
  const language = result.language || (bn ? 'bn' : 'en')
  const local = { mode: 'farm', language, links: [], topics: [] }
  if (result.mode === 'blocked') return {
    ...local, text: {
      bn: 'ব্যক্তিগত তথ্য, পাসওয়ার্ড বা লিংক বাদ দিয়ে খামারের প্রশ্নটি আবার লিখুন।',
      latin: 'Private details, password ba link bad diye proshnota abar likhun.',
      en: 'Please rephrase your farm question without private details, passwords or links.',
    }[language],
  }
  if (result.mode !== 'fallback') return agentAnswer(result, message, bn, linkIds)

  // Retain local reports when Gemini is unavailable.
  const enclosureName = enclosureLookupName(message)
  if (enclosureName) {
    if (!allowed(user, 'enclosures')) return farmAnswer({ kind: 'access' }, message, bn)
    const search = enclosureName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const query = queryString({ branchId, search, includeCounts: true })
    const { enclosures = [] } = await apiFetch('/enclosures' + query, { signal, cache: 'no-store' })
    const normalize = value => value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
    const matches = enclosures.filter(enclosure => normalize(enclosure.name) === normalize(enclosureName))
    const routes = [destination(user, 'enclosures')].filter(Boolean)
    const bangla = /[\u0980-\u09ff]/.test(message) || bn
    const reply = { mode: 'farm', language: bangla ? 'bn' : 'en', links: [], topics: ['enclosures'], routes }
    if (!matches.length) return {
      ...reply, text: bangla ? `“${enclosureName}” নামে কোনো এনক্লোজার পাইনি।`
        : `I couldn't find an accessible enclosure named “${enclosureName}”.`,
    }
    if (matches.length > 1) return {
      ...reply, text: bangla ? `“${enclosureName}” নামে একাধিক এনক্লোজার আছে। নির্দিষ্ট শাখা বেছে নিয়ে আবার জিজ্ঞাসা করুন।`
        : `I found more than one enclosure named “${enclosureName}”. Select a branch and ask again.`,
    }
    const enclosure = matches[0]
    const number = new Intl.NumberFormat(bangla ? 'bn-BD' : 'en-BD')
    const capacity = Number(enclosure.capacity) || 0
    const occupied = Math.max(Number(enclosure.occupied) || 0, Number(enclosure.taggedCount) || 0)
    const percent = capacity ? Math.round(occupied * 100 / capacity) : 0
    const details = bangla
      ? [`**${enclosure.name}**`, `প্রজাতি: ${enclosure.speciesId}`,
        enclosure.speciesNote && `জাত/বিবরণ: ${enclosure.speciesNote}`,
        enclosure.type && `ধরন: ${enclosure.type}`,
        enclosure.barnId && `অবস্থান: ${enclosure.barnId}`,
        `দখল: ${number.format(occupied)} / ${number.format(capacity)} (${number.format(percent)}%)`,
        `স্বাস্থ্য: ${enclosure.health || 'unknown'}`, `অসুস্থ পশু: ${number.format(Number(enclosure.sickCount) || 0)}`,
        enclosure.lastCheck && `সর্বশেষ পরীক্ষা: ${enclosure.lastCheck}`]
      : [`**${enclosure.name}**`, `Species: ${enclosure.speciesId}`,
        enclosure.speciesNote && `Breed/details: ${enclosure.speciesNote}`,
        enclosure.type && `Type: ${enclosure.type}`,
        enclosure.barnId && `Location: ${enclosure.barnId}`,
        `Occupied: ${number.format(occupied)} / ${number.format(capacity)} (${number.format(percent)}%)`,
        `Health: ${enclosure.health || 'unknown'}`, `Sick animals: ${number.format(Number(enclosure.sickCount) || 0)}`,
        enclosure.lastCheck && `Last checked: ${enclosure.lastCheck}`]
    return { ...reply, text: details.filter(Boolean).join('\n') }
  }
  const question = verifiedFallbackQuestion(message, history, user, branchId)
  if (question) {
    if (question.kind === 'access') return roleAccessAnswer(language)
    const answer = await askFarm(question, branchId, message, bn, signal)
    return { ...answer, reason: result.reason, partial: Boolean(answer.report), canRetry: Boolean(answer.report) }
  }
  if (asksAboutCreator(message)) return offline(message, bn)
  return {
    ...local, reason: result.reason, help: true, canRetry: true, text: bn
      ? 'এখন আপনার প্রশ্নের নির্ভরযোগ্য উত্তর দিতে পারছি না। নিচে যে হিসাবগুলো দেখতে পারি, তার কিছু উদাহরণ আছে।'
      : language === 'latin' ? 'Ekhon ei proshner thik uttor dite parchhi na. Niche je reportgulo dekhte pari tar kichhu udahoron ache.'
        : 'I couldn’t answer this question reliably right now. You can retry it or choose one of the reports below.',
  }
}

// The offline interpreter uses only structured filters for its authenticated read.
export async function askFarm(question, branchId, message, bn, signal) {
  if (question.kind) return farmAnswer(question, message, bn)
  const { sections, period, compareTo, product, species, alerts, summary, ranking } = question
  const data = await apiFetch('/dashboard/chashi', {
    method: 'POST', signal, cache: 'no-store',
    body: JSON.stringify({ sections, period, branchId, compareTo, product, species, alerts, summary, ranking, localSummary: true, language: bn ? 'bn' : 'en' }),
  })
  return farmAnswer(question, message, bn, data)
}

export async function ask(message, turns, language, signal) {
  const previous = turns.flatMap(turn => turn.answer?.topics || []).slice(-6)
  const result = await fetch(base + '/chatbot/message', {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
    referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ message, previous, language: turns.at(-1)?.answer?.language || language }),
  })
  if (!result.ok) throw new Error(String(result.status))
  return response.parse(await result.json())
}

function teamCredits({ kushal, adnan, heme }) {
  return [kushal, adnan, heme].map(({ name, role }) => `**${name}**\n${role}`).join('\n\n')
}

const team = teamCredits(en.home.founders)
const teamBn = teamCredits(bn.home.founders)

function asksAboutCreator(text) {
  text = text.replace(/^(?:chashi|চাষি|চাষী)[,!，]\s*/iu, '')
  const subject = /\b(?:chashi|chasi|chatbot|assistant|bot)\b|চাষি|চাষী|চ্যাটবট/iu.test(text)
  const creation = /\b(?:made|built|created|creators?|makers?|develop(?:ed|ers?)?|designed|programmed|banai\w*|baniye\w*|toiri|tori)\b|তৈরি|তৈরী|বানিয়|বানান|বানাই|নির্মাতা|স্রষ্টা|ডেভেলপ/iu.test(text)
  if (subject && creation) return true
  if (/khamar\s*bari|খামারবাড়ি/iu.test(text)) return false
  return /\b(?:made|built|created|developed|designed|programmed) you\b|\byour (?:creator|developer|maker)\b/i.test(text)
    || (creation && /\b(?:tomake|tomar|apnake|apnar)\b|তোমাকে|তোমার|আপনাকে|আপনার/iu.test(text))
}

// Browser-only help even when the API cannot be reached.
export function offline(message, bn) {
  const bangla = /[\u0980-\u09ff]/u.test(message) || (bn && !/[a-z]/i.test(message))
  const latin = /\b(ki|kivabe|koto|koyta|kori|amar|khamar|shuru|korbo|ke|ache|banai|murgi)\b/i.test(message)
  const lang = bangla ? 'bn' : latin ? 'latin' : 'en'
  if (asksAboutCreator(message.normalize('NFC'))) {
    const credits = {
      en: '**H. M. Ahsan Habib Kushal** created Chashi entirely on his own.',
      bn: '**এইচ এম আহসান হাবীব কুশল** একাই চাষি তৈরি করেছেন।',
      latin: '**H. M. Ahsan Habib Kushal** ekai Chashi toiri korechen.',
    }
    return { text: credits[lang], links: ['portfolio', 'github', 'linkedin'], mode: 'offline', language: lang, topics: [] }
  }
  const row = /how many|কত|কয়|koto|koyta|\bcount\b/i.test(message)
    ? ['Live totals are unavailable.', 'এখন মোট সংখ্যা পাওয়া যাচ্ছে না।', 'Ekhon total pawa jacche na.', []]
    : /register|signup|sign up|create (?:an? )?(?:farm )?account|start|খুল|শুরু|নিবন্ধন|অ্যাকাউন্ট তৈরি|khul|shuru/i.test(message)
      ? ['Enter farm details, then owner details on signup. Sign in to add a branch.', 'নিবন্ধন পাতায় খামার ও মালিকের তথ্য দিন। লগইন করে শাখা যোগ করুন।', 'Signup-e farm ar owner-er details din. Login kore branch add korun.', ['signup']]
      : /creator|develop|built|made|created|founder|github|linkedin|portfolio|kushal|adnan|homayra|\bheme\b|কুশল|আদনান|হুমায়রা|হিমি|হোমায়রা|হেমে|বানিয়|তৈরি|ডেভেলপার|নির্মাতা|banai/i.test(message.normalize('NFC'))
        ? [team, teamBn, team, teamLinks]
        : ['Track livestock, crops, stock, workers, sales and expenses by branch.', 'শাখা অনুযায়ী পশুপাখি, ফসল, মজুত, কর্মী, বিক্রি ও খরচের হিসাব রাখুন।', 'Branch onujayi poshupakhi, foshol, stock, kormi, bikri ar khoroch track korun.', ['features','contact']]
  return { text: row[bangla ? 1 : latin ? 2 : 0], links: row[3], mode: 'offline', language: lang, topics: [] }
}
