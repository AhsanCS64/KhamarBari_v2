import { canAccess } from '../../lib/access.js'
import { farmDate } from '../../lib/farmDates.js'
import { rankingQuestion } from './rankingQuestion.js'

export const dated = new Set(['sales', 'expenses', 'workers', 'production'])
const recordForms = { sales: 'sale', expenses: 'expense', production: 'production' }
export const attention = {
  animals: ['affected', 'watch'], inventory: ['low', 'empty', 'expired', 'expiring'],
  utilities: ['overdue', 'billsSoon'], orders: ['pastReadyBy', 'deliveries'],
  crops: ['harvestLate', 'harvestSoon'], reviews: ['pending', 'returned'],
  enclosures: ['full'], complaints: ['submitted', 'returned', 'forwarded'], staff: ['pending'],
}

export function isApplicationQuestion(message) {
  const q = message.normalize('NFC').toLowerCase()
  const topic = /\b(?:app|website|platform|software|khamarbari|chashi|feature|page|screen|menu|module|branch(?:es)?|account|profile|avatar|picture|photo|image|logo|register|signup|login|password|language|preferences|backup|export|mobile|phone|desktop|browser|offline|privacy|support|contact|role|permission|enclosure|habitat|shed|pen|pond|inventory|sales?|expenses?|productions?|livestock|animals?|workers?|staff|orders?|reports?|dashboard|crops?|complaints?|settings|cows?|goats?|chickens?|ducks?|sheep)\b|অ্যাপ|ওয়েবসাইট|ওয়েবসাইট|পেজ|পাতা|স্ক্রিন|মেনু|ফিচার|প্রোফাইল|ছবি|অবতার|লোগো|অ্যাকাউন্ট|নিবন্ধন|বিক্রি|খরচ|উৎপাদন|পশু|ফসল|মজুত|সেটিংস|ভাষা|মোবাইল|গোপনীয়তা|সহায়তা|শাখা/
  const intent = /\b(?:app|website|platform|software)\b|\b(?:dedicated|which|what|where|page|screen|menu|module|feature)\b|\b(?:how (?:do|does|can)|how to|can i|could i|can we|is there|is it possible to|does (?:this|the) app|what does (?:this|the) app|tell me about|explain|describe)\b|কোথায়|কোথায়|কোন|কীভাবে|কিভাবে|আছে কি|পারি কি|পারব কি|বলুন|ব্যাখ্যা|অ্যাপ|পেজ|ফিচার|kivabe|kibhabe|kothay|kothai/
  const capability = /\b(?:can i|could i|how do i|how can i|how to|where do i|where can i)\b/
  const liveData = /\b(?:how man[iy]|how much|number of|count|total|today|yesterday|last (?:\d+|week|month|year)|this (?:week|month|year)|compare|most|least|highest|lowest|top|best|worst|show me my|my (?:sales|income|expenses?|profit|cows?|goats?|animals?|branches?))\b|কত|কয়টি|কয়টি|মোট|আজ|গত সপ্তাহ|গত মাস|সর্বোচ্চ|সর্বনিম্ন|সবচেয়ে বেশি|সবচেয়ে বেশি/
  return (topic.test(q) && intent.test(q) || capability.test(q)) && !liveData.test(q)
}

