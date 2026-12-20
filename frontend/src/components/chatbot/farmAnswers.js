import { allowed, animalSpecies, attention, dated } from './farmQuestions.js'
import { insight } from './farmInsights.js'
import { rankingAnswer } from './rankingAnswer.js'

const examples = [
  ['overview', 'What needs attention?', 'কোথায় নজর দিতে হবে?'],
  ['sales', 'Compare sales for the last 7 days', 'গত ৭ দিনের বিক্রির তুলনা'],
  ['production', 'Production today', 'আজকের উৎপাদন'],
  ['summary', 'Farm summary', 'খামারের সারাংশ'],
  ['sales', 'Which product sold the most?', 'কোন পণ্য সবচেয়ে বেশি বিক্রি হয়েছে?'],
  ['production', 'Which product did we produce most?', 'কোন পণ্য সবচেয়ে বেশি উৎপাদন হয়েছে?'],
  ['sales', 'Which enclosure brought in the most sales?', 'কোন এনক্লোজারে সবচেয়ে বেশি বিক্রি হয়েছে?'],
  ['inventory', 'Low stock and expiry', 'কম মজুত ও মেয়াদ'],
  ['crops', 'Upcoming harvests', 'আসন্ন ফসল সংগ্রহ'],
  ['tracker', 'Order forecast', 'অর্ডারের পূর্বাভাস'],
  ['reviews', 'Production submissions', 'উৎপাদন যাচাই'],
  ['expenses', 'Profit this month', 'এই মাসের লাভ'],
  ['workers', 'Attendance today', 'আজকের হাজিরা'],
  ['sales', 'Milk sales last 7 days', 'গত ৭ দিনে দুধ বিক্রি'],
  ['orders', 'Upcoming deliveries', 'আসন্ন ডেলিভারি'],
  ['utilities', 'Overdue bills', 'বকেয়া বিল'],
  ['animals', 'Livestock health', 'পশুর স্বাস্থ্য'],
  ['enclosures', 'Enclosure capacity', 'এনক্লোজারের ধারণক্ষমতা'],
  ['complaints', 'Complaint status', 'অভিযোগের অবস্থা'],
  ['staff', 'Pending staff accounts', 'অপেক্ষমাণ স্টাফ অ্যাকাউন্ট'],
  ['branches', 'How many branches?', 'কতটি শাখা আছে?'],
  ['sales', 'Record a sale', 'বিক্রি রেকর্ড করুন'],
  ['production', 'Record production', 'উৎপাদন রেকর্ড করুন'],
  ['expenses', 'Add an expense', 'খরচ যোগ করুন'],
  ['reports', 'Open reports', 'রিপোর্ট খুলুন'],
  ['complaints', 'Open complaints', 'অভিযোগ খুলুন'],
]

const combinedExamples = [
  ['sales', 'Which enclosure earned the most last month, and what share of sales was that?', 'গত মাসে কোন এনক্লোজারে বিক্রি সবচেয়ে বেশি ছিল, আর মোট বিক্রির কত শতাংশ ছিল?', ['enclosures']],
  ['production', 'Compare production and sales week by week this month', 'এই মাসে সপ্তাহ ধরে উৎপাদন আর বিক্রির তুলনা করো', ['sales']],
  ['overview', 'What could delay my upcoming orders?', 'কী কারণে সামনের অর্ডারগুলো দেরি হতে পারে?', ['tracker']],
]

export function dashboardHelp(user, bn, { combined = false } = {}) {
  const ready = combined ? combinedExamples.filter(([key, , , required]) =>
    allowed(user, key) && required.every(section => allowed(user, section))) : []
  return [...ready, ...examples.filter(([key]) => key === 'summary' ? allowed(user, 'overview') : allowed(user, key))]
    .map(row => ({ key: row[0], text: row[bn ? 2 : 1] }))
}

