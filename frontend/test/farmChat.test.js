import test from 'node:test'
import assert from 'node:assert/strict'
import { farmQuestion, destination, enclosureLookupName, isApplicationQuestion, verifiedFallbackQuestion } from '../src/components/chatbot/farmQuestions.js'
import { farmAnswer, dashboardHelp } from '../src/components/chatbot/farmAnswers.js'
import { smallTalk } from '../src/components/chatbot/conversation.js'

const owner = { permissions: ['overview', 'sales', 'expenses', 'animals', 'production', 'enclosures', 'inventory',
  'crops', 'orders', 'tracker', 'workers', 'staff', 'utilities', 'branches', 'reports', 'complaints'] }
const supervisor = { permissions: ['enclosures', 'production', 'complaints'] }
const worker = { permissions: ['complaints'] }
const ask = (text, previous, account = owner) => farmQuestion(text, previous ? [{ answer: { question: previous } }] : [], account)

test('which questions select a ranking tool and short corrections retain its scope', () => {
  const enclosure = ask('Which enclosure brought most sells?')
  assert.deepEqual(enclosure, { sections: ['sales'], period: 'thirty', ranking: { by: 'enclosure', metric: 'revenue', direction: 'highest' } })
  const produced = ask('Which product is produced most?', enclosure)
  assert.deepEqual(produced, { sections: ['production'], period: 'thirty', ranking: { by: 'product', metric: 'quantity', direction: 'highest' } })
  const week = ask('Last 7 days', produced)
  assert.deepEqual(week, { ...produced, period: 'seven' })
  assert.deepEqual(ask('was talking about a single product.', week), week)
  assert.deepEqual(ask('Just one product', ask('Production last 7 days')), week)
  const sales = ask('Which product did I sold most?')
  assert.deepEqual(sales, { ...produced, sections: ['sales'] })
  assert.deepEqual(ask('Last 7 days', sales), { ...sales, period: 'seven' })
  assert.deepEqual(ask('কোন পণ্য সবচেয়ে বেশি বিক্রি হয়েছে?'), sales)
  assert.equal(ask('By revenue', sales).ranking.metric, 'revenue')
  assert.equal(ask('In kg', sales).ranking.unit, 'kg')
  assert.equal(ask('By entries', produced).ranking.metric, 'entries')
  assert.equal(ask('Compare', produced).compareTo, 'previous')
  assert.equal(ask('Which day had the most sales?').ranking.by, 'day')
  assert.equal(ask('Which pond produced the most fish?').ranking.item, 'fish')
  assert.equal(ask('Which product is the most profitable?').kind, 'rankProfit')
  assert.equal(ask('Which enclosure brought most sells?', null, supervisor).kind, 'access')
  assert.equal(ask('Which branch produced most?', null, supervisor).kind, 'access')
  assert.equal(ask('How many enclosures?', sales).ranking, undefined)
  assert.deepEqual(ask('Sales today', produced), { sections: ['sales'], period: 'today' })
  const pending = farmAnswer(ask('Top products last week?'), '', false)
  assert.equal(farmQuestion('Quantity sold', [{ answer: pending }], owner).period, 'lastWeek')
})

test('one winner leads the answer with units, the runner-up stays in the breakdown, and follow-ups can refer to it', () => {
  const q = ask('Which product is produced most in the last 7 days?')
  const data = {
    today: '2026-12-20', from: '2026-12-14', to: '2026-12-20', allBranches: true,
    ranking: { groups: 2, rows: [{ item: 'fish', unit: 'kg', value: 40 }, { item: 'harvest', unit: 'kg', value: 20 }] },
  }
  const answer = farmAnswer(q, '', false, data)
  assert.match(answer.text, /Seafood.*40 kg/)
  assert.doesNotMatch(answer.text, /Harvest|20 kg/)
  assert.equal(answer.report.blocks[0].rows[1].label, 'Field harvest')
  const follow = farmQuestion('How much did it make?', [{ answer }], owner)
  assert.deepEqual(follow, { sections: ['sales'], period: 'seven', product: 'fish' })
  assert.match(farmAnswer(q, '', true, data).text, /৪০ কেজি/)
  data.ranking.rows[1].value = 40
  const tied = farmAnswer(q, '', false, data)
  assert.match(tied.text, /tied/)
  assert.equal(tied.winner, undefined)
  data.ranking.mixedUnits = true
  data.ranking.rows[1].unit = 'pcs'
  const mixed = farmAnswer(q, '', false, data)
  assert.match(mixed.text, /no single winner/)
  assert.equal(mixed.winner, undefined)
})