export const animalSpecies = {
  cow: { pattern: /\b(?:cow|cows|cattle|goru)\b|গরু|গাভী/, en: 'cow', plural: 'cows', bn: 'গরু' },
  goat: { pattern: /\bgoats?\b|ছাগল/, en: 'goat', plural: 'goats', bn: 'ছাগল' },
  sheep: { pattern: /\b(?:sheep|lambs?)\b|ভেড়া|ভেড়া/, en: 'sheep', plural: 'sheep', bn: 'ভেড়া' },
  chicken: { pattern: /\b(?:chickens?|hens?|roosters?)\b|মুরগি|মুরগী/, en: 'chicken', plural: 'chickens', bn: 'মুরগি' },
  fish: { pattern: /\bfish\b|মাছ/, en: 'fish', plural: 'fish', bn: 'মাছ' },
  shrimp: { pattern: /\bshrimps?\b|চিংড়ি|চিংড়ি/, en: 'shrimp', plural: 'shrimp', bn: 'চিংড়ি' },
  rabbit: { pattern: /\brabbits?\b|খরগোশ/, en: 'rabbit', plural: 'rabbits', bn: 'খরগোশ' },
  duck: { pattern: /\bducks?\b|হাঁস/, en: 'duck', plural: 'ducks', bn: 'হাঁস' },
  buffalo: { pattern: /\bbuffalo(?:es)?\b|মহিষ/, en: 'buffalo', plural: 'buffaloes', bn: 'মহিষ' },
  goose: { pattern: /\b(?:goose|geese)\b|রাজহাঁস/, en: 'goose', plural: 'geese', bn: 'রাজহাঁস' },
  turkey: { pattern: /\bturkeys?\b|টার্কি/, en: 'turkey', plural: 'turkeys', bn: 'টার্কি' },
  quail: { pattern: /\bquails?\b|কোয়েল|কোয়েল/, en: 'quail', plural: 'quail', bn: 'কোয়েল' },
  pigeon: { pattern: /\bpigeons?\b|কবুতর|পায়রা|পায়রা/, en: 'pigeon', plural: 'pigeons', bn: 'কবুতর' },
  pig: { pattern: /\bpigs?\b|শূকর|শুকর/, en: 'pig', plural: 'pigs', bn: 'শূকর' },
  tilapia: { pattern: /\btilapia\b|তেলাপিয়া|তেলাপিয়া/, en: 'tilapia', plural: 'tilapia', bn: 'তেলাপিয়া' },
  carp: { pattern: /\bcarp\b|রুই|কাতলা|কার্প/, en: 'carp', plural: 'carp', bn: 'কার্প' },
  catfish: { pattern: /\bcatfish\b|পাঙ্গাস|শিং মাছ/, en: 'catfish', plural: 'catfish', bn: 'ক্যাটফিশ' },
  prawn: { pattern: /\bprawns?\b|\bgolda\b|গলদা/, en: 'prawn', plural: 'prawns', bn: 'গলদা চিংড়ি' },
  crab: { pattern: /\bcrabs?\b|কাঁকড়া|কাঁকড়া/, en: 'crab', plural: 'crabs', bn: 'কাঁকড়া' },
}

const topics = {
  sales: /\b(sales?|sells?|selling|sold|revenue|income|receivables?|outstanding|invoices?|bikri|bikroy|ay)\b|বিক্র|বেচা|আয়|পাওনা/,
  expenses: /\b(expenses?|costs?|profit|loss|spend(?:ing)?|spent|khoroc[hj]?|khoros|labh|lav)\b|net income|খরচ|ব্যয়|লাভ|ক্ষতি/,
  production: /\b(productions?|produce[ds]?|output|milk|eggs?|births?|deaths?|meat|seafood|dudh|dim|utpadon)\b|দুধ|ডিম|উৎপাদন|জন্ম|মৃত্যু|মাংস/,
  animals: /\b(animals?|livestock|herd|sick|healthy|health|poshu)\b|পশু|প্রাণী|অসুস্থ|সুস্থ/,
  inventory: /\b(inventory|stock|supplies|restock|expiry|expired|expiring|mojut|mojud)\b|মজু[দত]|স্টক|ইনভেন্টরি|মেয়াদ(?!োত্তীর্ণ বিল)/,
  workers: /\b(workers?|employees?|attendance|present|absent|hajira|kormi)\b|শ্রমিক|কর্মী|হাজিরা|উপস্থিত/,
  orders: /\b(orders?|deliveries|delivery)\b|অর্ডার|ডেলিভারি/,
  utilities: /\b(utilit\w+|bills?)\b|বিল|ইউটিলিটি/,
  crops: /\b(crops?|fields?|harvest\w*|foshol|fasol)\b|ফসল|জমি/,
  enclosures: /\b(enclosures?|occupancy|capacity|pens?|sheds?|ponds?)\b|খোঁয়াড়|ঘের|শেড|এনক্লোজার|ধারণক্ষমতা/,
  branches: /\b(branch(es)?|branchgulo)\b|শাখা|ব্রাঞ্চ/,
  staff: /\bstaff\b|স্টাফ/,
  complaints: /\b(complaints?|ovijog|obhijog)\b|অভিযোগ/,
  reviews: /\b(submissions?|approvals?|reviews?)\b|অনুমোদন|যাচাই/,
  tracker: /\b(tracker|forecasts?|readiness|on track|late orders?|orders? (?:are |will be )?late)\b|ট্র্যাকার|পূর্বাভাস/,
}
const products = {
  milk: /\b(milk|dudh)\b|দুধ/, egg: /\b(eggs?|dim)\b|ডিম/, fish: /\b(fish|seafood|mach)\b|মাছ/,
  harvest: /\b(crops?|harvest)\b|ফসল/, animal: /\b(animals?|livestock)\b|পশু/,
  beef: /\bbeef\b|গরুর মাংস/, mutton: /\bmutton\b|খাসির মাংস/, chicken_meat: /chicken meat|মুরগির মাংস/,
}

