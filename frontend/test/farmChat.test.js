import test from 'node:test'
import assert from 'node:assert/strict'
import { farmQuestion, destination } from '../src/components/chatbot/farmQuestions.js'
import { farmAnswer, dashboardHelp } from '../src/components/chatbot/farmAnswers.js'

const owner = { permissions: ['overview', 'sales', 'expenses', 'animals', 'production', 'enclosures', 'inventory',
  'crops', 'orders', 'tracker', 'workers', 'staff', 'utilities', 'branches', 'reports', 'complaints'] }
const supervisor = { permissions: ['enclosures', 'production', 'complaints'] }
const worker = { permissions: ['complaints'] }
const ask = (text, previous, account = owner) => farmQuestion(text, previous ? [{ answer: { question: previous } }] : [], account)

test('every suggested prompt gives an accessible answer in both dashboard languages', () => {
  for (const user of [owner, supervisor, worker, { permissions: ['tracker', 'crops', 'complaints'] }]) {
    for (const bn of [true, false]) {
      for (const { key, text } of dashboardHelp(user, bn)) {
        const q = ask(text, null, user)
        assert.ok(q, text)
        assert.ok(q.summary || q.alerts || (q.sections || q.routes)?.includes(key), text)
        assert.notEqual(q.kind, 'access', text)
      }
    }
  }
})

test('product sales, follow-ups, explicit periods and Bangla numerals retain the right context', () => {
  const sales = { sections: ['sales'], period: 'seven', product: 'milk' }
  for (const text of ['Milk sales last 7 days', 'গত ৭ দিনে দুধ বিক্রি', '7 days dudh bikri']) assert.deepEqual(ask(text), sales)
  assert.deepEqual(ask('Yesterday?', sales), { ...sales, period: 'yesterday' })
  assert.deepEqual(ask('Compare with last week', sales), { ...sales, compareTo: 'lastWeek' })
  assert.deepEqual(ask('What about eggs?', sales), { ...sales, product: 'egg' })
  assert.deepEqual(ask('আগের সময়ের সঙ্গে তুলনা', sales), { ...sales, compareTo: 'previous' })
  assert.deepEqual(ask('Egg production', sales), { sections: ['production'], period: 'today' })
  assert.deepEqual(ask('Compare sales today vs yesterday'), { sections: ['sales'], period: 'today', compareTo: 'yesterday' })
  assert.deepEqual(ask('How much milk did we sell?'), { ...sales, period: 'today' })
  assert.deepEqual(ask('এই মাস ও গত মাসের খরচ তুলনা করুন'), { sections: ['expenses'], period: 'month', compareTo: 'lastMonth' })
  assert.deepEqual(ask('গত ১৪ দিনের খরচ'), { sections: ['expenses'], period: { days: 14 } })
  assert.deepEqual(ask('Sales ২০২৪-০২-০১ to ২০২৪-০২-২৯').period, { from: '2024-02-01', to: '2024-02-29' })
  assert.equal(ask('Milk and egg sales').kind, 'oneProduct')
  assert.equal(ask('Inventory vs last week').kind, 'snapshot')
  for (const text of ['Sales 2024-02-30', 'Attendance last 367 days', 'Sales on May 25']) assert.equal(ask(text).kind, 'dates')
})

test('species count questions route to live farm data, including common typos and Bangla', () => {
  const expected = { sections: ['animals'], period: 'today', species: 'cow' }
  for (const text of [
    'How many cows do I have?', 'How mani cows do i have?', 'কতটি গরু আছে?', 'koyta goru ache?',
  ]) assert.deepEqual(ask(text), expected, text)
  assert.deepEqual(ask('and goats?', expected), { sections: ['animals'], period: 'today', species: 'goat' })
  assert.equal(ask('How many cows and goats do I have?').kind, 'oneSpecies')
  assert.equal(ask('How many sick cows do I have?').kind, 'speciesFilter')
  assert.equal(ask('How many cows do I have?', null, worker).kind, 'access')
})

