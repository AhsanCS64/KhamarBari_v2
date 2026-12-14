import { z } from 'zod'

export const links = {
  signup: ['/signup', 'Create farm account', 'অ্যাকাউন্ট খুলুন'],
  login: ['/login', 'Sign in', 'লগইন'],
  recovery: ['/forgot-password', 'Access help', 'লগইন সহায়তা'],
  contact: ['/contact', 'Contact', 'যোগাযোগ'],
  features: ['/#features', 'Features', 'সুবিধা'],
  about: ['/about', 'Meet the team', 'আমাদের দল'],
  scene: ['/farm-scene', 'Explore farm', 'খামার দেখুন'],
  portfolio: ['https://ahsanhabibkushal.vercel.app/', 'Portfolio'],
  github: ['https://github.com/AhsanCS64', 'GitHub'],
  linkedin: ['https://www.linkedin.com/in/h-m-ahsan-habib-kushal-0263731a1/', 'LinkedIn'],
}
const response = z.object({
  text: z.string().min(1).max(1800),
  topics: z.array(z.string().regex(/^[a-z]{2,24}$/)).min(1).max(2),
  links: z.array(z.enum(Object.keys(links))).max(8),
  language: z.enum(['en', 'bn', 'latin']),
  mode: z.enum(['faq', 'refusal', 'stats', 'assistant']),
}).strict()

const base = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/+$/, '')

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

// Browser-only help even when the API cannot be reached.
export function offline(message, bn) {
  const bangla = /[\u0980-\u09ff]/u.test(message) || (bn && !/[a-z]/i.test(message))
  const latin = /\b(ki|kivabe|koto|koyta|kori|amar|khamar|shuru|korbo|ke|ache|banai|murgi)\b/i.test(message)
  const lang = bangla ? 'bn' : latin ? 'latin' : 'en'
  const row = /how many|কত|কয়|koto|koyta|\bcount\b/i.test(message)
    ? ['Live totals are unavailable.', 'এখন মোট সংখ্যা পাওয়া যাচ্ছে না।', 'Ekhon total pawa jacche na.', []]
    : /register|signup|sign up|create (?:an? )?(?:farm )?account|start|খুল|শুরু|নিবন্ধন|অ্যাকাউন্ট তৈরি|khul|shuru/i.test(message)
      ? ['Enter farm details, then owner details on signup. Sign in to add a branch.', 'নিবন্ধন পাতায় খামার ও মালিকের তথ্য দিন। লগইন করে শাখা যোগ করুন।', 'Signup-e farm ar owner-er details din. Login kore branch add korun.', ['signup']]
      : /creator|develop|built|made|বানিয়|তৈরি|banai/i.test(message)
        ? ['H M Ahsan Habib Kushal is the lead developer and co-founder.', 'প্রধান ডেভেলপার ও সহপ্রতিষ্ঠাতা এইচ এম আহসান হাবিব কুশল।', 'Lead developer ar co-founder holen H M Ahsan Habib Kushal.', ['about','portfolio']]
        : ['Track livestock, crops, stock, workers, sales and expenses by branch.', 'শাখা অনুযায়ী পশুপাখি, ফসল, মজুত, কর্মী, বিক্রি ও খরচের হিসাব রাখুন।', 'Branch onujayi poshupakhi, foshol, stock, kormi, bikri ar khoroch track korun.', ['features','contact']]
  return { text: row[bangla ? 1 : latin ? 2 : 0], links: row[3], mode: 'offline', language: lang, topics: [] }
}