const periods = [
  ['allTime', /\b(?:lifetime|all[- ]time|since (?:the beginning|(?:i|we) started)|ever recorded)\b|শুরু থেকে|এখন পর্যন্ত/],
  ['yesterday', /\b(yesterday|gotokal|gatokal)\b|গতকাল/],
  ['lastMonth', /\b(last|previous) month\b|গত\s*মাস|goto mash/],
  ['month', /this month|monthly|এ(ই)? মাস|চলতি মাস|ei mash/],
  ['lastWeek', /\b(last|previous) week\b|গত\s*সপ্তাহ|goto shoptaho/],
  ['week', /this week|weekly|এ(ই)? সপ্তাহ|চলতি সপ্তাহ|ei shoptaho/],
  ['lastYear', /\b(last|previous) year\b|গত\s*বছর/],
  ['year', /this year|year to date|\bytd\b|এ(ই)? বছর/],
  ['today', /\b(today|ajke|aj|aaj)\b|আজ/],
]
const compareWords = /\b(compar\w*|vs|versus|changed?|difference|trend|increase[ds]?|decrease[ds]?|drop(?:ped)?|rise|fall|went up|went down|higher|lower|more than|less than)\b|তুলনা|পার্থক্য|বেড়েছে|কমেছে/
const outputTypes = {
  milk: products.milk, eggs: products.egg, fish: products.fish, harvest: /\bharvest(?:ed)?\b|ফসল/,
  births: /\bbirths?\b|জন্ম/, deaths: /\bdeaths?\b|মৃত্যু/, meat: /\bmeat\b|মাংস/,
}

// Local presentation hints only. The server still receives the fixed section/filter schema.
function focusFor(section, q) {
  if (section === 'production') {
    if (/\b(?:how man[iy]|number of|count(?: of)?|production (?:entries|records))\b/.test(q)) return 'count'
    const keys = Object.keys(outputTypes).filter(key => outputTypes[key].test(q))
    if (keys.includes('fish') && /fish harvest|মাছ আহরণ/.test(q)) return 'fish'
    if (keys.length === 1) return keys[0]
  }
  if (section === 'expenses' && /\b(profit|loss|net|labh|lav)\b|লাভ|ক্ষতি/.test(q)) return 'net'
  if (section === 'sales' && /outstanding|receivable|unpaid|পাওনা|বাকি|বকে[য়য়]া|\b(?:baki|pawna)\b/.test(q)) return 'due'
  if (section === 'workers' && /attendance|hajira|হাজিরা/.test(q)) return 'count'
  if (section === 'workers' && /absent|অনুপস্থিত/.test(q)) return 'absent'
  if (section === 'workers' && /present|উপস্থিত/.test(q)) return 'present'
}
const datePattern = /\b\d{4}-\d{1,2}-\d{1,2}\b/g
const calendarMonth = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(?:\s+(\d{4})\b)?/g
const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