const messages = {
  rankSource: ['Should I rank by quantity produced, quantity sold, or sales revenue?', 'উৎপাদনের পরিমাণ, বিক্রির পরিমাণ নাকি বিক্রয়মূল্য অনুযায়ী সাজাব?'],
  rankUnsupported: ['I can rank enclosures by sales or production. Which would you like to see?', 'এনক্লোজার অনুযায়ী বিক্রি বা উৎপাদনের তুলনা করতে পারি। কোনটি দেখতে চান?'],
  rankProfit: ['Expenses aren’t allocated to individual products or enclosures. I can rank sales revenue or show overall profit.', 'প্রতিটি পণ্য বা এনক্লোজারের খরচ আলাদা নেই। বিক্রয়মূল্য বা মোট লাভ দেখতে পারেন।'],
  access: ['Your role doesn’t have access to that view. Try one of the available questions.', 'আপনার এই তথ্য দেখার অনুমতি নেই। নিচের যেকোনো প্রশ্ন বেছে নিন।'],
  help: ['I can check your records or help you find a page. What would you like to look at?', 'খামারের হিসাব দেখতে বা কোনো পাতা খুঁজে পেতে সাহায্য করতে পারি। কী দেখতে চান?'],
  dates: ['Use a past date or a range of up to 366 days, like 2026-01-01 to 2026-01-31.', 'আজ পর্যন্ত সর্বোচ্চ ৩৬৬ দিনের তারিখ দিন। যেমন ২০২৬-০১-০১ থেকে ২০২৬-০১-৩১।'],
  snapshot: ['I only have current figures for that. I can compare sales, expenses, production and attendance.', 'এখানে শুধু বর্তমান তথ্য আছে। বিক্রি, খরচ, উৎপাদন ও হাজিরা তুলনা করতে পারি।'],
  oneProduct: ['Ask about one sales category at a time, like “Milk sales this month”.', 'একবারে এক ধরনের পণ্যের বিক্রি জানতে চান। যেমন “এই মাসে দুধ বিক্রি”।'],
  whichProduct: ['Which product did you mean? You can ask about milk, eggs, seafood or crops.', 'কোন পণ্যের বিক্রি জানতে চান? দুধ, ডিম, মাছ বা ফসলের কথা বলতে পারেন।'],
  navigate: ['Continue on the dashboard using the link below.', 'নিচের লিংক থেকে ড্যাশবোর্ডে যান।'],
  form: ['Open the form to enter and review the details before saving.', 'ফর্ম খুলে তথ্য দিন ও যাচাই করে সংরক্ষণ করুন।'],
  average: ['Which daily average do you want? Try “Milk per day last month” or “Average sales per day this week”.', 'কোন দৈনিক গড় দেখতে চান? যেমন “গত মাসে দুধের দৈনিক গড়”।'],
  oneSpecies: ['I can count one animal species at a time. Which species would you like to check?', 'একবারে একটি প্রজাতির সংখ্যা দেখতে পারি। কোন প্রাণীর সংখ্যা জানতে চান?'],
  speciesFilter: [
    'I can show the total active count for one species, but can’t filter it by health, sex, or sales yet.',
    'একটি প্রজাতির মোট সক্রিয় সংখ্যা দেখাতে পারি, তবে স্বাস্থ্য, লিঙ্গ বা বিক্রি অনুযায়ী এখনো আলাদা করে গুনতে পারি না।',
  ],
}

