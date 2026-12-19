import { z } from 'zod'
import { canAccess } from '../utils/access.js'
import { dateKey } from '../controllers/dashboardController.js'
import { productionStock, STOCK_UNITS } from '../controllers/productionStock.js'
import { Expense } from '../models/Expense.js'
import { readDailyBrief } from './dailyBrief.js'
import { farmTrends, trendMetrics } from './farmTrends.js'
import {
  animalSpecies, canReadSection, datedNames, periodDates, periodNames, readFarmData,
  saleProducts, sectionNames, validateFarmQuery,
} from './farmSummary.js'
import kb from './knowledge.json' with { type: 'json' }

// One definition drives Gemini's declarations and the independent server-side validator.
const choice = values => ({ schema: z.enum(values), spec: { type: 'STRING', enum: values } })
const many = (values, limit) => ({
  schema: z.array(z.enum(values)).min(1).max(limit),
  spec: { type: 'ARRAY', items: choice(values).spec, minItems: 1, maxItems: limit },
})
const string = (description, max) => ({
  schema: z.string().trim().min(1).max(max), spec: { type: 'STRING', description },
})
const number = { schema: z.number().finite().min(-1e15).max(1e15), spec: { type: 'NUMBER' } }
const period = string(`One of ${periodNames.join(', ')}, Nd for a rolling 1–366 days, or YYYY-MM-DD/YYYY-MM-DD inclusive through today.`, 21)
const compareTo = string('Optional comparison period in the same format, or previous for an equal-length preceding period.', 21)
period.schema = z.union([z.enum(periodNames), z.string().regex(/^(?:\d{1,3}d|\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d)$/)])
compareTo.schema = z.union([period.schema, z.literal('previous')])
const dates = { period, compareTo }
const categories = new Set(['animal_purchase', 'feed', 'medicine', 'salaries', 'transport', 'equipment', 'maintenance', 'rent', 'utilities', 'other'])

function parsePeriod(value) {
  if (/^\d{1,3}d$/.test(value)) return { days: Number(value.slice(0, -1)) }
  if (value?.includes('/')) {
    const [from, to, extra] = value.split('/')
    if (extra === undefined) return { from, to }
  }
  return value
}

function tool(description, fields, required, run) {
  const properties = {}, shape = {}
  for (const [key, { spec, schema }] of Object.entries(fields)) {
    properties[key] = spec
    shape[key] = required.includes(key) ? schema : schema.optional()
  }
  return {
    declaration: { description, ...(required.length || Object.keys(fields).length
      ? { parameters: { type: 'OBJECT', properties, required } } : {}) },
    schema: z.object(shape).strict(), run,
  }
}

function calculate({ operation, a, b }) {
  if (!b && ['divide', 'percent', 'percent_change'].includes(operation)) return { undefined: 'zero denominator' }
  const value = { add: a + b, subtract: a - b, multiply: a * b, divide: a / b,
    percent: a / b * 100, percent_change: (a - b) / b * 100 }[operation]
  return Number.isFinite(value) ? { value: Number(value.toFixed(4)) } : { error: 'undefined' }
}

// Never expose the daily brief's document IDs, order references, buyer or staff details.
function operationalFacts(brief, alias) {
  const alerts = brief.alerts.map(alert => {
    if (alert.type === 'stock') return { type: 'stock', item: alias(alert.name), quantity: alert.quantity,
      minimum: alert.minimumThreshold, unit: alias(alert.unit) }
    if (alert.type === 'review') return { type: 'review', submittedOn: alert.submittedOn }
    return { type: 'order', reason: alert.reason, readyBy: alert.readyBy, estimatedOn: alert.estimatedOn,
      items: alert.items.slice(0, 8).map(({ product, actual, planned, projected, gap }) => ({ product, actual, planned, projected, gap })) }
  })
  const agenda = Object.fromEntries(Object.entries(brief.agenda).map(([key, sets]) => [
    key, Object.fromEntries(Object.entries(sets).map(([bucket, { count, ready, records }]) =>
      [bucket, { count, ready, dates: records.map(r => r.due) }])),
  ]))
  return { today: brief.today, through: brief.through, unavailable: brief.unavailable,
    attention: brief.attention, topAlerts: alerts, agenda, metrics: brief.metrics, coverage: brief.coverage }
}