function readPeriods(q) {
  const dates = q.match(datePattern) || []
  if (dates.length) {
    if (dates.length > 2 || dates.some(value => {
      const ms = Date.parse(value)
      return !Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value || value > farmDate()
    })) return null
    if (dates.length === 2 && compareWords.test(q)) return dates.map(date => ({ from: date, to: date }))
    const [from, to = from] = dates
    return from <= to && Date.parse(to) - Date.parse(from) < 366 * 86400000 ? [{ from, to }] : null
  }
  const matches = []
  const rolling = q.match(/\b(\d+)\s*(?:days?\b|দিন)/)
  const named = [...q.matchAll(calendarMonth)]
  if (named.length) {
    const today = farmDate()
    // A bare month means its most recent occurrence. Never turn a day into a whole month.
    if (/\d/.test(q.replace(calendarMonth, '')) || /^may i\b/.test(q)) return null
    for (const [text, name, year] of named) {
      const month = monthNames.indexOf(name.slice(0, 3))
      const y = year ? Number(year) : Number(today.slice(0, 4)) - Number(month + 1 > Number(today.slice(5, 7)))
      if (y < 1000) return null
      const from = new Date(Date.UTC(y, month, 1)).toISOString().slice(0, 10)
      const end = new Date(Date.UTC(y, month + 1, 0)).toISOString().slice(0, 10)
      if (from > today) return null
      matches.push([q.indexOf(text), { from, to: end > today ? today : end }])
    }
  }
  // Don't silently present today's totals for an unrecognised calendar date.
  if (/\d+[/.]\d+|\b\d{4}\b|\btomorrow\b|আগামীকাল/.test(q.replace(calendarMonth, ''))) return null
  if (rolling) {
    const days = Number(rolling[1])
    if (!days || days > 366) return null
    matches.push([rolling.index, ({ 7: 'seven', 30: 'thirty', 90: 'ninety' })[days] || { days }])
  }
  for (const [id, pattern] of periods) {
    const index = q.search(pattern)
    if (index >= 0) matches.push([index, id])
  }
  return matches.sort((a, b) => a[0] - b[0]).map(([, period]) => period)
}

const service = key => key === 'reviews' ? 'production' : key
export const allowed = (user, key) => canAccess(user, service(key)) && (key !== 'expenses' || canAccess(user, 'sales'))

// Only keys with a real dashboard route and an accessible page can become links.
export function destination(user, key) {
  if (key === 'profile') return user ? 'profile' : null
  if (key === 'enclosures' && canAccess(user, 'enclosures') && !canAccess(user, 'animals')) {
    return canAccess(user, 'production') ? 'production' : null
  }
  const page = ({ enclosures: 'animals', branch: 'branches', poultry: 'animals', fish: 'animals' })[key] || service(key)
  return canAccess(user, page) && page !== 'overview' ? page : null
}

export function enclosureLookupName(message) {
  const match = message.normalize('NFC').trim().match(/^(?:tell me about|describe|details? (?:of|for))\s+(.+?)[?.!]*$/i)
  if (!match || !/\b(?:enclosure|habitat|shed|pen|pond)\b/i.test(match[1])) return null
  const name = match[1].replace(/\s+(?:enclosure|habitat)$/i, '').trim()
  return name || null
}