const labels = {
  branches: ['Active branches across your farm', 'খামারের মোট সক্রিয় শাখা'],
  enclosures: ['Enclosures', 'এনক্লোজার'], capacity: ['Capacity', 'ধারণক্ষমতা'], occupied: ['Occupied', 'ব্যবহৃত স্থান'],
  animals: ['Livestock', 'মোট পশুপাখি'], healthy: ['Healthy', 'সুস্থ'], watch: ['Under observation', 'পর্যবেক্ষণে'], affected: ['Affected', 'অসুস্থ'],
  inventory: ['Inventory items', 'মজুত পণ্য'], low: ['At or below minimum', 'ন্যূনতম সীমায় বা নিচে'], empty: ['Out of stock', 'মজুত শেষ'],
  workers: ['Current workforce', 'বর্তমান কর্মী'], attendance: ['Attendance entries', 'হাজিরা রেকর্ড'],
  present: ['Present', 'উপস্থিত'], absent: ['Absent', 'অনুপস্থিত'], leave: ['Leave', 'ছুটি'], half: ['Half days', 'অর্ধদিবস'],
  staff: ['Staff accounts', 'স্টাফ অ্যাকাউন্ট'], active: ['Active', 'সক্রিয়'], pending: ['Pending', 'অপেক্ষমাণ'], inactive: ['Inactive', 'নিষ্ক্রিয়'],
  orders: ['Buyer orders', 'ক্রেতার অর্ডার'], confirmed: ['Confirmed', 'নিশ্চিত'], ready: ['Ready', 'প্রস্তুত'],
  fulfilled: ['Fulfilled', 'সম্পন্ন'], producing: ['In production', 'উৎপাদন চলছে'], cancelled: ['Cancelled', 'বাতিল'], draft: ['Draft', 'খসড়া'],
  utilities: ['Utility bills', 'ইউটিলিটি বিল'], overdue: ['Overdue', 'মেয়াদোত্তীর্ণ'], paid: ['Paid', 'পরিশোধিত'], unpaid: ['Unpaid amount', 'বকেয়া অর্থ'],
  fields: ['Fields', 'জমি'], crops: ['Crop cycles', 'ফসল চক্র'], planned: ['Planned', 'পরিকল্পিত'], growing: ['Growing', 'চলমান'], completed: ['Completed', 'সম্পন্ন'],
  production: ['Production entries', 'উৎপাদন রেকর্ড'], milk: ['Milk (L)', 'দুধ (লিটার)'], eggs: ['Eggs', 'ডিম'],
  invoices: ['Sales entries', 'বিক্রির রেকর্ড'], sales: ['Total sales', 'মোট বিক্রি'], received: ['Paid on these sales', 'এই বিক্রির পরিশোধিত অর্থ'], due: ['Outstanding', 'বকেয়া'],
  expenses: ['Total expenses', 'মোট খরচ'], net: ['Sales less expenses', 'বিক্রি থেকে খরচ বাদে'],
  full: ['Full enclosures', 'পূর্ণ এনক্লোজার'], stockValue: ['Stock value', 'মজুতের মূল্য'],
  expired: ['Expired', 'মেয়াদ শেষ'], expiring: ['Expiring in 30 days', '৩০ দিনের মধ্যে মেয়াদ শেষ'],
  harvestLate: ['Past expected harvest', 'ফসল তোলার সময় পেরিয়েছে'], harvestSoon: ['Harvests in 7 days', '৭ দিনের মধ্যে ফসল সংগ্রহ'],
  pastReadyBy: ['Past readiness deadline', 'প্রস্তুতির সময় পেরিয়েছে'], deliveries: ['Deliveries in 7 days', '৭ দিনের মধ্যে ডেলিভারি'],
  billsSoon: ['Due in 7 days', '৭ দিনের মধ্যে পরিশোধযোগ্য'],
  tracker: ['Active orders', 'চলমান অর্ডার'], on_track: ['Expected on time', 'সময়মতো হওয়ার সম্ভাবনা'],
  late: ['Estimated late', 'দেরির সম্ভাবনা'], unknown: ['No estimate', 'সময় অনিশ্চিত'],
  complaints: ['Visible complaints', 'দৃশ্যমান অভিযোগ'], submitted: ['Submitted', 'জমা হয়েছে'],
  forwarded: ['Forwarded', 'পাঠানো হয়েছে'], declined: ['Declined', 'প্রত্যাখ্যাত'], resolved: ['Resolved', 'নিষ্পত্তি হয়েছে'],
  reviews: ['My submissions', 'আমার জমা দেওয়া রেকর্ড'], approved: ['Approved', 'অনুমোদিত'], returned: ['Returned', 'ফেরত এসেছে'],
  births: ['Births', 'জন্ম'], deaths: ['Deaths', 'মৃত্যু'], harvest: ['Field harvest (kg)', 'ফসল (কেজি)'],
  fish: ['Seafood (kg)', 'মাছ (কেজি)'], meat: ['Meat (kg)', 'মাংস (কেজি)'],
  ...Object.fromEntries(Object.entries(animalSpecies).map(([id, species]) => [
    'species_' + id,
    [species.plural[0].toUpperCase() + species.plural.slice(1), species.bn],
  ])),
}
const sold = {
  milk: ['Milk sold (L)', 'দুধ বিক্রি (লিটার)'], egg: ['Eggs sold', 'ডিম বিক্রি'], fish: ['Seafood sold (kg)', 'মাছ বিক্রি (কেজি)'],
  harvest: ['Crops sold (kg)', 'ফসল বিক্রি (কেজি)'], animal: ['Livestock sold', 'পশু বিক্রি'],
  beef: ['Beef sold (kg)', 'গরুর মাংস বিক্রি (কেজি)'], mutton: ['Mutton sold (kg)', 'খাসির মাংস বিক্রি (কেজি)'],
  chicken_meat: ['Chicken sold (kg)', 'মুরগির মাংস বিক্রি (কেজি)'],
}
const currency = new Set(['sales', 'received', 'due', 'expenses', 'net', 'unpaid', 'stockValue'])
const headlines = {
  animals: 'animals', workers: 'workers', sales: 'sales', expenses: 'expenses', reviews: 'pending', branches: 'branches',
}

