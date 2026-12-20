import { farmAnswer } from './farmAnswers.js'

export function roleAccessAnswer(language) {
  const text = {
    en: 'Your role doesn’t have access to that information. Ask your farm owner or administrator if you need access.',
    bn: 'আপনার বর্তমান ভূমিকায় এই তথ্য দেখার অনুমতি নেই। প্রয়োজন হলে খামারের মালিক বা প্রশাসকের সঙ্গে কথা বলুন।',
    latin: 'Apnar role-e ei tothyo dekhar onumoti nei. Dorkar hole farm owner ba admin-er shathe kotha bolun.',
  }[language]
  return { mode: 'farm', text, language, topics: [], links: [], help: true }
}

// Only the last farm question and its structured filters carry over. Never send
// rendered answers, record labels, raw results or the whole chat back to Gemini.
export function agentRequest(message, history, branchId, bn) {
  const prior = history.findLast(turn => turn.answer?.mode !== 'social')
  const context = prior?.answer?.context
  return {
    message, branchId: branchId || 'all', language: prior?.answer?.language || (bn ? 'bn' : 'en'),
    previous: context, previousQuestion: context ? prior.message : undefined,
    ...(prior?.answer?.clarification && { previousClarification: prior.answer.clarification }),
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
    form: result.form, anchor: result.anchor, partial: result.mode === 'partial', canRetry: result.mode === 'partial',
    reason: result.mode === 'partial' ? result.reason : undefined,
    help: result.kind === 'unavailable' && !reports.length && !result.routes?.length,
    choices: result.choices, clarification: result.clarification?.slice(0, 500),
  }
}