test('fallback keeps the requested timeframe and never substitutes counts for a directory query', () => {
  const sales = verifiedFallbackQuestion("What's my lifetime sells?", [], owner)
  assert.deepEqual(sales, { sections: ['sales'], period: 'allTime' })
  assert.equal(verifiedFallbackQuestion('Who are my workers?', [], owner), null)
  assert.equal(verifiedFallbackQuestion('Sales last quarter', [], owner), null)
  assert.equal(verifiedFallbackQuestion('Why did sales go down?', [], owner), null)
  assert.equal(verifiedFallbackQuestion('Sales today for all branches', [], owner, 'selected-branch'), null)
  const lifetime = farmAnswer(sales, '', false, { from: null, to: '2026-12-20', today: '2026-12-20',
    allBranches: true, results: { sales: { sales: 4321, received: 4321, due: 0, count: 2 } } })
  assert.match(lifetime.text, /all recorded sales.*4,321/)
  assert.match(lifetime.report.date, /All time/)
})

test('missing sources never invent a winner and partial coverage is explicit', () => {
  const q = ask('Which enclosure brought most sells?')
  const data = { today: '2026-12-20', from: '2026-11-21', to: '2026-12-20', allBranches: true,
    ranking: { rows: [], skipped: 2, skippedValue: 5180 } }
  const empty = farmAnswer(q, '', false, data)
  assert.match(empty.text, /৳5,180.*no reliable winner/)
  data.ranking.rows.push({ name: 'Layer shed', value: 600 })
  const partial = farmAnswer(q, '', false, data)
  assert.match(partial.text, /Layer shed.*৳600/)
  assert.match(partial.text, /৳5,180/)
})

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
  assert.deepEqual(ask('Egg production', sales), { sections: ['production'], period: 'today', focus: 'eggs' })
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

test('production counts and specific output questions stay focused', () => {
  const count = ask('How mani productions?')
  assert.deepEqual(count, { sections: ['production'], period: 'today', focus: 'count' })
  const meat = ask('How much meat is available?')
  assert.deepEqual(meat, { sections: ['production'], period: 'today', focus: 'meat' })
  assert.deepEqual(ask('meat field from production'), meat)
  const data = { ...production, results: { production: { ...production.results.production, count: 4, meat: 12 } } }
  const countAnswer = farmAnswer(count, 'How mani productions?', false, data)
  assert.match(countAnswer.text, /4.*production entries/)
  assert.deepEqual(countAnswer.report.blocks[0].rows.map(row => row.key), ['count'])
  const meatAnswer = farmAnswer(meat, 'How much meat is available?', false, data)
  assert.match(meatAnswer.text, /12 kg of meat/)
  assert.deepEqual(meatAnswer.report.blocks[0].rows.map(row => row.key), ['meat'])
})

