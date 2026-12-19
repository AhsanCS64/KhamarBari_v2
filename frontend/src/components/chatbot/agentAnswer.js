import { farmAnswer } from './farmAnswers.js'

// Only the last farm question and its structured filters carry over. Never send
// rendered answers, record labels, raw results or the whole chat back to Gemini.
export function agentRequest(message, history, branchId, bn) {
  const prior = history.findLast(turn => turn.answer?.mode !== 'social')
  const context = prior?.answer?.context
  return {
    message, branchId: branchId || 'all', language: bn ? 'bn' : prior?.answer?.language || 'en',
    previous: context, previousQuestion: context ? prior.message : undefined,
  }
}

export function agentAnswer(result, message, bn, linkIds) {
  const { language = bn ? 'bn' : 'en', context, evidence = [] } = result
  const reports = evidence.map(({ question, data }) => farmAnswer(question, message, language === 'bn', data))
  const text = result.text || reports.map(report => report.text).join('\n\n')
  if (!text) throw new Error('Missing answer')
  return {
    ...(reports.length === 1 ? reports[0] : { reports }),
    mode: 'farm', language, context, text, topics: [], routes: result.routes || [],
    links: (result.links || []).filter(link => linkIds.includes(link)),
    form: result.form, partial: result.mode === 'partial',
  }
}
