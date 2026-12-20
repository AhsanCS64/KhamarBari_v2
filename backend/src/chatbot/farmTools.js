import { z } from 'zod'
import { canAccess } from '../utils/access.js'
import { dateKey } from '../controllers/dashboardController.js'
import { productionStock, STOCK_UNITS } from '../controllers/productionStock.js'
import { Expense } from '../models/Expense.js'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { Inventory } from '../models/Inventory.js'
import { readDailyBrief } from './dailyBrief.js'
import { farmTrends, trendMetrics } from './farmTrends.js'
import {
  animalSpecies, canReadSection, datedNames, periodDates, periodNames, readFarmData,
  saleProducts, sectionNames, validateFarmQuery,
} from './farmSummary.js'
import { canOpen, farmHelp, helpTopics } from './farmHelp.js'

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
const salesPeriod = {
  ...period, schema: z.union([period.schema, z.literal('allTime')]),
  spec: { ...period.spec, description: period.spec.description + ' Use allTime for lifetime sales totals without a comparison.' },
}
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

function literalName(name) {
  const literal = name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&')
  return { $regex: '^' + literal + '$', $options: 'i' }
}

async function readEnclosure(scope, name) {
  const rows = await Enclosure.find({ ...scope, name: literalName(name) },
    'name type speciesId capacity occupied health sickCount lastCheck').limit(2).maxTimeMS(4000).lean()
  if (rows.length !== 1) return { status: rows.length ? 'ambiguous' : 'not_found' }
  const row = rows[0]
  const tagged = await Animal.countDocuments({ ...scope, enclosureId: row._id, status: 'active' }).maxTimeMS(4000)
  return {
    status: 'found', name: row.name, type: row.type, species: row.speciesId, capacity: row.capacity,
    occupied: Math.max(row.occupied || 0, tagged), health: row.health, sickCount: row.sickCount, lastCheck: row.lastCheck,
  }
}

async function readInventoryItem(scope, name) {
  const rows = await Inventory.find({ ...scope, name: literalName(name) },
    'name quantity unit minimumThreshold expiryDate').limit(2).maxTimeMS(4000).lean()
  if (rows.length !== 1) return { status: rows.length ? 'ambiguous' : 'not_found' }
  return { status: 'found', ...rows[0] }
}

// Use temporary labels for order references. Keep IDs, buyer and staff details on the server.
function operationalFacts(brief, alias) {
  const alerts = brief.alerts.map(alert => {
    if (alert.type === 'stock') return { type: 'stock', item: alias(alert.name), quantity: alert.quantity,
      minimum: alert.minimumThreshold, unit: alias(alert.unit) }
    if (alert.type === 'review') return { type: 'review', submittedOn: alert.submittedOn }
    return { type: 'order', order: /^ORD-[A-Z0-9]{8}$/.test(alert.reference) ? alias(alert.reference) : undefined,
      reason: alert.reason, readyBy: alert.readyBy, estimatedOn: alert.estimatedOn,
      items: alert.items.slice(0, 8).map(({ product, actual, planned, projected, gap }) => ({ product, actual, planned, projected, gap })) }
  })
  const agenda = Object.fromEntries(Object.entries(brief.agenda).map(([key, sets]) => [
    key, Object.fromEntries(Object.entries(sets).map(([bucket, { count, ready, records }]) =>
      [bucket, { count, ready, records: records.map(r => key === 'harvests'
        ? { due: r.due, crop: alias(r.title), field: alias(r.field) } : { due: r.due }) }])),
  ]))
  return { today: brief.today, through: brief.through, unavailable: brief.unavailable,
    attention: brief.attention, topAlerts: alerts, agenda, metrics: brief.metrics, coverage: brief.coverage }
}

