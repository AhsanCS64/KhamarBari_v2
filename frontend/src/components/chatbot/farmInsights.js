// Values here always come from the same authorized aggregates as the detail view.
const outputs = {
  milk: ['milk', 'দুধ', 'L', 'লিটার'], eggs: ['eggs', 'ডিম'], births: ['births', 'জন্ম'],
  deaths: ['deaths', 'মৃত্যু'], fish: ['seafood', 'মাছ', 'kg', 'কেজি'],
  harvest: ['field harvest', 'ফসল', 'kg', 'কেজি'], meat: ['meat', 'মাংস', 'kg', 'কেজি'],
}
const products = {
  milk: outputs.milk, egg: outputs.eggs, fish: outputs.fish, harvest: outputs.harvest,
  animal: ['animals', 'পশু'], beef: ['beef', 'গরুর মাংস', 'kg', 'কেজি'],
  mutton: ['mutton', 'খাসির মাংস', 'kg', 'কেজি'], chicken_meat: ['chicken', 'মুরগির মাংস', 'kg', 'কেজি'],
}
const periods = {
  allTime: ['Across all recorded sales', 'সব সময়ের রেকর্ডে'],
  today: ['Today', 'আজ'], yesterday: ['Yesterday', 'গতকাল'], week: ['This week', 'এই সপ্তাহে'],
  lastWeek: ['Last week', 'গত সপ্তাহে'], month: ['This month', 'এই মাসে'], lastMonth: ['Last month', 'গত মাসে'],
  year: ['This year', 'এই বছরে'], lastYear: ['Last year', 'গত বছরে'],
}
const singular = { eggs: 'egg', births: 'birth', deaths: 'death', animals: 'animal' }
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)
const records = {
  branches: ['active branch', 'active branches', 'সক্রিয় শাখা'],
  enclosures: ['enclosure', 'enclosures', 'এনক্লোজার'],
  reviews: ['submission pending review', 'submissions pending review', 'যাচাইয়ের অপেক্ষায় থাকা রেকর্ড'],
  orders: ['buyer order', 'buyer orders', 'ক্রেতার অর্ডার'],
  tracker: ['active order', 'active orders', 'চলমান অর্ডার'],
  complaints: ['complaint', 'complaints', 'অভিযোগ'],
  utilities: ['utility bill', 'utility bills', 'ইউটিলিটি বিল'],
  staff: ['staff account', 'staff accounts', 'স্টাফ অ্যাকাউন্ট'],
  crops: ['crop cycle', 'crop cycles', 'ফসল চক্র'],
  workers: ['worker', 'workers', 'কর্মী'],
}
const highlightKeys = {
  inventory: ['empty', 'expired', 'low', 'expiring'],
  orders: ['pastReadyBy', 'deliveries', 'ready'],
  tracker: ['late', 'unknown', 'on_track', 'ready'],
  crops: ['harvestLate', 'harvestSoon', 'growing'],
  utilities: ['overdue', 'unpaid', 'billsSoon'],
  staff: ['pending', 'active'], reviews: ['returned', 'approved'],
  enclosures: ['occupied', 'capacity', 'full'],
}

