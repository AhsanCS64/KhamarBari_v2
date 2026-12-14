import { memo, useEffect, useRef, useState } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/store/authStore'
import { canAccess } from '@/lib/access'
import { Bell, ChartNoAxesCombined, ClipboardList, Lightbulb, Milk, RotateCcw, Send, Sprout, X } from 'lucide-react'
import chashi from './chashi.webp'
import { ask, askFarm, links, offline } from './client'
import { dashboardHelp } from './farmAnswers'
import { dated, destination, farmQuestion } from './farmQuestions'
import FarmReport from './FarmReport'
import './chat.css'

const copy = {
  en: {
    title: 'Chashi', clear: 'Clear chat', close: 'Minimize chat', send: 'Send',
    welcome: 'Hi, I’m Chashi! What do you raise or grow? I can help you get started with KhamarBari.',
    notice: 'Questions may go to Google Gemini. Leave out private details, IDs and passwords.',
    suggestions: ['How do I register?', 'I run a poultry farm', 'How many farms are registered?', 'Who developed KhamarBari?'],
    loading: 'Looking that up…', retry: 'Try again', input: 'Ask Chashi…',
    offline: 'Offline help', faq: 'Saved answer', limit: 'Request limit reached. Try later.', clearDone: 'Chat cleared',
    assistant: 'Farm assistant', ideas: 'More questions', help: 'What can you do?',
    dashboard: 'I can check your farm records, compare dates or help you start a new entry.',
    staff: 'I can check your latest updates or help you find a page. Choose a question to get started.',
    otherPeriod: 'Last 7 days', compare: 'Compare with previous period', today: 'Today',
    failure: 'I couldn’t load your farm records. Check your access and connection.',
  },
  bn: {
    title: 'চাষি', clear: 'চ্যাট মুছুন', close: 'চ্যাট ছোট করুন', send: 'পাঠান',
    welcome: 'আমি চাষি! আপনার খামারে কী চাষ বা পালন করেন? খামারবাড়ি ব্যবহার শুরু করতে আমি সাহায্য করতে পারি।',
    notice: 'প্রশ্ন Google Gemini-তে যেতে পারে। ব্যক্তিগত তথ্য, এনআইডি বা পাসওয়ার্ড দেবেন না।',
    suggestions: ['কীভাবে নিবন্ধন করব?', 'আমার মুরগির খামার আছে', 'কতটি খামার নিবন্ধিত আছে?', 'কে তৈরি করেছেন?'],
    loading: 'খুঁজছি…', retry: 'আবার চেষ্টা করুন', input: 'চাষিকে জিজ্ঞেস করুন…',
    offline: 'অফলাইন সহায়তা', faq: 'সংরক্ষিত উত্তর', limit: 'অনুরোধের সীমা শেষ। পরে চেষ্টা করুন।', clearDone: 'চ্যাট মুছে ফেলা হয়েছে',
    assistant: 'খামার সহকারী', ideas: 'আরও প্রশ্ন', help: 'কী করতে পারো?',
    dashboard: 'খামারের তথ্য দেখুন, বিভিন্ন সময়ের হিসাব তুলনা করুন বা নতুন রেকর্ড যোগ করা শুরু করুন।',
    staff: 'সর্বশেষ তথ্য দেখুন বা প্রয়োজনীয় পাতা খুঁজে নিন। শুরু করতে একটি প্রশ্ন বেছে নিন।',
    otherPeriod: 'গত ৭ দিন', compare: 'আগের সময়ের সঙ্গে তুলনা', today: 'আজ',
    failure: 'তথ্য পাওয়া যায়নি। আপনার অনুমতি ও সংযোগ যাচাই করুন।',
  },
}

const icons = { overview: Bell, sales: ChartNoAxesCombined, production: Milk, summary: ClipboardList }

