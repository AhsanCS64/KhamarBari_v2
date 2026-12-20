import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { agentAnswer, roleAccessAnswer } from '../../frontend/src/components/chatbot/agentAnswer.js'
import { farmAnswer } from '../../frontend/src/components/chatbot/farmAnswers.js'
import { farmQuestion } from '../../frontend/src/components/chatbot/farmQuestions.js'

// Run against a disposable replica set. This suite always overrides the app's
// database and signing settings before importing it.
const uri = process.env.CHASHI_QA_URI
const withGemini = process.env.CHASHI_QA_GEMINI === '1'
const selected = new Set(process.env.CHASHI_QA_CASES?.split(',').filter(Boolean) || [])

test('Chashi launch check through KhamarBari’s HTTP workflows', { skip: !uri, timeout: 360000 }, async t => {
  const url = new URL(uri)
  assert.equal(url.protocol, 'mongodb:')
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname) && !url.username && !url.password)
  assert.match(url.pathname, /^\/chashi_qa_[a-z0-9_]+$/)
  process.env.MONGODB_URI = uri
  process.env.JWT_SECRET = 'chashi-local-qa-key-never-used-outside-tests'
  process.env.CHATBOT_ENABLED = 'true'
  process.env.CHATBOT_ORIGINS = 'http://127.0.0.1:5187'
  process.env.CHATBOT_DAILY_LIMIT = '500'
  if (!withGemini) process.env.GEMINI_API_KEY = ''
  const { connectDB } = await import('../src/config/db.js')
  const { env } = await import('../src/config/env.js')
  if (withGemini) assert.ok(env.chatbot.key, 'Configure the server Gemini key for this optional run')
  const mongoose = await connectDB()
  t.after(() => mongoose.disconnect())
  assert.equal(await mongoose.connection.db.collection('users').countDocuments(), 0, 'Use a fresh QA database')
  const { default: app } = await import('../src/app.js')
  const { User } = await import('../src/models/User.js')
  const { dateKey } = await import('../src/controllers/dashboardController.js')
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const origin = 'http://127.0.0.1:5187'
  const base = `http://127.0.0.1:${server.address().port}/api`
  const password = 'chashi-qa-fixture-pass'
  const contact = i => '0190000' + String(i).padStart(4, '0')
  const today = dateKey(new Date())
  const later = days => new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10)
  async function api(path, token, body, { method = body ? 'POST' : 'GET', status = 200 } = {}) {
    const res = await fetch(base + path, {
      method, headers: { Origin: origin, ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    assert.equal(res.status, status, `${method} ${path} returned ${res.status}${res.ok ? '' : ' ' + text.slice(0, 300)}`)
    return res.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text
  }
  const create = (path, token, body) => api(path, token, body, { status: 201 })
  async function register(i) {
    await create('/auth/register', null, { farmName: 'Chashi QA Farm ' + i, license: 'QA-' + i,
      division: 'Dhaka', district: 'Dhaka', zilla: 'Dhaka', upazila: 'Savar', address: 'QA test address',
      ownerName: 'QA Owner', nid: '0000000000', contact: contact(i), password })
    return (await api('/auth/login', null, { contact: contact(i), password })).token
  }
  const owner = await register(1), outside = await register(2)
  async function addBranch(token, name) {
    const result = await create('/branches', token, { name, location: 'Savar', managerName: 'QA Branch Lead', managerContact: contact(1) })
    return result.branch._id
  }
  const main = await addBranch(owner, 'Meadow Branch')
  const other = await addBranch(owner, 'Riverside Branch')
  const outsideBranch = await addBranch(outside, 'Independent Farm Branch')
  const accounts = { owner }
  let i = 3
  for (const role of ['manager', 'supervisor', 'production_manager', 'crop_manager', 'worker']) {
    const number = contact(i++)
    const { setupToken } = await create('/staff', owner, { role, name: 'QA ' + role, contact: number, branchId: main })
    await api('/auth/staff-setup', null, { token: setupToken, password })
    accounts[role] = (await api('/auth/login', null, { contact: number, password })).token
  }
  // The app supports admin access, although staff invitation deliberately excludes it.
  await User.updateOne({ contact: contact(2) }, { role: 'admin' })
  accounts.admin = (await api('/auth/login', null, { contact: contact(2), password })).token
  const { enclosure } = await create('/enclosures', owner, {
    branchId: main, name: 'Demo Coop', type: 'poultry', speciesId: 'chicken', size: 25, occupied: 8, capacity: 20,
  })
  const { submission } = await create('/production/submissions', accounts.supervisor, {
    type: 'egg', date: today, quantity: 50, unit: 'pcs', enclosureId: enclosure._id,
  })
  const scopedRead = (token, sections, branchId = 'all', extra = {}) => api('/dashboard/chashi', token, {
    sections, period: 'today', branchId, localSummary: true, ...extra,
  })
  async function localReport(token, message, locale) {
    const { user } = await api('/auth/me', token)
    const question = farmQuestion(message, [], user)
    if (!question) return null
    if (question.kind === 'access') return { answer: roleAccessAnswer(locale) }
    const { sections, period, compareTo, product, species, ranking } = question
    const data = question.kind ? undefined : await scopedRead(token, sections, 'all', { period, compareTo, product, species, ranking })
    return { answer: farmAnswer(question, message, locale === 'bn', data), data }
  }
  assert.equal((await scopedRead(accounts.supervisor, ['reviews'])).results.reviews.pending, 1)
  await api('/production/submissions/' + submission._id, accounts.production_manager, { action: 'approve' }, { method: 'PATCH' })
  await create('/sales', accounts.manager, { itemType: 'egg', quantity: 20, unit: 'pcs', unitPrice: 12,
    date: today, buyer: 'QA Buyer', paymentStatus: 'partial', paidAmount: 200, enclosureId: enclosure._id })
  await create('/expenses', accounts.manager, { title: 'QA feed purchase', amount: 65, date: today, category: 'feed' })
  await create('/inventory', accounts.manager, { name: 'Layer Feed', category: 'feed', unit: 'kg', quantity: 4, minimumThreshold: 10 })
  const { order } = await create('/orders', owner, { branchId: main, buyer: 'QA Buyer', orderDate: today,
    readyBy: later(1), deliveryDate: later(2), items: [{ product: 'egg', quantity: 100, unitPrice: 12 }] })
  await api('/orders/' + order._id + '/actions', owner, { action: 'confirm' })
  const { field } = await create('/crops/fields', accounts.crop_manager, { name: 'Demo Field', areaAcres: 1.5 })
  const { cycle } = await create('/crops/cycles', accounts.crop_manager, {
    fieldId: field._id, cropName: 'Demo Spinach', expectedHarvestOn: later(4), targetKg: 100,
  })
  await api('/crops/cycles/' + cycle._id, accounts.crop_manager, { action: 'start', plantedOn: today }, { method: 'PATCH' })
  await create('/crops/cycles/' + cycle._id + '/work', accounts.crop_manager, { type: 'irrigation', date: today })
  await create('/complaints', accounts.worker, { category: 'supervisor', incidentDate: today, description: 'QA private complaint fixture.' })
  await create('/expenses', owner, { branchId: other, title: 'Other branch feed', amount: 701, date: today, category: 'feed' })

  await t.test('all seven roles authenticate and preserve farm, branch and complaint visibility', async () => {
    for (const [role, token] of Object.entries(accounts)) assert.equal((await api('/auth/me', token)).user.role, role)
    assert.equal((await scopedRead(accounts.worker, ['complaints'])).results.complaints.submitted, 1)
    assert.equal((await scopedRead(accounts.supervisor, ['complaints'])).results.complaints.submitted, 0)
    assert.equal((await scopedRead(accounts.manager, ['expenses'])).results.expenses.expenses, 65)
    assert.equal((await scopedRead(owner, ['expenses'])).results.expenses.expenses, 766)
    assert.equal((await scopedRead(accounts.admin, ['expenses'])).results.expenses.expenses, 0)
    assert.deepEqual((await scopedRead(owner, ['sales'], main)).results.sales, { count: 1, sales: 240, received: 200, due: 40 })
    const ask = '/dashboard/chashi/ask'
    await api(ask, null, { message: 'How is my farm?' }, { status: 401 })
    await api(ask, owner, { message: 'How is my farm?', branchId: outsideBranch }, { status: 403 })
    await api(ask, accounts.manager, { message: 'How is my farm?', branchId: other }, { status: 403 })
    const brief = await api('/dashboard/chashi/brief', accounts.production_manager)
    assert.equal(brief.attention.orderRisks, 1)
    assert.equal(brief.attention.lowStock, undefined)
  })

  await t.test('public onboarding and access recovery provide the right next step', async () => {
    for (const [message, language, link] of [
      ['How do I register?', 'en', 'signup'],
      ['কীভাবে নিবন্ধন করব?', 'bn', 'signup'],
      ['Login korte password bhule gechi, ki korbo?', 'latin', 'recovery'],
    ]) {
      const result = await api('/chatbot/message', null, { message, language })
      assert.equal(result.language, language)
      assert.ok(result.links.includes(link), JSON.stringify(result))
    }
  })

  await t.test('verified local reports and reviewed guidance cover common questions during a provider outage', async () => {
    const manager = accounts.manager
    const totals = await localReport(manager, 'Show my branch’s recorded sales and expenses for today.', 'en')
    assert.equal(totals.data.results.sales.sales, 240)
    assert.equal(totals.data.results.expenses.expenses, 65)
    const balance = await localReport(manager, 'আজ কত টাকার বিক্রি বাকি আছে?', 'bn')
    assert.equal(balance.data.results.sales.due, 40)
    assert.match(balance.answer.text, /৪০/)
    const bills = await api('/dashboard/chashi/ask', manager, { message: 'Bill kothay dekhbo?', language: 'latin' })
    assert.equal(bills.mode, 'guide')
    assert.deepEqual(bills.routes, ['utilities'])
    const denied = await localReport(accounts.crop_manager, 'Ei branch er sales koto?', 'latin')
    assert.match(denied.answer.text, /onumoti/)
    assert.equal(denied.data, undefined)
  })

  await t.test('three languages and seven roles use the live authenticated agent', { skip: !withGemini }, async matrix => {
    const checks = [
      ['owner', 'en', 'Where do I invite a new employee to sign in?', /setup|staff/i, 'staff'],
      ['owner', 'bn', 'আজ বিক্রি, পাওনা আর খরচ বাদে কত থাকল?', /240|২৪০/, null, 'sales', true],
      ['owner', 'latin', 'Layer Feed ekhon koto kg ache?', /4|char/i, 'inventory'],
      ['admin', 'en', 'Can I invite staff accounts on this login?', /owner/i],
      ['admin', 'bn', 'আমার খামারে আজ মোট কত টাকার বিক্রি হয়েছে?', /0|০|কোনো|কোনও|পাইনি/, null, 'sales', true],
      ['admin', 'latin', 'Farm er logo kivabe bodlabo?', /settings/i, 'settings'],
      ['manager', 'en', 'Show my branch’s recorded sales and expenses for today.', /240/, null, 'expenses', true],
      ['manager', 'bn', 'আজ কত টাকার বিক্রি বাকি আছে?', /40|৪০/, null, 'sales', true],
      ['manager', 'latin', 'Bill kothay dekhbo?', /utilit|bill/i, 'utilities'],
      ['production_manager', 'en', 'Will any upcoming orders be short of eggs?', /70|short|gap|insufficient/i, 'tracker'],
      ['production_manager', 'bn', 'জমা দেওয়া উৎপাদন কীভাবে অনুমোদন করব?', /অনুমোদন/, 'production'],
      ['production_manager', 'latin', 'Aj koyta dim production record hoise?', /50|panchash/i],
      ['supervisor', 'en', 'Where do I submit egg production for approval?', /submit|review/i, 'production'],
      ['supervisor', 'bn', 'আমার জমা দেওয়া রেকর্ড অনুমোদন হয়েছে কি?', /1|১|অনুমোদ/],
      ['supervisor', 'latin', 'Demo Coop e koyta jayga khali ache?', /12|baro/i],
      ['crop_manager', 'en', 'Where do I log irrigation for an active crop?', /water|irrigation/i, 'crops'],
      ['crop_manager', 'bn', 'এই শাখায় কতগুলি ফসলের চক্র চলছে?', /1|১|এক/],
      ['crop_manager', 'latin', 'Ei branch er sales koto?', /access|permission|onumoti|dekhte|par/i, null, null, true],
      ['worker', 'en', 'Where do I file a workplace complaint?', /complaint/i, 'complaints'],
      ['worker', 'bn', 'আমার কতটি অভিযোগ জমা আছে?', /1|১|এক/, 'complaints', 'complaints', true],
      ['worker', 'latin', 'Amar obhijog ki submit hoise?', /1|ek|submit/i],
    ]
    const cases = checks.filter(([role, language]) => !selected.size || selected.has(role + ':' + language))
    assert.ok(cases.length)
    for (const [index, [role, language, message, match, route, section, allowPartial]] of cases.entries()) {
      if (index) await new Promise(resolve => setTimeout(resolve, 6500))
      await matrix.test(`${role} ` + language + ' · ' + message, async checked => {
        const result = await api('/dashboard/chashi/ask', accounts[role], { message, language })
        assert.equal(result.language, language)
        const report = allowPartial && result.mode === 'fallback' ? await localReport(accounts[role], message, language) : null
        assert.ok(['agent', 'guide'].includes(result.mode) || (allowPartial && result.mode === 'partial') || report, JSON.stringify(result))
        const visible = report?.answer || agentAnswer(result, message, language === 'bn', [])
        assert.match(visible.text, match)
        if (result.mode === 'partial' || report) checked.diagnostic('Verified the local fallback after the provider response failed')
        if (route) assert.ok(result.routes?.includes(route), JSON.stringify(result))
        if (section) assert.ok(report?.data?.results[section] || result.evidence?.some(e => e.question.sections.includes(section)))
        assert.doesNotMatch(visible.text, /QA Buyer|private complaint fixture|Independent Farm Branch|\]\(/)
      })
    }
  })
})
