const products = {
  milk: ['Milk', 'দুধ'], egg: ['Eggs', 'ডিম'], fish: ['Seafood', 'মাছ'], animal: ['Live animals', 'জীবন্ত পশুপাখি'],
  harvest: ['Field harvest', 'ফসল'], beef: ['Beef', 'গরুর মাংস'], mutton: ['Mutton', 'খাসির মাংস'],
  chicken_meat: ['Chicken meat', 'মুরগির মাংস'], meat: ['Other meat', 'অন্যান্য মাংস'],
}
const unitNames = { kg: ['kg', 'কেজি'], L: ['L', 'লিটার'], head: ['head', 'টি'], pcs: ['pcs', 'টি'] }
const metrics = {
  revenue: ['sales revenue', 'বিক্রয়মূল্য'], received: ['payments received', 'আদায়'],
  outstanding: ['outstanding balance', 'পাওনা'], entries: ['record count', 'রেকর্ড সংখ্যা'],
}
const missing = {
  enclosure: ['an enclosure', 'এনক্লোজার'], product: ['a specific product', 'নির্দিষ্ট পণ্য'],
  branch: ['a branch', 'শাখা'], day: ['a date', 'তারিখ'],
}

export function rankingAnswer(question, data, bn, message = '') {
  const { ranking: { by, metric, direction, item }, sections: [source] } = question
  const sales = source === 'sales'
  const lang = bn ? 1 : 0
  const numbers = new Intl.NumberFormat(bn ? 'bn-BD' : 'en-BD', { maximumFractionDigits: metric === 'quantity' ? 3 : 2 })
  const local = s => bn ? s.replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]) : s
  const range = ({ from, to }) => local(from === to ? from : from + ' – ' + to)
  const money = !['quantity', 'entries'].includes(metric)
  const metricName = metrics[metric]?.[lang] || (sales ? ['quantity sold', 'বিক্রির পরিমাণ'] : ['output', 'উৎপাদন'])[lang]
  const measure = item ? products[item][lang] + ' · ' + metricName : metricName
  const rows = data.ranking.rows.map((row, i) => {
    const label = row.name || products[row.item]?.[lang] || (bn ? 'নাম পাওয়া যায়নি' : 'Name unavailable')
    const unit = unitNames[row.unit]?.[lang]
    const amount = (money ? '৳' : '') + numbers.format(row.value)
    const value = unit ? `${amount} ${unit}` : amount
    return { key: 'rank' + i, label: local(label), value }
  })
  const subject = sales ? (bn ? 'বিক্রি' : 'sales') : (bn ? 'উৎপাদন' : 'production')
  const lines = []
  const low = direction === 'lowest'
  const brief = /\b(?:single product|only one|just one|one product|single item|just the winner)\b|একটি পণ্য|একটা পণ্য|শুধু একটা/i.test(message)
  const when = question.period === 'thirty' ? (bn ? 'গত ৩০ দিনে ' : 'Over the last 30 days, ') : ''
  const mixed = metric === 'quantity' && data.ranking.mixedUnits
  const leaders = mixed ? [] : rows.filter((_, i) => data.ranking.rows[i].value === data.ranking.rows[0].value)
  if (mixed) {
    lines.push(bn ? 'রেকর্ডগুলোতে ভিন্ন একক আছে, তাই একটি সেরা ফল বলা যাবে না। কেজি, লিটার বা সংখ্যার মতো একটি একক বেছে নিন।'
      : 'The records use different units, so there’s no single winner. Choose one unit, such as kilograms, litres, or a count.')
  } else if (leaders.length) {
    const first = leaders[0]
    const name = `**${first.label}**`
    if (leaders.length > 1) {
      const tied = leaders.slice(0, 3).map(r => `**${r.label}** (${r.value})`).join(', ')
      const extra = leaders.length > 3 || data.ranking.moreTied ? (bn ? ' ও আরও পণ্য' : ' and others') : ''
      lines.push(bn ? `${when}${measure} সমান — ${tied}${extra}।`
        : `${when}${tied}${extra} tied for ${low ? 'lowest' : 'highest'} ${measure}.`)
    } else if (brief && by === 'product') {
      lines.push(`${name} — **${first.value}**${bn ? '।' : '.'}`)
    } else if (bn) {
      lines.push(`${when}${name} এর ${measure} ${low ? 'সবচেয়ে কম' : 'সবচেয়ে বেশি'} — **${first.value}**।`)
    } else if (metric === 'revenue') {
      lines.push(`${when}${name} brought in the ${low ? 'least' : 'most'} ${item ? products[item][0].toLowerCase() + ' ' : ''}sales revenue — **${first.value}**.`)
    } else if (metric === 'quantity' && by === 'product') {
      lines.push(`${when}${name} ranked ${low ? 'lowest' : 'first'} with **${first.value}** ${sales ? 'sold' : 'produced'}.`)
    } else {
      lines.push(`${when}${name} had the ${low ? 'lowest' : 'highest'} ${measure} — **${first.value}**.`)
    }
  } else if (!data.ranking.skipped) {
    lines.push(bn ? `এই সময়ে ${subject}র কোনো মিল পাওয়া যায়নি।` : `I found no matching ${subject} records in this period.`)
  }
  if (data.ranking.skipped) {
    const amount = money ? '৳' + numbers.format(data.ranking.skippedValue) : numbers.format(data.ranking.skipped) + (bn ? 'টি রেকর্ড' : data.ranking.skipped === 1 ? ' record' : ' records')
    const link = missing[by][lang]
    if (bn) lines.push(`${link} উল্লেখ না থাকায় ${amount} হিসাবের বাইরে।`)
    else lines.push(`I couldn’t link ${amount} to ${link}, so ${leaders.length ? 'I left it out of the ranking' : 'there’s no reliable winner'}.`)
    if (!leaders.length && by === 'enclosure' && sales) lines.push(bn ? 'বিক্রি লেখার সময় উৎস এনক্লোজার বেছে নিন।' : 'Choose a source enclosure when recording a sale to track this.')
  }
  if (data.comparison) {
    const prior = data.comparison.ranking
    const previous = prior.rows[0]
    if (!previous) lines.push(bn ? 'তুলনার সময়ে র‌্যাঙ্ক করার মতো রেকর্ড নেই।' : 'There’s no comparable result in the other period.')
    else {
      const previousAnswer = rankingAnswer({ ...question, period: null }, { ...data.comparison, today: data.today }, bn)
      lines.push((bn ? 'তুলনার সময়ে — ' : 'Comparison period — ') + previousAnswer.text)
    }
  }
  return {
    text: lines.join('\n'),
    winner: by === 'product' && leaders.length === 1 && !['harvest', 'meat'].includes(data.ranking.rows[0].item)
      ? data.ranking.rows[0].item : undefined,
    report: {
      blocks: [{ section: source, rows, dated: true }], date: range(data), today: local(data.today),
      allBranches: data.allBranches, comparison: data.comparison && range(data.comparison),
      rankLabel: (mixed ? (bn ? 'ভিন্ন এককের রেকর্ড' : 'Records in different units') : (bn ? 'র‌্যাঙ্কিং' : 'Ranking') + ' · ' + measure)
        + (data.ranking.groups > rows.length ? ` (${numbers.format(rows.length)}/${numbers.format(data.ranking.groups)})` : ''),
    },
  }
}