export function farmTools({ user, scope, branchId, now, alias, read = readFarmData, brief = readDailyBrief }) {
  const permitted = key => canReadSection(user, key)
  const accessible = sectionNames.filter(permitted)
  const dated = datedNames.filter(permitted)
  const current = accessible.filter(key => !dated.includes(key))
  const by = ['product', 'day', ...(permitted('enclosures') ? ['enclosure'] : []), ...(permitted('branches') ? ['branch'] : [])]
  const tools = new Map()
  const add = (name, ...params) => tools.set(name, tool(...params))

  async function report({ period = 'today', compareTo, detail, ...params }) {
    const request = { ...params, period: parsePeriod(period), compareTo: parsePeriod(compareTo) }
    const query = validateFarmQuery(user, request)
    const data = await read(user, scope, query, now)
    const hideNames = result => {
      if (!result.ranking) return result
      const { ranking } = result
      const rows = detail === 'list' || ranking.mixedUnits ? ranking.rows
        : ranking.rows.filter(row => row.value === ranking.rows[0].value)
      return { ...result, ranking: { ...ranking, rows: rows.map(row => ({
        ...row, name: query.ranking.by === 'day' ? row.name : alias(row.name),
      })) }, comparison: result.comparison && hideNames(result.comparison) }
    }
    return { facts: hideNames(data), evidence: { question: request, data } }
  }

  if (current.length) add('current_status',
    'Current snapshots only. Animal health, enclosures, inventory levels and expiry, crop stages and harvests, order status and tracker estimates, bills, staff, reviews, complaints, branches. Request several sections together.',
    { sections: many(current, current.length) }, ['sections'], report)
  if (dated.length) add('period_totals',
    'Read one or more dated sections together. Sales value, paid and outstanding in BDT. Expenses includes payroll and bills and returns net = sales minus costs. Workers gives attendance entries and current workforce. Production includes milk L, eggs pcs, harvest/fish/meat kg, births and deaths.',
    { sections: many(dated, dated.length), ...dates }, ['sections', 'period'], report)
  if (dated.length) add('farm_trends',
    'Compare up to five metrics side by side over time. Maximum 31 buckets, choose a coarser interval for longer periods. Calendar weeks start Sunday. First and last buckets can be partial. Zeros include days with no records. Use for trends, peaks and unusual changes.',
    { period, metrics: many(dated.flatMap(section => trendMetrics[section]), 5), interval: choice(['day', 'week', 'month']) },
    ['period', 'metrics', 'interval'], args => farmTrends(user, scope, now, { ...args, period: parsePeriod(args.period) }))
  if (permitted('animals')) add('count_animals', 'Count active animals of one species now without double counting tags and enclosure totals.',
    { species: choice(animalSpecies) }, ['species'], args => report({ ...args, sections: ['animals'] }))
  if (permitted('sales')) add('product_sales', 'One product’s quantity sold, gross sales, payments and outstanding balance.',
    { product: choice(saleProducts), ...dates }, ['product', 'period'], args => report({ ...args, sections: ['sales'] }))

  for (const source of ['sales', 'production'].filter(permitted)) {
    const sales = source === 'sales'
    add('rank_' + source,
      `Rank ${source} by product, day or accessible location. Defaults to the leader plus ties. Use detail=list for multiple ranks or runners-up (up to ten). Respect ties, skipped unlinked records, and mixed units.${sales ? ' Revenue is gross value, quantity is units sold.' : ' Uses saleable yield, excluding weigh-ins and livestock events.'}`,
      { ...dates, by: choice(by), direction: choice(['highest', 'lowest']), detail: choice(['leader', 'list']),
        metric: choice(sales ? ['quantity', 'entries', 'revenue', 'received', 'outstanding'] : ['quantity', 'entries']),
        item: choice([...Object.keys(STOCK_UNITS), ...(sales ? ['animal'] : [])]),
        unit: choice(sales ? ['kg', 'L', 'pcs', 'head'] : ['kg', 'L', 'pcs']) },
      ['by', 'metric', 'period'], ({ period, compareTo, detail, ...ranking }) => report({ sections: [source], period, compareTo, detail, ranking }))
  }
  if (permitted('sales') && permitted('production')) add('product_stock',
    'Current cumulative output and sold amounts and their remaining balance by product. Does not deduct order reservations. Not input inventory.',
    {}, [], async () => ({ facts: { stock: await productionStock(scope) }, routes: ['production', 'sales'] }))
  if (permitted('expenses')) add('expense_categories',
    'Largest ten direct expense categories by BDT for one period. Excludes separate payroll and utility bill records.',
    { period }, ['period'], async args => {
      const query = validateFarmQuery(user, { period: parsePeriod(args.period), sections: ['expenses'] })
      const range = periodDates(query.period, now)
      if (range.to > dateKey(now)) throw new Error('Future period')
      const rows = await Expense.aggregate([
        { $match: { ...scope, date: { $gte: range.from, $lte: range.to } } },
        { $group: { _id: '$category', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { amount: -1, _id: 1 } }, { $limit: 10 },
      ]).option({ maxTimeMS: 4000 })
      return { facts: { ...range, categories: rows.map(r => ({
        category: categories.has(r._id) ? r._id : alias(r._id), amount: r.amount, count: r.count,
      })) }, routes: ['expenses'] }
    })
  if (permitted('tracker') || permitted('inventory') || (permitted('production') && user.role !== 'supervisor')) {
    add('operations_brief', 'Read immediate risks, inventory shortfalls, production reviews, upcoming deliveries, order deadline gaps, harvests and seven completed days of sales/output. Today is incomplete. Coverage depends on permissions.',
      {}, [], async () => ({ facts: operationalFacts(await brief(user, branchId, now), alias),
        routes: ['tracker', 'inventory', 'production'].filter(permitted) }))
  }
  add('calculate', 'Calculate with verified inputs. percent means 100*a/b. percent_change is 100*(a-b)/b with a=current and b=prior.',
    { operation: choice(['add', 'subtract', 'multiply', 'divide', 'percent', 'percent_change']), a: number, b: number },
    ['operation', 'a', 'b'], args => ({ facts: calculate(args) }))
  add('app_help', 'Read reviewed KhamarBari instructions and feature facts, never live data.',
    { topic: choice(Object.keys(kb)) }, ['topic'], ({ topic }) => ({
      facts: { guidance: topic === 'privacy'
        ? 'Signed-in Chashi can read role- and branch-limited summaries. Gemini may see the current and previous questions, filters and permitted summaries. Leave private details out. Only the user can submit changes.'
        : kb[topic].en }, routes: canAccess(user, topic) ? [topic] : [], links: kb[topic].links,
    }))
  const pages = [...accessible, ...['settings', 'reports'].filter(permitted)]
  if (pages.length) add('show_page', 'Offer a dashboard link or a new entry form for the user to review. Cannot submit changes.',
    { page: choice(pages), action: choice(['open', 'new']) }, ['page', 'action'], ({ page, action }) => {
      const form = action === 'new' && canAccess(user, 'overview') && ({ sales: 'sale', production: 'production', expenses: 'expense' })[page]
      return { facts: { link: page, form: form || null }, routes: [page], form }
    })
  add('respond', 'Finish with a grounded answer after reading evidence, or ask a necessary clarification, or explain a limitation. Call alone.',
    { kind: choice(['answer', 'clarify', 'unavailable']), text: string('The conversational answer in the user’s language. Only plain text and **bold**.', 2400) },
    ['kind', 'text'])
  return tools
}
