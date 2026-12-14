import { apiFetch } from '@/lib/api'
import { canAccess } from '@/lib/access'

const topics = {
  branches: /\b(branch(es)?|branc[h]?gulo)\b|শাখা|ব্রাঞ্চ/,
  enclosures: /enclosure|occupancy|capacity|pens?\b|sheds?\b|খোঁয়াড়|ঘের|শেড|এনক্লোজার|ধারণক্ষমতা/,
  animals: /animal|livestock|herd|sick|healthy|health|poshu|পশু|প্রাণী|অসুস্থ|সুস্থ/,
  sales: /\bsales?\b|sold|revenue|income|receivable|outstanding|bikri|বিক্র|বেচা|আয়|পাওনা/,
  expenses: /expense|cost|profit|loss|spending|spent|net income|khoroch|lav\b|khoro[cj]|খরচ|ব্যয়|লাভ|ক্ষতি/,
  inventory: /inventory|stock|supplies|মজু[দত]|স্টক|ইনভেন্টরি/,
  workers: /worker|employee|attendance|present|absent|শ্রমিক|কর্মী|হাজিরা|উপস্থিত/,
  staff: /staff|স্টাফ/,
  orders: /order|অর্ডার/,
  utilities: /utilit|bills?|বিল|ইউটিলিটি/,
  crops: /crop|fields?\b|ফসল|জমি/,
  production: /production|produced|output|milk|eggs?|দুধ|ডিম|উৎপাদন|dudh|\bdim\b/,
}

const periods = [
  ['yesterday', /yesterday|গতকাল|gotokal/],
  ['lastMonth', /last month|previous month|গত মাস|গতমাস/],
  ['month', /this month|monthly|এ মাস|এই মাস|চলতি মাস|ei mash/],
  ['thirty', /30 days?|৩০ দিন/],
  ['seven', /7 days?|last week|৭ দিন/],
  ['week', /this week|weekly|এই সপ্তাহ|এ সপ্তাহ/],
  ['year', /this year|year to date|এ বছর|এই বছর/],
  ['today', /today|আজ|ajke|\baj\b/],
]

const labels = {
  branches: ['Active branches across your farm', 'খামারের মোট সক্রিয় শাখা'],
  enclosures: ['Enclosures', 'এনক্লোজার'], capacity: ['Capacity', 'ধারণক্ষমতা'], occupied: ['Occupied', 'ব্যবহৃত স্থান'],
  animals: ['Livestock', 'মোট পশুপাখি'], healthy: ['Healthy', 'সুস্থ'], watch: ['Under observation', 'পর্যবেক্ষণে'], affected: ['Affected', 'অসুস্থ'],
  inventory: ['Inventory items', 'মজুত পণ্য'], low: ['At or below minimum', 'ন্যূনতম সীমায় বা নিচে'], empty: ['Out of stock', 'মজুত শেষ'],
  workers: ['Active workers', 'সক্রিয় কর্মী'], attendance: ['Attendance entries', 'হাজিরা রেকর্ড'],
  present: ['Present', 'উপস্থিত'], absent: ['Absent', 'অনুপস্থিত'], leave: ['Leave', 'ছুটি'], half: ['Half days', 'অর্ধদিবস'],
  staff: ['Staff accounts', 'স্টাফ অ্যাকাউন্ট'], active: ['Active', 'সক্রিয়'], pending: ['Pending', 'অপেক্ষমাণ'], inactive: ['Inactive', 'নিষ্ক্রিয়'],
  orders: ['Buyer orders', 'ক্রেতার অর্ডার'], confirmed: ['Confirmed', 'নিশ্চিত'], ready: ['Ready', 'প্রস্তুত'],
  fulfilled: ['Fulfilled', 'সম্পন্ন'], producing: ['In production', 'উৎপাদন চলছে'], cancelled: ['Cancelled', 'বাতিল'], draft: ['Draft', 'খসড়া'],
  utilities: ['Utility bills', 'ইউটিলিটি বিল'], overdue: ['Overdue', 'মেয়াদোত্তীর্ণ'], paid: ['Paid', 'পরিশোধিত'], unpaid: ['Unpaid bills', 'বকেয়া বিল'],
  fields: ['Fields', 'জমি'], crops: ['Crop cycles', 'ফসল চক্র'], planned: ['Planned', 'পরিকল্পিত'], growing: ['Growing', 'চলমান'], completed: ['Completed', 'সম্পন্ন'],
  production: ['Production entries', 'উৎপাদন রেকর্ড'], milk: ['Milk (L)', 'দুধ (লিটার)'], eggs: ['Eggs', 'ডিম'],
  invoices: ['Sales entries', 'বিক্রির রেকর্ড'], sales: ['Total sales', 'মোট বিক্রি'], received: ['Paid on these sales', 'এই বিক্রির পরিশোধিত অর্থ'], due: ['Outstanding', 'বকেয়া'],
  expenses: ['Total expenses', 'মোট খরচ'], net: ['Sales less expenses', 'বিক্রি থেকে খরচ বাদে'],
}
const currency = new Set(['sales', 'received', 'due', 'expenses', 'net', 'unpaid'])
const dated = new Set(['sales', 'expenses', 'workers', 'production'])