export function farmTools({ user, scope, branchId, now, alias, resolveLabel, lang = 'en',
  read = readFarmData, brief = readDailyBrief, enclosure = readEnclosure, inventoryItem = readInventoryItem }) {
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
    'Current dashboard snapshots only. Select one or more relevant sections. Reviews is production submission status. Complaints is visible complaint status. Use the dedicated status tools for direct questions about a submission or complaint.',
    { sections: many(current, current.length) }, ['sections'], report)
  if (permitted('reviews')) add('production_review_status',
    'Check approval status of production submissions. For supervisors returns counts of their own pending, returned and approved submissions. For reviewers returns pending submissions they can review. Use this for whether a submission was accepted or is waiting for approval, separately from output totals.',
    {}, [], async () => ({
      ...await report({ sections: ['reviews'] }), routes: ['production'],
    }))
  if (permitted('complaints')) add('complaint_status',
    'Read status counts for complaints visible to the current account. Use this for whether a complaint was submitted, returned, forwarded, resolved or declined. The reader’s role determines which records are visible. Never disclose complaint descriptions or people.',
    {}, [], async () => ({
      ...await report({ sections: ['complaints'] }), routes: ['complaints'],
    }))
  if (dated.length) add('period_totals',
    'Read one or more dated sections together. Sales value, paid and outstanding in BDT. Expenses includes payroll and bills and returns net = sales minus costs. Workers gives attendance entries and current workforce. Production includes milk L, eggs pcs, harvest/fish/meat kg, births and deaths.',
    { sections: many(dated, dated.length), ...dates, ...(permitted('sales') && { period: salesPeriod }) }, ['sections', 'period'], report)
  if (dated.length) add('farm_trends',
    'Compare up to five metrics side by side over time. Maximum 31 buckets, choose a coarser interval for longer periods. Calendar weeks start Sunday. First and last buckets can be partial. Zeros include days with no records. Use for trends, peaks and unusual changes.',
    { period, metrics: many(dated.flatMap(section => trendMetrics[section]), 5), interval: choice(['day', 'week', 'month']) },
    ['period', 'metrics', 'interval'], args => farmTrends(user, scope, now, { ...args, period: parsePeriod(args.period) }))
  if (permitted('animals')) add('count_animals', 'Count active animals of one species now without double counting tags and enclosure totals.',
    { species: choice(animalSpecies) }, ['species'], args => report({ ...args, sections: ['animals'] }))
  if (permitted('enclosures')) add('enclosure_status',
    'Check current capacity, occupied spaces, livestock type and group-level health for one named enclosure. Use occupancy for questions about fullness or open spaces. If ambiguous, ask the user to select a branch.',
    { name: string('Exact name or enclosure label', 100), focus: choice(['occupancy', 'overview']) },
    ['name'], async ({ name, focus = 'overview' }) => {
      const data = await enclosure(scope, resolveLabel(name))
      const routes = canAccess(user, 'animals') ? ['enclosures'] : ['production']
      if (data.status !== 'found') return { facts: data, routes }
      const { type, species, health, lastCheck, ...facts } = data
      if (focus === 'occupancy') return { routes, facts: {
        status: data.status, name: alias(data.name), capacity: data.capacity, occupied: data.occupied,
        available: Math.max(0, data.capacity - data.occupied),
      } }
      return { facts: { ...facts, name: alias(data.name), type: type && alias(type),
        species: animalSpecies.includes(species) ? species : undefined,
        groupHealth: ['healthy', 'watch', 'treatment', 'quarantine'].includes(health) ? health : 'unknown',
        lastCheck: /^\d{4}-\d\d-\d\d$/.test(lastCheck) ? lastCheck : undefined,
      }, routes }
    })
  if (permitted('inventory')) add('inventory_item',
    'Check the current quantity, reorder threshold and expiry of one named supply such as feed. For low stock across the branch use operations_brief. On multiple matches ask the farmer to select a branch.',
    { name: string('Exact item name or item label from an earlier tool call', 100) }, ['name'], async ({ name }) => {
      const result = await inventoryItem(scope, resolveLabel(name))
      const { status, quantity, minimumThreshold, expiryDate, unit } = result
      return { routes: ['inventory'], facts: status !== 'found' ? { status } : {
        status, item: alias(result.name), quantity, minimumThreshold,
        unit: ['kg', 'g', 'L', 'ml', 'pcs', 'bags'].includes(unit) ? unit : alias(unit),
        expiryDate: /^\d{4}-\d\d-\d\d$/.test(expiryDate) ? expiryDate : undefined,
      } }
    })
  if (permitted('sales')) add('product_sales', 'One product’s quantity sold, gross sales, payments and outstanding balance.',
    { product: choice(saleProducts), ...dates, period: salesPeriod }, ['product', 'period'], args => report({ ...args, sections: ['sales'] }))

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
    add('operations_brief', 'Read immediate risks, inventory shortfalls, production reviews, upcoming deliveries, order deadline gaps, harvests and seven completed days of sales/output. The preview shows up to three priority alerts overall, with total counts separately. Today is incomplete. Coverage depends on permissions.',
      {}, [], async () => ({ facts: operationalFacts(await brief(user, branchId, now), alias),
        routes: ['tracker', 'inventory', 'production'].filter(permitted) }))
  }
  add('calculate', 'Calculate with verified inputs. percent means 100*a/b. percent_change is 100*(a-b)/b with a=current and b=prior.',
    { operation: choice(['add', 'subtract', 'multiply', 'divide', 'percent', 'percent_change']), a: number, b: number },
    ['operation', 'a', 'b'], args => ({ facts: calculate(args) }))
  add('app_help', 'Read reviewed KhamarBari instructions, including role-specific steps and available pages. Use for how-to questions before replying. Select utilities for bills, tracker for order forecasts, orders for order entry, production for submission and approval steps, crops for field work, and staff for login invitations.',
    { topic: choice(helpTopics) }, ['topic'], ({ topic }) => {
      const { text, routes, links } = farmHelp(user, topic, lang)
      return { facts: { guidance: topic === 'privacy'
        ? 'Signed-in Chashi can read role- and branch-limited summaries. Gemini may see the current and previous questions, filters and permitted summaries. Leave private details out. Only the user can submit changes.'
        : text, availablePages: routes }, routes, links }
    })
  const pages = [...new Set([...accessible, ...['settings', 'reports', 'profile'].filter(page => canOpen(user, page))])]
  if (pages.length) add('show_page', 'Offer a dashboard link or a new entry form for the user to review. Cannot submit changes.',
    { page: choice(pages), action: choice(['open', 'new']) }, ['page', 'action'], ({ page, action }) => {
      const form = action === 'new' && canAccess(user, 'overview') && ({ sales: 'sale', production: 'production', expenses: 'expense' })[page]
      return { facts: { link: page, form: form || null }, routes: [page], form }
    })
  add('respond', 'Finish with a grounded answer after reading evidence, or ask a necessary clarification, or explain a limitation. Call alone.',
    { kind: choice(['answer', 'clarify', 'unavailable']), text: string('The conversational answer in the user’s language. Only plain text and **bold**.', 2400),
      choices: { schema: z.array(z.string().trim().min(1).max(80)).max(3),
        spec: { type: 'ARRAY', maxItems: 3, items: { type: 'STRING' },
          description: 'Optional short replies the user can tap. Only for clarification, in the same language. No links or labels.' } } },
    ['kind', 'text'])
  return tools
}