test('help, forms and navigation respect the dashboard routes and keep public FAQ questions separate', () => {
  assert.equal(ask('How do I record a sale?'), null)
  assert.equal(ask('Who created Chashi?'), null)
  assert.equal(ask('Chashi, record a sale').form, 'sale')
  assert.equal(ask('খরচ যোগ করুন').form, 'expense')
  assert.equal(ask('Record production', null, supervisor).kind, 'navigate')
  assert.equal(ask('Open reports', null, worker).kind, 'access')
  assert.equal(ask('Sales today', null, worker).kind, 'access')
  assert.deepEqual(ask('Farm summary', null, worker).sections, ['complaints'])
  assert.deepEqual(ask('Inventory alerts').sections, ['inventory'])
  assert.equal(ask('Inventory alerts', null, worker).kind, 'access')
  assert.deepEqual(ask('What needs attention?', null, supervisor).sections, ['reviews', 'enclosures', 'complaints'])
  assert.equal(destination(supervisor, 'enclosures'), null)
  assert.equal(destination(owner, 'enclosures'), 'animals')
  assert.equal(destination(worker, 'sales'), null)
  assert.equal(destination(owner, 'overview'), null)
})

test('comparison rows show actual differences including zero baselines and localised figures', () => {
  const data = { from: '2024-03-01', to: '2024-03-01', today: '2024-03-01', allBranches: true,
    results: { sales: { count: 1, sales: 25, due: 0 } },
    comparison: { from: '2024-02-29', to: '2024-02-29', results: { sales: { count: 0, sales: 0, due: 5 } } },
  }
  const q = ask('Compare sales today')
  const { report } = farmAnswer(q, 'Compare sales today', false, data)
  assert.equal(report.comparison, '2024-02-29')
  assert.deepEqual(report.blocks[0].rows.map(row => row.change), ['+৳25', '+1', '−৳5'])
  const bn = farmAnswer(q, 'বিক্রি', false, data)
  assert.equal(bn.report.blocks[0].rows[0].value, '৳২৫')
  assert.equal(bn.report.date, '২০২৪-০৩-০১')
})

test('alerts hide zero values and unrelated totals, including the all-clear case', () => {
  const q = ask('What needs attention?', null, worker)
  const data = { today: '2024-03-01', results: { complaints: { count: 2, submitted: 0, resolved: 2 } } }
  assert.deepEqual(farmAnswer(q, 'Alerts', false, data).report.blocks, [])
  data.results.complaints.returned = 1
  assert.deepEqual(farmAnswer(q, 'Alerts', false, data).report.blocks[0].rows.map(row => row.key), ['returned'])
})

test('farm answers show generated wording and clearly identify the report-only fallback', () => {
  const q = ask('Sales today')
  const data = {
    from: '2024-03-01', to: '2024-03-01', today: '2024-03-01',
    results: { sales: { count: 1, sales: 20, received: 20, due: 0 } },
  }
  assert.equal(farmAnswer(q, 'Sales today', false, { ...data, answerText: 'You asked about today’s sales.' }).text,
    'You asked about today’s sales.')
  assert.match(farmAnswer(q, 'Sales today', false, data).text, /couldn’t generate a conversational summary/)
  assert.match(farmAnswer(q, 'Sales today', true, data).text, /কথোপকথনের সারাংশ তৈরি করা যায়নি/)
})

test('species count answers are exact and do not depend on Gemini narration', () => {
  const question = { sections: ['animals'], period: 'today', species: 'cow' }
  const data = {
    from: '2024-03-01', to: '2024-03-01', today: '2024-03-01', results: { animals: { species_cow: 5 } },
    answerText: 'An unrelated generated answer.',
  }
  assert.equal(farmAnswer(question, 'How many cows?', false, data).text, 'You have 5 cows.')
  assert.equal(farmAnswer(question, 'কতটি গরু?', true, data).text, 'আপনার ৫টি গরু আছে।')
  assert.deepEqual(farmAnswer(question, 'How many cows?', false, data).report.blocks[0].rows[0], {
    key: 'species_cow', label: 'Cows', value: '5',
  })
})
