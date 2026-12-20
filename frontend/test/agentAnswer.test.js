import test from 'node:test'
import assert from 'node:assert/strict'
import { agentAnswer, agentRequest } from '../src/components/chatbot/agentAnswer.js'

const context = [{ name: 'rank_sales', args: { period: 'seven', by: 'enclosure', metric: 'revenue' } }]
const range = { today: '2026-12-20', from: '2026-12-14', to: '2026-12-20', allBranches: true }
const rank = {
  question: { sections: ['sales'], period: 'seven', ranking: { by: 'enclosure', metric: 'revenue' } },
  data: { ...range, ranking: { groups: 1, rows: [{ name: 'South Shed', value: 3500, entries: 3 }] } },
}
const sales = {
  question: { sections: ['sales'], period: 'seven' },
  data: { ...range, results: { sales: { count: 4, sales: 5000, received: 4000, due: 1000 } } },
}

test('combined answers preserve the model response and separate verified reports, keeping labels out of follow-ups', () => {
  const text = 'South Shed contributed 70%.'
  const answer = agentAnswer({ text, context, language: 'en', evidence: [rank, sales], links: ['signup', 'bad'] }, 'Which enclosure?', false, ['signup'])
  assert.equal(answer.text, text)
  assert.deepEqual(answer.links, ['signup'])
  assert.equal(answer.reports[0].report.blocks[0].rows[0].label, 'South Shed')
  assert.equal(answer.reports[1].report.blocks[0].rows[0].value, '৳5,000')
  const history = [{ message: 'Older', answer }, { message: 'Which enclosure?', answer }, { message: 'Thanks', answer: { mode: 'social' } }]
  assert.deepEqual(agentRequest('Last month', history, 'all', false), {
    message: 'Last month', branchId: 'all', language: 'en', previousQuestion: 'Which enclosure?', previous: context,
  })
})

test('a single report keeps follow-up controls and can render when Gemini times out', () => {
  const partial = agentAnswer({ mode: 'partial', language: 'en', evidence: [rank], context }, 'Top enclosure?', false, [])
  assert.equal(partial.partial, true)
  assert.match(partial.text, /South Shed/)
  assert.deepEqual(partial.question, rank.question)
  assert.ok(partial.report.rankLabel)
})

test('a clarification preserves what Chashi asked when a farmer taps a short reply', () => {
  const message = 'Which item did best?'
  const clarification = 'By quantity or sales value?'
  const answer = agentAnswer({ context: [], clarification, text: clarification, choices: ['By quantity', 'By sales value'] }, message, false, [])
  const next = agentRequest(answer.choices[1], [{ message, answer }], 'all', false)
  assert.equal(next.message, 'By sales value')
  assert.equal(next.previousQuestion, message)
  assert.equal(next.previousClarification, clarification)
})

test('trend answers include localized source rows and retain zeroes', () => {
  const trend = {
    question: { sections: ['sales', 'production'], interval: 'day', metrics: ['sales', 'eggs'] },
    data: { ...range, rows: [{ from: range.from, to: range.from, sales: 100, eggs: 0 }] },
  }
  const answer = agentAnswer({ language: 'bn', evidence: [trend], text: 'বিক্রি হয়েছে।' }, 'বিক্রি', true, [])
  const [money, eggs] = answer.report.blocks
  assert.equal(money.rows[0].value, '৳১০০')
  assert.equal(eggs.rows[0].value, '০')
})