export function farmQuestion(message, history, user) {
  const q = message.normalize('NFC').toLowerCase().trim().replace(/[০-৯]/g, digit => '০১২৩৪৫৬৭৮৯'.indexOf(digit))
    .replace(/^(?:(?:hi|hey|hello|হাই|হ্যালো)[,\s]+)?(?:chashi|চাষি|চাষী)[,\s]+/, '')
    .replace(/\b(?:prodution|prodction|produciton|producton|producion)\b/g, 'production')
    .replace(/\b(?:mnth|mont|monht)\b/g, 'month').replace(/\b(?:lst|las)\s+(?=month|week|year)/g, 'last ')
    .replace(/\s+/g, ' ')
  if (isApplicationQuestion(q)) return null
  if (/^(?:help|examples|ideas|what can you do|সাহায্য|কী করতে পারো)[?!.। ]*$/.test(q)) return { kind: 'help' }
  if (/how (?:do|can|should) (?:i|we)\b|how to|কীভাবে|কিভাবে|kivabe|kibhabe|who (made|created|developed)|registered farms|^what (?:is|are) (?:inventory|production|sales|expenses|a branch|buyer orders|livestock)[?!. ]*$/.test(q)) return null

  const last = history.findLast(turn => turn.answer?.mode !== 'social')?.answer
  const previous = last?.question || last?.clarifySales
  const times = readPeriods(q)
  const productKeys = Object.keys(products).filter(key => products[key].test(q))
  if (previous?.ranking?.by === 'product' && !productKeys.length && /\b(?:of (?:it|that|those|them)|did (?:it|that) (?:earn|make|bring)|its (?:sales|revenue)|for (?:it|that))\b/.test(q)) {
    if (!last.winner) return { kind: 'whichProduct', clarifySales: { sections: ['sales'], period: previous.period } }
    if (!times || times.length > 1) return { kind: 'dates' }
    if (!allowed(user, 'sales')) return { kind: 'access' }
    return { sections: ['sales'], period: times[0] || previous.period, product: last.winner }
  }
  const ranked = rankingQuestion(q, previous, times, compareWords.test(q), productKeys, last?.pendingRank)
  if (ranked) {
    if (ranked.kind) return ranked
    const extra = { enclosure: 'enclosures', branch: 'branches' }[ranked.ranking.by]
    if (!allowed(user, ranked.sections[0]) || (extra && !allowed(user, extra))) return { kind: 'access' }
    return ranked
  }
  const continuation = /^(?:and|what about|how about|also|just|only|আর|শুধু)(?:\s|$)|\b(?:of (?:that|it|those|them)|same (?:time|period|month|week)|that (?:month|week)|then)\b/.test(q)
  const explain = /^(?:why|why is that|how come|কেন|কেন এমন হলো)[?!.। ]*$/.test(q)
    || (compareWords.test(q) && /\bwhy\b|কেন/.test(q))
  const daily = /\b(?:daily average|average (?:per day|daily)|per day|on average)\b|দৈনিক গড়|প্রতিদিন গড়/.test(q)
  const overview = /(?:farm|dashboard|daily) (?:summary|report|briefing)|overview|how is (?:my|our) farm|সারাংশ|এক নজরে|khamar summary/.test(q)
  const alerts = /needs? (?:my )?attention|\b(alerts?|priorities|urgent)\b|নজর দিতে|সতর্কতা|জরুরি/.test(q)
  const matched = new Set(Object.keys(topics).filter(key => topics[key].test(q)))
  const countIntent = /\b(?:how man[iy]|number of|count|total)\b|কত|কটি|কয়টি|কয়টি|সংখ্যা|\b(?:koyta|koyti|koto)\b/.test(q)
  const producing = /\b(?:productions?|produce[ds]?|output|harvest(?:ed)?)\b|উৎপাদন|আহরণ/.test(q)
  const saleCategory = matched.has('sales') && (products.fish.test(q) || products.chicken_meat.test(q) || products.beef.test(q))
  const countSpecies = countIntent || previous?.species || matched.has('sales') || /^(?:and |what about |how about )?(?:cows?|goats?|chickens?|ducks?|sheep)[?!. ]*$/.test(q)
  const speciesMatches = countSpecies && !producing && !saleCategory
    ? Object.entries(animalSpecies).filter(([, species]) => species.pattern.test(q)).map(([id]) => id)
    : []
  if (speciesMatches.length > 1) return { kind: 'oneSpecies' }
  const unsupportedSpeciesFilter = /\b(?:sick|healthy|ill|male|female|bulls?|calves?|sold|dead)\b|অসুস্থ|সুস্থ|পুরুষ|মাদি|বিক্রি/u.test(q)
  if (speciesMatches.length && ([...matched].some(key => key !== 'animals') || unsupportedSpeciesFilter)) {
    return { kind: 'speciesFilter' }
  }
  let species = speciesMatches[0]
  if (species) matched.add('animals')
  if (/finance|financial|আর্থিক/.test(q)) {
    matched.add('sales')
    matched.add('expenses')
  }
  if (matched.has('complaints')) matched.delete('staff')
  if (matched.has('tracker')) {
    matched.delete('orders')
    matched.delete('production')
  }
  if (matched.has('reviews')) matched.delete('production')
  if (matched.size > 1 && /all branches|সব শাখা/.test(q)) matched.delete('branches')
  if (producing && matched.has('production') && Object.values(outputTypes).some(pattern => pattern.test(q))) matched.delete('crops')

  // Open the appropriate workspace for actions. Chat never writes or submits a record.
  const page = /report|export|csv|রিপোর্ট/.test(q) ? 'reports' : /settings|সেটিংস/.test(q) ? 'settings' : null
  const create = /^(?:please )?(?:add|record|create|log|new)\b|যোগ করুন|রেকর্ড করুন/.test(q)
  if (!overview && (page || create || /^(?:please )?(?:open|go to|take me to|submit|file|edit|delete|update)\b|খুলুন/.test(q))) {
    const routes = page ? [page] : matched.has('sales') ? ['sales'] : [...matched]
    if (routes.some(key => !destination(user, key))) return { kind: 'access' }
    if (routes.length) {
      const form = create && routes.length === 1 && canAccess(user, 'overview') && recordForms[routes[0]]
      return { kind: form ? 'form' : 'navigate', routes, form }
    }
  }

  const clarified = last?.clarifySales && productKeys.length === 1 && !producing
  if (clarified) matched.add('sales')
  if (matched.has('sales') && !productKeys.length && /\bof (?:that|it|those|them)\b/.test(q)) {
    const category = previous?.product || ({ milk: 'milk', eggs: 'egg', harvest: 'harvest', fish: 'fish' })[previous?.focus]
    if (!category) return { kind: 'whichProduct', clarifySales: { sections: ['sales'], period: previous?.period || 'today' } }
    productKeys.push(category)
  }
  if (continuation && previous?.sections.includes('sales') && productKeys.length === 1 && !producing && !species) {
    matched.add('sales')
  }
  if (!matched.has('sales') && (/\bfish harvest\b|মাছ আহরণ|\bharvested\b/.test(q)
    || (matched.has('production') && products.harvest.test(q))
    || (!species && products.fish.test(q) && (previous?.sections.includes('production') || producing)))) {
    matched.delete('crops')
    matched.add('production')
  }
  if (matched.has('sales') && productKeys.length) {
    if (!/\b(?:production|produce[ds]?|output)\b|উৎপাদন/.test(q)) matched.delete('production')
    matched.delete('animals')
    matched.delete('crops')
  }
  if (/net income/.test(q) && !/\bsales?\b/.test(q)) matched.delete('sales')
  // In combinations like "my branch's sales", branch describes scope.
  if (matched.size > 1 && !/\b(?:how many|number of|list|count)\s+(?:active |all )?branches\b|কত(?:টি|গুলো)?\s*শাখা|শাখার সংখ্যা/.test(q)) {
    matched.delete('branches')
  }
  const repeatComparison = previous?.compareTo && !matched.size && !times?.length &&
    (explain || /^(?:what changed|what['’]s the difference|difference|পার্থক্য)[?!.। ]*$/.test(q))
  const compare = compareWords.test(q) || times?.length > 1 || repeatComparison
  const follow = !matched.size && !overview && !alerts && (!times || times.length > 0 || compare || daily || explain)
  if (!species && follow) species = previous?.species
  const summary = overview || (follow && previous?.summary && !compare)
  let sections = [...matched]
  if (alerts) {
    const keys = sections.filter(key => Object.hasOwn(attention, key))
    sections = keys.length ? keys : Object.keys(attention).filter(key => allowed(user, key))
  } else if (summary) {
    sections = Object.keys(topics).filter(key => key !== 'tracker' && allowed(user, key))
  } else if (follow && previous) {
    sections = previous.sections
    if (previous.summary && compare) sections = sections.filter(key => dated.has(key))
  }
  if (!sections.length) return alerts || summary || compare || daily || times?.length ? { kind: 'help' } : null
  if (sections.some(key => !allowed(user, key))) return { kind: 'access' }
  if (!times || times.length > 2) return { kind: 'dates' }
  const currentOnly = sections.every(key => !dated.has(key))
  if (compare && sections.some(key => !dated.has(key))) return { kind: 'snapshot' }
  if (currentOnly && times.length && times[0] !== 'today' && !alerts && !summary) return { kind: 'snapshot' }
  const compareWith = follow && previous && times.length === 1 && /\b(?:compare (?:it |that |this )?(?:with|to)|vs|versus|(?:more|less|higher|lower) than)\b/.test(q)
  const period = (!compareWith && times[0]) || ((follow || continuation || clarified) && previous?.period) || 'today'
  if (period === 'allTime' && (sections.length !== 1 || sections[0] !== 'sales' || compare || daily)) return { kind: 'dates' }
  const question = { sections, period: currentOnly ? 'today' : period }
  if (species) question.species = species
  if (alerts) question.alerts = true
  if (summary && !alerts) question.summary = true
  if (compare) question.compareTo = repeatComparison ? previous.compareTo : compareWith ? times[0] : times[1] || 'previous'
  if (previous?.compareTo && continuation && !times.length && !compare && sections.length === 1 && previous.sections.includes(sections[0])) {
    question.compareTo = previous.compareTo
  }
  if (explain) question.explain = true
  if (sections.length === 1 && !summary && !alerts) {
    const focus = focusFor(sections[0], q) || (follow && previous?.focus)
    if (focus) question.focus = focus
  }
  if (daily || (follow && previous?.daily && !compare)) {
    if (sections.length !== 1 || !['production', 'sales', 'expenses'].includes(sections[0]) || compare) return { kind: 'average' }
    question.daily = true
  }
  if (sections.includes('sales') && !summary && !alerts) {
    if (productKeys.length > 1 || (productKeys.length && sections.length > 1)) return { kind: 'oneProduct' }
    if (sections.length === 1 && (productKeys[0] || (follow && previous?.product))) {
      question.product = productKeys[0] || previous.product
    }
  }
  return question
}

// This interpreter is only for straightforward lookups when Gemini is unavailable.
// Never answer a different operation or silently discard a requested time or scope.
export function verifiedFallbackQuestion(message, history, user, branchId = 'all') {
  const q = message.normalize('NFKC').toLowerCase().trim()
  const withoutMonth = q.replace(calendarMonth, '')
  if (/^(?:who|which (?:people|workers|employees)|list|show (?:me )?(?:the )?(?:names|details|records)|tell me about|describe)\b|(?:কারা|নামগুলো|তালিকা)/u.test(q) ||
      /\b(?:why|forecast|predict|estimate|if|what caused|by each|per branch|across each|quarter|fiscal|season|between branches|since)\b|কেন|পূর্বাভাস/u.test(q.replace(/\bsince (?:the beginning|(?:i|we) started)\b/g, '')) ||
      /\b(?:in|at|from|for) (?:the )?(?:branch|enclosure|shed|pen|pond)\s+\S|\b(?:by|per) (?:branch|enclosure|worker)\b/u.test(q) ||
      (branchId !== 'all' && /\b(?:all branches|farm[- ]wide|whole farm)\b|সব শাখা/u.test(q)) ||
      /\b(?:in|at|from|for)\s+(?!(?:the )?(?:last\b|past\b|this\b|today\b|yesterday\b|all\b|my\b|our\b|a\b|an\b|selected branch\b|assigned branch\b|farm\b))\p{L}/u.test(withoutMonth)) return null
  const lookup = farmQuestion(message, history, user)
  if (!lookup || lookup.kind) return lookup
  if (lookup.period === 'allTime' && lookup.ranking) return null
  const datedLookup = lookup.sections.some(key => dated.has(key))
  const last = history.findLast(turn => turn.answer?.mode !== 'social')?.answer
  if (datedLookup && !lookup.ranking && lookup.period === 'today' &&
      !readPeriods(q)?.includes('today') && last?.question?.period !== 'today') return null
  return lookup
}