export function insight(question, data, blocks, bn, format) {
  const { period, product, focus, daily, summary, alerts } = question
  const lang = bn ? 1 : 0
  const number = n => format('', n)
  const days = (Date.parse(data.to) - Date.parse(data.from)) / 86400000 + 1
  const rolling = period?.days || ['seven', 'thirty', 'ninety'].includes(period)
  const when = periods[period]?.[lang] || (rolling
    ? bn ? `গত ${number(days)} দিনে` : `Over the last ${number(days)} days`
    : bn ? 'এই সময়ে' : 'In that period')
  const list = items => new Intl.ListFormat(bn ? 'bn' : 'en', { type: 'conjunction' }).format(items)
  const quantity = ([name, local, unit, localUnit], n) => {
    if (bn) return `${number(n)}${unit ? ' ' + localUnit : 'টি'} ${local}`
    return `${number(n)} ${unit ? unit + ' of ' : ''}${n === 1 && singular[name] || name}`
  }

  if (alerts) {
    if (!blocks.length) return bn ? 'আপনার দেখা রেকর্ডে এখন কোনো সতর্কতা নেই।' : 'I don’t see any alerts in the records you can access.'
    const highlights = blocks.flatMap(({ rows, section }) => rows.map(row => {
      const category = records[section]
      const prefix = category ? (bn ? category[2] : capitalize(category[1])) + ' · ' : ''
      return `${prefix}${row.label} — **${row.value}**`
    })).slice(0, 3)
    return (bn ? 'আগে এগুলো দেখে নিন।\n' : 'I’d check these first.\n') + highlights.join('\n')
  }

  function compare(section, values, rows, prior) {
    if (values.count === 0 || prior.count === 0) {
      if (!values.count && !prior.count) return bn ? 'দুই সময়ের কোনোটিতেই রেকর্ড নেই।' : 'I found no entries in either period.'
      if (values.count === 0) return bn ? 'এই সময়ে রেকর্ড নেই, তাই পরিবর্তন বোঝা যাচ্ছে না।' : 'I found no entries for this period, so I can’t tell how much changed.'
    }
    const keys = section === 'production'
      ? focus ? [focus] : Object.keys(outputs).filter(k => values[k] || prior[k])
      : [focus || (product ? 'sold' : section === 'workers' ? 'count' : section)]
    const changes = keys.map(key => rows.find(r => r.key === key && r.before != null)).filter(Boolean)
    changes.sort((a, b) => Number(values[b.key] !== prior[b.key]) - Number(values[a.key] !== prior[a.key]))
    if (!changes.length) return bn ? 'তুলনার জন্য পর্যাপ্ত তথ্য নেই।' : 'There isn’t enough recorded output to compare.'
    const lines = changes.slice(0, 3).map(({ key, label, before, value }) => {
      const base = prior[key]
      const change = Math.round((values[key] - base) * 100) / 100
      if (prior.count === 0) return bn ? `${label} **${value}**। আগের সময়ে রেকর্ড নেই।` : `${label} came to **${value}**. There were no entries in the comparison period.`
      if (!change) return bn ? `${label} **${value}**, আগের মতোই।` : `${label} stayed at **${value}**.`
      const percent = base > 0 && values[key] >= 0 ? Math.abs(change) * 100 / base : 0
      const pct = percent >= 0.01 ? ` (${number(percent)}%)` : ''
      if (bn) return `${label} ${before} থেকে **${value}** হয়েছে${pct}।`
      if (section === 'production' && outputs[key][2]) {
        const [name, , unit] = outputs[key]
        return `${capitalize(name)} output ${change > 0 ? 'rose' : 'fell'} from ${before} to **${value} ${unit}**${pct}.`
      }
      return `${label} ${change > 0 ? 'rose' : 'fell'} from ${before} to **${value}**${pct}.`
    })
    // Revenue = number of sales × average sale. Give observable factors, never infer a cause.
    if (section === 'sales' && !product && !focus && values.count > 0 && prior.count > 0 && values.sales !== prior.sales) {
      const before = format('sales', prior.sales / prior.count)
      const after = format('sales', values.sales / values.count)
      const counts = `${number(prior.count)} → ${number(values.count)}`
      lines.push(bn ? `বিক্রির সংখ্যা ${counts}। প্রতি বিক্রির গড় ${before} → ${after}।`
        : `Sales entries ${counts}. Average sale ${before} → ${after}.`)
    }
    if (section === 'expenses' && focus === 'net') {
      const revenue = row => format('sales', row.net + row.expenses)
      const sales = `${revenue(prior)} → ${revenue(values)}`
      const expenses = `${format('expenses', prior.expenses)} → ${format('expenses', values.expenses)}`
      lines.push(bn ? `বিক্রি ${sales}। খরচ ${expenses}।` : `Sales ${sales}. Expenses ${expenses}.`)
    }
    return lines.join(' ')
  }

  function describe({ section, rows }) {
    const v = data.results[section]
    const prior = data.comparison?.results[section]
    if (prior) return compare(section, v, rows, prior)
    const row = rows.find(r => r.key === focus) || rows[0]
    if (section === 'production') {
      if (v.count === 0) {
        if (focus && focus !== 'count') return bn
          ? `${when} ${outputs[focus][1]} উৎপাদনের কোনো রেকর্ড নেই।`
          : `I found no ${outputs[focus][0]} in the production records ${when.toLowerCase()}.`
        return bn ? `${when} উৎপাদনের কোনো রেকর্ড নেই।` : `I found no production entries ${when.toLowerCase()}.`
      }
      if (focus === 'count') {
        return bn ? `${when} ${number(v.count)}টি উৎপাদন রেকর্ড আছে।`
          : `I found **${number(v.count)}** production ${v.count === 1 ? 'entry' : 'entries'} ${when.toLowerCase()}.`
      }
      if (focus && !v[focus]) return bn ? `${when} ${outputs[focus][1]} উৎপাদনের মোট পরিমাণ শূন্য।` : `I found no ${outputs[focus][0]} in the production totals ${when.toLowerCase()}.`
      const keys = focus ? [focus] : Object.keys(outputs).filter(key => v[key] > 0)
      if (keys.length === 0) return bn ? 'উৎপাদনের রেকর্ড আছে, তবে কোনো পরিমাণ দেখানো নেই।' : 'I found production entries, but no positive quantities were recorded.'
      const items = keys.slice(0, 3).map(key => quantity(outputs[key], daily ? v[key] / days : v[key]))
      if (daily) return bn ? `${number(days)} দিনে দৈনিক গড় **${list(items)}**।` : `You averaged **${list(items)}** per day over ${number(days)} ${days === 1 ? 'day' : 'days'}.`
      const extra = keys.length > 3 ? (bn ? ' আরও তথ্য নিচে আছে।' : ' There’s more in the breakdown.') : ''
      return bn ? `${when} **${list(items)}** রেকর্ড হয়েছে।${extra}` : `${when}, you recorded **${list(items)}**.${extra}`
    }
    if (section === 'sales') {
      const name = product ? products[product][lang] : ''
      if (v.count === 0) return bn ? `${when} ${name} বিক্রির কোনো রেকর্ড নেই।` : period === 'allTime'
        ? `I found no ${name ? name + ' ' : ''}sales in the available records.` : `I found no ${name ? name + ' ' : ''}sales ${when.toLowerCase()}.`
      if (daily && product) {
        const amount = quantity(products[product], v.sold / days)
        return bn ? `দৈনিক গড় বিক্রি **${amount}**।` : `You sold an average of **${amount}** per day.`
      }
      if (!daily) {
        const amount = format('sales', v.sales)
        const sold = product ? quantity(products[product], v.sold) : ''
        const due = v.due > 0 || focus === 'due' ? format('due', v.due) : ''
        if (bn) return `${when} ${sold ? sold + ' ' : ''}বিক্রি হয়েছে **${amount}**।` + (due ? ` পাওনা **${due}**।` : '')
        return (product ? `${when}, you sold **${sold}** for ${amount}.` : `${when}, sales totaled **${amount}**.`)
          + (due ? ` **${due}** is outstanding.` : '')
      }
    }
    if (daily) {
      const amount = format(row.key, v[row.key] / days)
      return bn ? `দৈনিক গড় ${row.label} **${amount}**।` : `${row.label} averaged **${amount}** per day.`
    }
    if (section === 'expenses') {
      const spent = format('expenses', v.expenses)
      const net = format('net', Math.abs(v.net))
      if (bn) return `${when} খরচ **${spent}**। বিক্রি ও খরচের পার্থক্য **${format('net', v.net)}**।`
      const balance = !v.net ? 'Sales and expenses were equal.' : v.net > 0 ? `Sales exceeded expenses by **${net}**.` : `Expenses exceeded sales by **${net}**.`
      return `${when}, expenses totaled **${spent}**. ${balance}`
    }
    if (section === 'animals') {
      return bn ? `আপনার **${number(v.animals)}টি** পশুপাখির মধ্যে ${number(v.healthy)}টি সুস্থ।`
        : `You have **${number(v.animals)}** ${v.animals === 1 ? 'animal' : 'animals'}. ${number(v.healthy)} healthy, ${number(v.watch)} under observation and ${number(v.affected)} affected.`
    }
    if (section === 'inventory') {
      return bn ? `**${number(v.low)}টি** পণ্যের মজুত ন্যূনতম সীমায় বা নিচে। মজুত শেষ ${number(v.empty)}টির।`
        : `**${number(v.low)}** of ${number(v.count)} inventory items are at or below minimum stock. **${number(v.empty)}** out of stock.`
    }
    if (section === 'workers' && (focus || period !== 'today')) {
      if (!v.count) return bn ? `${when} হাজিরার রেকর্ড নেই।` : `I found no attendance entries ${when.toLowerCase()}.`
      return bn ? `${when} হাজিরার ${number(v.count)}টি রেকর্ডে উপস্থিত **${number(v.present)}**, অনুপস্থিত **${number(v.absent)}**।`
        : `${when}, ${number(v.count)} attendance entries show **${number(v.present)}** present and **${number(v.absent)}** absent.`
    }
    const priority = highlightKeys[section] || rows.map(r => r.key)
    const details = priority.map(key => rows.find(r => r.key === key && r !== row))
      .filter(r => r && (v[r.key] > 0 || section === 'enclosures')).slice(0, 3)
    const [one, many, local] = records[section] || [row.label, row.label, row.label]
    const head = bn ? `${local} **${row.value}টি**।` : `I found **${row.value}** ${v[row.key] === 1 ? one : many}.`
    return [head, ...details.map(r => `${r.label} — **${r.value}**`)].join('\n')
  }

  const visible = summary ? blocks.filter(block => data.results[block.section][block.rows[0].key] || block.section === 'expenses').slice(0, 2) : blocks
  const lines = (visible.length ? visible : blocks).slice(0, 3).map(describe)
  if (question.explain) lines.push(bn ? 'শুধু মোট হিসাব দেখে কারণ বলা যায় না। সংশ্লিষ্ট রেকর্ডগুলো দেখে নিন।' : 'The totals alone can’t explain why. Check the individual entries for missing dates or unusual quantities.')
  return lines.join('\n') || (bn ? 'এই সময়ের তথ্য নেই।' : 'I couldn’t find figures for that period.')
}