export function farmQuestion(message, history, user) {
  const q = message.normalize('NFC').toLowerCase()
  if (/how (do|can|should|to)|কীভাবে|কিভাবে|kivabe|kibhabe|who (made|created|developed)|registered farms/.test(q)) return null
  const period = periods.find(([, pattern]) => pattern.test(q))?.[0]
  const overview = /farm summary|dashboard summary|overview|farm report|সারাংশ|এক নজরে/.test(q)
  let sections = Object.keys(topics).filter(key => overview ? canAccess(user, key) : topics[key].test(q))
  if (!sections.length && period) sections = history.at(-1)?.answer?.sections || []
  if (!sections.length) return null
  return { sections, period: period || 'today' }
}

export async function farmAnswer(question, branchId, message, bn, signal) {
  const bangla = /[\u0980-\u09ff]/.test(message) || bn
  const language = bangla ? 'bn' : 'en'
  const { sections } = question
  const reply = { mode: 'farm', language, links: [], topics: [], sections }
  try {
    const data = await apiFetch('/dashboard/chashi', {
      method: 'POST', signal, cache: 'no-store', body: JSON.stringify({ ...question, branchId }),
    })
    const number = new Intl.NumberFormat(bangla ? 'bn-BD' : 'en-BD', { maximumFractionDigits: 2 })
    const scope = data.allBranches ? ['All branches', 'সব শাখা'] : ['Selected branch', 'নির্বাচিত শাখা']
    const range = data.from === data.to ? data.from : data.from + ' – ' + data.to
    const blocks = sections.map(section => {
      const lines = []
      if (dated.has(section)) lines.push(range)
      for (const [key, value] of Object.entries(data.results[section])) {
        const countLabel = { sales: 'invoices', workers: 'attendance' }[section] || section
        const id = key === 'count' ? countLabel : key
        const label = labels[id][bangla ? 1 : 0]
        const amount = (currency.has(id) ? '৳' : '') + number.format(value)
        lines.push(label + ' **' + amount + '**')
      }
      return lines.join('\n')
    })
    const heading = sections.length === 1 && sections[0] === 'branches' ? '' : scope[bangla ? 1 : 0] + '\n'
    return { ...reply, text: heading + blocks.join('\n\n') }
  } catch (error) {
    if (signal.aborted) throw error
    const text = bangla ? 'তথ্য পাওয়া যায়নি। আপনার অনুমতি ও সংযোগ যাচাই করুন।' : 'I couldn’t load those figures. Check your access and connection.'
    return { ...reply, text }
  }
}