function report(data, question, bn, format) {
  const lang = bn ? 1 : 0
  const localDate = date => bn ? date.replace(/\d/g, digit => '০১২৩৪৫৬৭৮৯'[digit]) : date
  const range = ({ from, to }) => from === null
    ? (bn ? 'সব সময় · ' : 'All time · through ') + localDate(to)
    : localDate(from === to ? from : from + ' – ' + to)
  if (question.interval) {
    const blocks = question.metrics.map(key => ({
      section: key, caption: labels[key][lang], dated: true,
      rows: data.rows.map(row => ({ key: row.from, label: range(row), value: format(key, row[key]) })),
    }))
    return { blocks, date: range(data), today: localDate(data.today), allBranches: data.allBranches }
  }
  const blocks = []
  for (const section of question.sections) {
    const values = data.results[section]
    const prior = data.comparison?.results[section]
    const countLabel = { sales: 'invoices', workers: 'attendance' }[section] || section
    const rows = []
    for (const [key, value] of Object.entries(values)) {
      if (section === 'production' && question.focus && key !== question.focus) continue
      if (question.alerts && (!attention[section].includes(key) || !value)) continue
      const id = key === 'count' ? countLabel : key
      const caption = key === 'sold' ? sold[question.product] : labels[id]
      if (!caption || !Number.isFinite(value)) continue
      const row = { key, label: caption[lang], value: format(id, value) }
      if (Number.isFinite(prior?.[key])) {
        row.before = format(id, prior[key])
        const delta = Math.round((value - prior[key]) * 100) / 100
        row.change = (delta > 0 ? '+' : '') + format(id, delta)
      }
      rows.push(row)
    }
    if (!rows.length) continue
    const primary = question.focus || (question.product ? 'sold' : prior && section === 'workers' ? 'count' : headlines[section] || 'count')
    const priority = ({ key }) => {
      if (key === question.focus) return 5
      if (section !== 'production') return key === primary ? 2 : 0
      if (prior && values[key] !== prior[key] && Number.isFinite(prior[key])) return 4
      if (section === 'production' && key !== 'count' && values[key]) return 3
      return key === primary ? 2 : values[key] ? 1 : 0
    }
    rows.sort((a, b) => priority(b) - priority(a))
    blocks.push({ section, rows, dated: dated.has(section) })
  }
  return {
    blocks, date: range(data), comparison: data.comparison && range(data.comparison),
    today: localDate(data.today), allBranches: data.allBranches,
  }
}

export function farmAnswer(question, message, bn, data) {
  const bangla = /[\u0980-\u09ff]/.test(message) || bn
  const reply = { mode: 'farm', language: bangla ? 'bn' : 'en', links: [], topics: [] }
  if (question.kind) {
    return { ...reply, text: messages[question.kind][bangla ? 1 : 0], routes: question.routes,
      form: question.form, clarifySales: question.clarifySales, pendingRank: question.pendingRank, help: ['access', 'help'].includes(question.kind) }
  }
  if (question.ranking) return { ...reply, question, ...rankingAnswer(question, data, bangla, message) }
  const species = animalSpecies[question.species]
  const count = question.species && data.results.animals?.['species_' + question.species]
  const countText = species && Number.isSafeInteger(count)
    ? bangla
      ? `আপনার ${String(count).replace(/\d/g, digit => '০১২৩৪৫৬৭৮৯'[digit])}টি ${species.bn} আছে।`
      : `You have ${new Intl.NumberFormat('en-BD').format(count)} ${count === 1 ? species.en : species.plural}.`
    : null
  const number = new Intl.NumberFormat(bangla ? 'bn-BD' : 'en-BD', { maximumFractionDigits: 2 })
  const format = (id, n) => (n < 0 ? '−' : '') + (currency.has(id) ? '৳' : '') + number.format(Math.abs(n))
  const figures = report(data, question, bangla, format)
  if (question.interval) {
    const text = figures.blocks.map(({ caption, rows }) =>
      `${caption} (${rows.at(-1).label}) — ${rows.at(-1).value}`).join('\n')
    return { ...reply, text, report: figures }
  }
  const text = countText || insight(question, data, figures.blocks, bangla, format)
  return { ...reply, text, question, report: figures }
}