test('help, forms and navigation respect the dashboard routes and keep public FAQ questions separate', () => {
  const pageQuestion = 'Does this app has a dedicated page for seeing branches?'
  assert.equal(isApplicationQuestion(pageQuestion), true)
  assert.equal(isApplicationQuestion('Can I change my profile picture?'), true)
  assert.equal(isApplicationQuestion('Can I update farm name?'), true)
  assert.equal(isApplicationQuestion('Can I upload image?'), true)
  assert.equal(isApplicationQuestion('How does the app handle farm logos?'), true)
  assert.equal(isApplicationQuestion('Can I add a custom dashboard filter?'), true)
  assert.equal(isApplicationQuestion('এই অ্যাপে শাখা দেখার জন্য আলাদা পেজ আছে কি?'), true)
  assert.equal(ask(pageQuestion), null)
  assert.equal(destination(owner, 'branch'), 'branches')
  assert.equal(destination(worker, 'branch'), null)
  assert.equal(destination(worker, 'profile'), 'profile')
  assert.equal(isApplicationQuestion('How many branches do I have?'), false)
  assert.ok(ask('How many branches do I have?')?.sections.includes('branches'))
  assert.equal(enclosureLookupName('Tell me about shikdar bari shed enclosure.'), 'shikdar bari shed')
  assert.equal(enclosureLookupName('Tell me about production.'), null)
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
  assert.equal(destination(supervisor, 'enclosures'), 'production')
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

test('farm answers use the figures even if narration is unavailable or unrelated', () => {
  const q = ask('Sales today')
  const data = {
    from: '2024-03-01', to: '2024-03-01', today: '2024-03-01',
    results: { sales: { count: 1, sales: 20, received: 20, due: 0 } },
  }
  assert.equal(farmAnswer(q, 'Sales today', false, { ...data, answerText: 'You asked about today’s sales.' }).text,
    'Today, sales totaled **৳20**.')
  assert.match(farmAnswer(q, 'Sales today', false, data).text, /৳20/)
  assert.match(farmAnswer(q, 'Sales today', true, data).text, /৳২০/)
})

const production = {
  today: '2026-12-20', from: '2026-11-01', to: '2026-11-30', allBranches: true,
  results: { production: { count: 1, milk: 0, eggs: 0, fish: 6.5, births: 0, deaths: 0, harvest: 0, meat: 0 } },
}

test('Chashi greets people directly, then changes subjects without dragging along the cow filter', () => {
  const greeting = smallTalk('Hi', false, true, false)
  assert.match(greeting.text, /I’m \*\*Chashi\*\*/)
  assert.deepEqual(greeting.links, [])
  assert.equal(smallTalk('Hi, how many cows?', false, true, false), null)
  assert.equal(smallTalk('ধন্যবাদ!', false, true, true).language, 'bn')
  assert.equal(smallTalk('Assalamu alaikum', false, true, false).language, 'latin')
  assert.equal(smallTalk('atke gechi', false, true, true).language, 'latin')
  assert.equal(smallTalk('I’m stuck entering milk production', false, true, false), null)
  const cow = ask('How mani cows in mi farm?')
  assert.equal(cow.species, 'cow')
  const q = ask('Production last month?', cow)
  assert.deepEqual(q, { sections: ['production'], period: 'lastMonth' })
  assert.deepEqual(ask('prodution lst mnth?'), q)
  const a = farmAnswer(q, 'Production last month?', false, production)
  assert.equal(a.text, 'Last month, you recorded **6.5 kg of seafood**.')
  assert.equal(a.report.blocks[0].rows[0].key, 'fish')
  assert.equal(a.report.blocks[0].rows.length, 8)
  assert.match(farmAnswer(q, 'গত মাসে উৎপাদন?', false, production).text, /৬.৫ কেজি মাছ/)
  const next = farmQuestion('What about milk?', [{ answer: a }, { answer: smallTalk('Thanks', false, true, true) }], owner)
  assert.equal(next.period, 'lastMonth')
  assert.equal(next.focus, 'milk')
  assert.match(farmAnswer(next, 'What about milk?', false, production).text, /no milk/)
  assert.deepEqual(ask('How much of that did we sell?', next), { sections: ['sales'], product: 'milk', period: 'lastMonth' })
  assert.equal(ask('How many cows did we sell?').kind, 'speciesFilter')
})

test('ambiguous sales follow-ups ask for the product and resume with the original period', () => {
  const q = ask('How much of that did we sell?', ask('Production last month'))
  assert.equal(q.kind, 'whichProduct')
  const answer = farmAnswer(q, 'How much of that did we sell?', false)
  assert.deepEqual(farmQuestion('Fish', [{ answer }], owner), { sections: ['sales'], period: 'lastMonth', product: 'fish' })
})

test('daily averages use inclusive calendar days and comparisons handle missing data and zero bases', () => {
  const q = ask('Production last month')
  const avg = ask('Daily average', q)
  assert.match(farmAnswer(avg, '', false, production).text, /0.22 kg of seafood.*30 days/)
  const comp = ask('Compare', q)
  const compare = (fish, count) => farmAnswer(comp, '', false, {
    ...production, comparison: { from: '2026-10-02', to: '2026-10-31', results: { production: { fish, count } } },
  }).text
  assert.match(compare(5, 1), /rose from 5 to \*\*6.5 kg\*\* \(30%\)/)
  assert.doesNotMatch(compare(0, 1), /%|Infinity|NaN/)
  assert.match(compare(0, 0), /no entries/)
  assert.match(farmAnswer(q, '', false, { ...production, results: { production: { count: 0 } } }).text, /no production entries/)
  assert.deepEqual(ask('Was that more than last week?', q), { ...q, compareTo: 'lastWeek' })
  assert.deepEqual(ask('What changed?', comp), comp)
  assert.match(farmAnswer(ask('Why?', q), '', false, production).text, /can’t explain why/)
})

test('recognizes calendar months and keeps their dates across product and profit questions', () => {
  const q = ask('Milk production February 2024?')
  assert.deepEqual(q.period, { from: '2024-02-01', to: '2024-02-29' })
  assert.equal(ask('What about eggs?', q).focus, 'eggs')
  assert.deepEqual(ask('What about profit?', q), { sections: ['expenses'], period: q.period, focus: 'net' })
  assert.equal(ask('Production November 2999').kind, 'dates')
  assert.equal(ask('Sales May 25').kind, 'dates')
})

test('financial explanations reconcile volume, average sale and net income without guessing at causes', () => {
  const data = { ...production,
    results: { sales: { count: 3, sales: 120 }, expenses: { expenses: 150, net: -30 } },
    comparison: { from: '2026-10-02', to: '2026-10-31', results: {
      sales: { count: 4, sales: 200 }, expenses: { expenses: 100, net: 100 },
    } },
  }
  const sales = farmAnswer(ask('Why did sales drop last month?'), '', false, data)
  assert.match(sales.text, /fell from ৳200 to \*\*৳120\*\* \(40%\)/)
  assert.match(sales.text, /Sales entries 4 → 3. Average sale ৳50 → ৳40/)
  const net = farmAnswer(ask('Compare profit last month'), '', false, data)
  assert.match(net.text, /−৳30/)
  assert.match(net.text, /Sales ৳200 → ৳120. Expenses ৳100 → ৳150/)
  assert.doesNotMatch(net.text, /%|NaN/)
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
