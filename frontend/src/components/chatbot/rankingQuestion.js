// Resolve an analytical question into a dimension, measure and period before the
// ordinary topic matcher can mistake "which enclosure sold most" for capacity.
const dimensions = {
  enclosure: /\b(?:enclosures?|habitats?|sheds?|pens?|ponds?|barns?|coops?)\b|এনক্লোজার|ঘের|শেড|পুকুর/,
  branch: /\bbranch(?:es)?\b|শাখা|ব্রাঞ্চ/,
  day: /\b(?:which day|what day|best day|worst day|by (?:day|date)|which date|busiest day)\b|কোন দিন|কোন তারিখ/,
  product: /\b(?:products?|items?|commodit(?:y|ies)|crops?)\b|পণ্য|পন্য|ফসল/,
}
const measures = {
  outstanding: /\b(?:outstanding|unpaid|owed|receivables?)\b|পাওনা|বকেয়া/,
  received: /\b(?:payments?|collected|received|paid)\b|আদায়|পরিশোধ/,
  entries: /\b(?:entries|records|transactions?|invoices?|frequency|times|often|frequently)\b|বার|রেকর্ড/,
  revenue: /\b(?:revenue|turnover|income|money|value|taka|earnings?|earned|grossed|brought in)\b|টাকা|আয়|মূল্য/,
  quantity: /\b(?:units?|quantit(?:y|ies)|volume|amount produced|weight|pieces|kg|litres?|liters?)\b|পরিমাণ|ওজন|কেজি/,
}
const firstMatch = (table, q) => Object.keys(table).find(key => table[key].test(q))
const requestRank = /\b(?:most|least|highest|lowest|highest.grossing|biggest|largest|smallest|fewest|best|worst|top|bottom|leading|leader|rank(?:ed|ing|ings)?|bestsellers?|outperformed|winner|number one|most.sold)\b|সর্বাধিক|সর্বনিম্ন|সবচে(?:য়ে|য়ে)?\s*(?:বেশি|কম)|সব থেকে (?:বেশি|কম)|সেরা|\b(?:beshi|besi|shobcheye)\b/
const correction = /\b(?:single (?:product|item|one)|just one|only one|which one|one product|one item|just the winner)\b|একটি পণ্য|একটা পণ্য|শুধু একটা/
const salesIntent = /\b(?:sell(?:s|ing|ers?)?|sold|sales?|bestsellers?|bikri|bikroy|brought in|made the most money)\b|বিক্র|বেচা/
const productionIntent = /\b(?:produc(?:ed?|es|ing|tion|tive)|output|harvested|yield(?:ed)?|utpadon)\b|উৎপাদন|ফলন/
const units = { kg: /\b(?:kg|kilos?|kilograms?|by weight)\b|কেজি/, L: /\b(?:litres?|liters?)\b|লিটার/, pcs: /\b(?:pieces|pcs)\b/, head: /\bhead\b/ }

export function rankingQuestion(q, previous, times, compare, productKeys, pending) {
  const prior = previous?.ranking
  const correctionTurn = correction.test(q)
  const explicit = requestRank.test(q)
  const by = firstMatch(dimensions, q.replace(/\ball branches\b|সব শাখা/g, ''))
  const measure = firstMatch(measures, q)
  const unit = firstMatch(units, q)
  const asksSale = salesIntent.test(q)
  const asksOutput = productionIntent.test(q)
  const shortFollow = prior && (
    /^(?:by |in |only |just |and |how about |what about |instead |আর |শুধু )/.test(q) && (by || measure || unit || asksSale || asksOutput || productKeys.length)
    || /^(?:revenue|quantity|sales|production|received|outstanding|entries|kg|তুলনা করুন|বিক্রি|উৎপাদন|পরিমাণ অনুযায়ী|আয় অনুযায়ী|কেজি অনুযায়ী|রেকর্ড অনুযায়ী)[?!।. ]*$/.test(q)
    || ((times?.length || !times || compare) && !asksSale && !asksOutput && !by && !productKeys.length
      && !/expenses?|profit|attendance|workers?|livestock|inventory|animals?|orders?|summary|খরচ|হাজিরা|পশু|মজুত|সারাংশ/.test(q))
  )
  const breakdown = /\b(?:by|per|each|breakdown by)\s+(?:product|item|enclosure|branch|day)\b/.test(q)
  const clarifying = pending && (asksSale || asksOutput || measure)
  if (!explicit && !correctionTurn && !shortFollow && !breakdown && !clarifying) return null
  if (!asksSale && !asksOutput && /\b(?:capacity|occupancy|occupied|heaviest|sickest|healthiest|feed usage|most animals|headcount)\b/.test(q)) {
    return { kind: 'rankUnsupported', pendingRank: { by: 'enclosure', period: times?.[0] || 'thirty' } }
  }
  const context = previous?.sections?.length === 1 && ['production', 'sales'].includes(previous.sections[0]) ? previous.sections[0] : null
  const financial = ['outstanding', 'received', 'revenue'].includes(measure)
  const source = asksSale || financial ? 'sales' : asksOutput ? 'production' : context
  if (!source && !by && !correctionTurn) return null
  if (/\b(?:profit|margin|profitable|costs?|expenses?)\b|লাভ|খরচ/.test(q)) return { kind: 'rankProfit' }
  if (!times || times.length > 2) return { kind: 'dates' }
  if (!source || (asksOutput && (asksSale || financial))) {
    return { kind: 'rankSource', pendingRank: { by: by || 'product', period: times[0] || 'thirty' } }
  }

  const dimension = by || pending?.by || (correctionTurn ? 'product' : shortFollow && prior?.by) || 'product'
  const carry = prior && context === source && !by && !correctionTurn && (shortFollow || (!asksSale && !asksOutput))
  const quantitySale = /\b(?:sold|selling|sell|sellers?|bestsellers?)\b|কতটি|বেশি বিক্রি|বিক্রি সবচেয়ে বেশি/.test(q)
  const metric = measure || (unit ? 'quantity' : carry && prior.metric)
    || (source === 'production' || (dimension === 'product' && quantitySale) ? 'quantity' : 'revenue')
  const lowest = /\b(?:least|lowest|worst|fewest|smallest|bottom)\b|সর্বনিম্ন|কম/.test(q)
  const direction = lowest ? 'lowest' : !explicit && carry ? prior.direction : 'highest'
  const ranking = { by: dimension, metric, direction }
  if (unit) ranking.unit = unit
  else if (carry && !measure && prior.unit) ranking.unit = prior.unit
  if (productKeys.length > 1) return { kind: 'oneProduct' }
  if (productKeys.length && (dimension !== 'product' || productKeys[0] === 'harvest')) ranking.item = productKeys[0]
  else if (shortFollow && prior.item && dimension !== 'product') ranking.item = prior.item
  if (source === 'production' && (ranking.unit === 'head' || ranking.item === 'animal')) return { kind: 'rankSource' }

  const useContext = shortFollow || (context && (correctionTurn || !asksSale && !asksOutput)) || /\b(?:same period|then|that (?:week|month)|what about|and)\b/.test(q)
  const compareWith = prior && times.length === 1 && /compare (?:it |that )?(?:with|to)|^vs\b/.test(q)
  const period = (!compareWith && times[0]) || pending?.period || (useContext && previous?.period) || 'thirty'
  const result = { sections: [source], period, ranking }
  if (compare || times.length === 2) result.compareTo = compareWith ? times[0] : times[1] || 'previous'
  return result
}