function Ideas({ user, bn, ui, send, expanded = false }) {
  const examples = dashboardHelp(user, bn)
  return <>
    <div className="kb-ideas">{examples.slice(0, 4).map(({ key, text }) => {
      const Icon = icons[key] || Sprout
      return <button key={text} type="button" onClick={() => send(text)}><Icon size={18} aria-hidden="true" />{text}</button>
    })}</div>
    {examples.length > 4 && <details className="kb-more" open={expanded}>
      <summary>{ui.ideas}</summary>
      <div className="kb-options">{examples.slice(4).map(({ text }) =>
        <button key={text} type="button" onClick={() => send(text)}>{text}</button>)}</div>
    </details>}
  </>
}

// A deliberately small Markdown subset. All fragments are React text nodes.
// Links are separate tokens resolved solely from our local destination table.
function Markdown({ text }) {
  return <p>{text.split(/(\*\*[^*\n]{1,160}\*\*)/g).map((part, i) =>
    i % 2 ? <strong key={i}>{part.slice(2, -2)}</strong> : part)}</p>
}

const Turn = memo(function Turn({ turn, ui, inDashboard, onClose }) {
  const { t } = useTranslation()
  const user = useAuthStore(state => state.user)
  const a = turn.answer
  const destinations = inDashboard && a
    ? [...new Set((a.routes || a.topics).map(key => destination(user, key)).filter(Boolean))]
    : []
  return <>
    <p className="kb-question" dir="auto">{turn.message}</p>
    {a && <div className={a.report ? 'kb-answer kb-results' : 'kb-answer'} lang={a.language === 'bn' ? 'bn' : a.language === 'latin' ? 'bn-Latn' : 'en'}>
      {['offline', 'faq'].includes(a.mode) && <small>{ui[a.mode]}</small>}
      {a.text && <Markdown text={a.text} />}
      {a.report && <FarmReport answer={a} user={inDashboard ? user : null} onClose={onClose} />}
      {destinations.length > 0 && <div className="kb-options">
        {a.form && <Link to="/dashboard" state={{ chashiRecord: a.form }} onClick={onClose}>{t('overview.actions.' + a.form)}</Link>}
        {destinations.map(service => (
          <Link key={service} to={`/dashboard/${service}`} onClick={onClose}>{t('sidebar.' + service)}</Link>
        ))}
      </div>}
      {a.links.length > 0 && <div className="kb-options">{a.links.map(key => {
        const [url, en, bn] = links[key]
        const label = a.language === 'bn' && bn ? bn : en
        return url.startsWith('https:')
          ? <a key={key} href={url} target="_blank" rel="noopener noreferrer">{label}</a>
          : <Link key={key} to={url}>{label}</Link>
      })}</div>}
    </div>}
  </>
})

export default function ChatPanel({ open, onClose, bn, branchId }) {
  const ui = copy[bn ? 'bn' : 'en']
  const dashboard = useMatch('/dashboard/*')
  const user = useAuthStore(state => state.user)
  const [turns, setTurns] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const active = useRef(null)
  const input = useRef(null)
  const log = useRef(null)
  const counter = useRef(0)
  useEffect(() => () => { active.current?.abort(); active.current = null }, [])
  useEffect(() => { if (open) input.current?.focus({ preventScroll: true }) }, [open])
  useEffect(() => {
    if (!open || !log.current) return
    const questions = log.current.getElementsByClassName('kb-question')
    const latest = questions[questions.length - 1]
    // Keep the beginning of a long reply visible. Short replies scroll to the end.
    log.current.scrollTop = latest ? latest.offsetTop - 12 : 0
  }, [open, turns, busy, status])

  function clear() {
    active.current?.abort()
    active.current = null
    setTurns([])
    setDraft('')
    setBusy(false)
    setStatus('clearDone')
    input.current?.focus()
  }

  async function send(raw, retry = false) {
    const message = raw.trim()
    if (active.current || !message || message.length > 500) return
    const history = retry ? turns.slice(0, -1) : turns.slice(-11)
    const question = user && farmQuestion(message, history, user)
    const turn = { message, id: ++counter.current }
    const request = new AbortController()
    active.current = request
    // Allow time for the limiter, Gemini request and optional aggregate.
    const timeout = setTimeout(() => request.abort(), 20000)
    setTurns([...history, turn])
    if (!retry) setDraft('')
    setStatus('')
    setBusy(true)
    input.current?.focus({ preventScroll: true })
    try {
      const answer = question
        ? await askFarm(question, branchId, message, bn, request.signal)
        : await ask(message, history, bn ? 'bn' : 'en', request.signal)
      if (active.current === request) setTurns([...history, { ...turn, answer }])
    } catch (error) {
      if (active.current !== request) return
      const answer = question ? null : offline(message, bn)
      setTurns([...history, { ...turn, answer }])
      setStatus(question ? 'farmRetry' : error.message === '429' ? 'limit' : 'retry')
    } finally {
      clearTimeout(timeout)
      if (active.current === request) {
        active.current = null
        setBusy(false)
      }
    }
  }

  if (!open) return null
  const latest = turns.at(-1)?.answer
  const query = latest?.question
  const followUps = query && query.sections.every(key => dated.has(key))
    ? [query.period === 'seven' ? ui.today : ui.otherPeriod, ...(!query.compareTo ? [ui.compare] : [])] : []
  return <section className={dashboard ? 'kb-chat kb-dashboard' : 'kb-chat'} role="dialog" aria-labelledby="kb-title"
    onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
    <header>
      <img src={chashi} alt="" width="52" height="52" />
      <h2 id="kb-title">{ui.title}{dashboard && <span>{ui.assistant}</span>}</h2>
      <button type="button" onClick={clear} aria-label={ui.clear} title={ui.clear}><RotateCcw size={18} /></button>
      <button type="button" onClick={onClose} aria-label={ui.close} title={ui.close}><X size={21} /></button>
    </header>
    <div className="kb-log" role="log" aria-live="polite" aria-relevant="additions text" ref={log} tabIndex={0}>
      <p className="kb-answer">{!dashboard ? ui.welcome : canAccess(user, 'overview') ? ui.dashboard : ui.staff}</p>
      {!dashboard && !turns.length && <div className="kb-options">{ui.suggestions.map(question =>
        <button type="button" key={question} onClick={() => send(question)}>{question}</button>)}</div>}
      {turns.map(turn => <Turn key={turn.id} turn={turn} ui={ui} inDashboard={Boolean(dashboard)} onClose={onClose} />)}
      {dashboard && (!turns.length || latest?.help) && <Ideas user={user} bn={bn} ui={ui} send={send} expanded={latest?.help} />}
      {dashboard && followUps.length > 0 && <div className="kb-options">{followUps.map(text =>
        <button key={text} type="button" onClick={() => send(text)}>{text}</button>)}</div>}
      {busy && <p role="status">{ui.loading}</p>}
      {status === 'farmRetry' && <p role="status">{ui.failure}</p>}
      {['retry', 'farmRetry'].includes(status) ? <button type="button" className="kb-retry" onClick={() => send(turns.at(-1).message, true)}>{ui.retry}</button>
        : status && <p role="status">{ui[status]}</p>}
    </div>
    <footer>
      <p id="kb-notice">{ui.notice}</p>
      <form onSubmit={e => { e.preventDefault(); send(draft) }}>
        {dashboard && <button type="button" className="kb-hint" aria-label={ui.ideas} title={ui.ideas}
          disabled={busy} onClick={() => send(ui.help)}><Lightbulb size={19} /></button>}
        <input type="text" ref={input} autoComplete="off" maxLength={500} value={draft} dir="auto"
          aria-describedby="kb-notice" aria-label={ui.input} placeholder={ui.input} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault() }} />
        <button type="submit" disabled={busy || !draft.trim()} aria-label={ui.send}><Send size={18} /></button>
      </form>
    </footer>
  </section>
}
