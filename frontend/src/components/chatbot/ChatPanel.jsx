import { memo, useEffect, useRef, useState } from 'react'
import { Link, useMatch, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/store/authStore'
import { canAccess, canReadDailyBrief } from '@/lib/access'
import {
  ArrowUp, ArrowUpRight, Bell, ChartNoAxesCombined, ChevronDown, ClipboardList, Info,
  Lightbulb, Maximize2, MessageCircle, Milk, Minimize2, Minus, RotateCcw, Sprout, Square, UserPlus, Users,
} from 'lucide-react'
import chashi from './chashi.webp'
import { ask, askDashboard, links, offline } from './client'
import { smallTalk } from './conversation'
import { dashboardHelp } from './farmAnswers'
import { dated, destination } from './farmQuestions'
import FarmReport from './FarmReport'
import DailyBrief from '@/components/dashboard/DailyBrief'

const copy = {
  en: {
    title: 'Chashi', clear: 'Clear chat', close: 'Minimize chat', send: 'Send',
    welcomeTitle: 'Hi, I’m Chashi!',
    farmTitle: 'What shall we check today?',
    welcome: 'Tell me what you raise or grow. I’ll help you find your way around KhamarBari.',
    notice: 'General questions may go to Gemini. Leave out private details.',
    farmNotice: 'Gemini may see your current and last question, filters and permitted farm summaries. Leave out private details.',
    sources: 'Check the figures', partial: 'Verified report · Full analysis unavailable',
    providerBusy: 'Gemini is limiting requests right now. Try again shortly.',
    appLimit: 'Chashi’s request limit was reached.',
    stop: 'Stop', stopped: 'Request stopped',
    allBranches: 'All branches', selectedBranch: 'Selected branch', assignedBranch: 'Your branch',
    signInAgain: 'Sign in again', sessionEnded: 'Your session ended. Sign in again to continue.',
    accessChanged: 'I can’t open that branch with your current access. Check the branch selector or ask your farm administrator.',
    support: 'Contact support',
    suggestions: ['How do I register?', 'I run a poultry farm', 'How many farms are registered?', 'Who developed KhamarBari?'],
    loading: 'Looking that up…', retry: 'Try again', input: 'Ask Chashi…',
    offline: 'Offline help', limit: 'Request limit reached. Try later.', clearDone: 'Chat cleared',
    assistant: 'Farm assistant', ideas: 'Suggested questions', more: 'More questions',
    expand: 'Expand chat', shrink: 'Restore chat size', views: 'Chashi views', chat: 'Chat',
    dashboard: 'Let’s see what’s going well on the farm and what needs a closer look.',
    staff: 'I can check your latest updates or help you find a page. Choose a question to get started.',
    otherPeriod: 'Last 7 days', compare: 'Compare', today: 'Today', average: 'Daily average',
    thirty: 'Last 30 days', revenue: 'By revenue', quantity: 'By quantity', kg: 'In kg', entries: 'By entries',
    failure: 'I couldn’t load the answer. You can try the same question again.',
  },
  bn: {
    title: 'চাষি', clear: 'চ্যাট মুছুন', close: 'চ্যাট ছোট করুন', send: 'পাঠান',
    welcomeTitle: 'হ্যালো, আমি চাষি!',
    farmTitle: 'আজ খামারের কী দেখে নেব?',
    welcome: 'আপনার খামারে কী চাষ করেন বা কী পালন করেন বলুন। খামারবাড়িতে শুরু করতে সাহায্য করব।',
    notice: 'সাধারণ প্রশ্ন Gemini-তে যেতে পারে। ব্যক্তিগত তথ্য দেবেন না।',
    farmNotice: 'বর্তমান ও আগের প্রশ্ন, ফিল্টার এবং অনুমোদিত খামারের সারাংশ Gemini-তে যেতে পারে। ব্যক্তিগত তথ্য দেবেন না।',
    sources: 'হিসাব যাচাই করুন', partial: 'যাচাই করা রিপোর্ট · পুরো বিশ্লেষণ পাওয়া যায়নি',
    providerBusy: 'Gemini এখন অনুরোধ সীমিত করছে। একটু পরে আবার চেষ্টা করুন।',
    appLimit: 'চাষির অনুরোধের সীমা শেষ হয়েছে।',
    stop: 'থামান', stopped: 'অনুরোধ থামানো হয়েছে',
    allBranches: 'সব শাখা', selectedBranch: 'নির্বাচিত শাখা', assignedBranch: 'আপনার শাখা',
    signInAgain: 'আবার লগইন করুন', sessionEnded: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। চালিয়ে যেতে আবার লগইন করুন।',
    accessChanged: 'বর্তমান অনুমতিতে এই শাখাটি দেখতে পাচ্ছি না। শাখা নির্বাচন যাচাই করুন অথবা খামারের প্রশাসকের সঙ্গে কথা বলুন।',
    support: 'সহায়তার জন্য যোগাযোগ করুন',
    suggestions: ['কীভাবে নিবন্ধন করব?', 'আমার মুরগির খামার আছে', 'কতটি খামার নিবন্ধিত আছে?', 'কে তৈরি করেছেন?'],
    loading: 'খুঁজছি…', retry: 'আবার চেষ্টা করুন', input: 'চাষিকে জিজ্ঞেস করুন…',
    offline: 'অফলাইন সহায়তা', limit: 'অনুরোধের সীমা শেষ। পরে চেষ্টা করুন।', clearDone: 'চ্যাট মুছে ফেলা হয়েছে',
    assistant: 'খামার সহকারী', ideas: 'প্রশ্নের পরামর্শ', more: 'আরও প্রশ্ন',
    expand: 'চ্যাট বড় করুন', shrink: 'আগের আকারে ফিরুন', views: 'চাষির বিভাগ', chat: 'চ্যাট',
    dashboard: 'চলুন দেখি, খামারে কী ভালো চলছে আর কোথায় একটু নজর দেওয়া দরকার।',
    staff: 'সর্বশেষ তথ্য দেখুন বা প্রয়োজনীয় পাতা খুঁজে নিন। শুরু করতে একটি প্রশ্ন বেছে নিন।',
    otherPeriod: 'গত ৭ দিন', compare: 'তুলনা করুন', today: 'আজ', average: 'দৈনিক গড়',
    thirty: 'গত ৩০ দিন', revenue: 'আয় অনুযায়ী', quantity: 'পরিমাণ অনুযায়ী', kg: 'কেজি অনুযায়ী', entries: 'রেকর্ড অনুযায়ী',
    failure: 'উত্তরটি পাওয়া যায়নি। একই প্রশ্ন আবার চেষ্টা করতে পারেন।',
  },
}

const icons = { overview: Bell, sales: ChartNoAxesCombined, production: Milk, summary: ClipboardList }
const publicIcons = [UserPlus, Sprout, ChartNoAxesCombined, Users]

function Ideas({ user, bn, ui, send, dashboard, disabled, expanded }) {
  const examples = dashboard ? dashboardHelp(user, bn, { combined: !expanded }) : ui.suggestions.map(text => ({ text }))
  return <div className="kb-prompts">
    <div className="kb-ideas">{examples.slice(0, 4).map(({ key, text }, i) => {
      const Icon = dashboard ? icons[key] || Sprout : publicIcons[i]
      return <button key={text} type="button" disabled={disabled} onClick={() => send(text)}>
        <Icon size={17} aria-hidden="true" /><span>{text}</span><ArrowUpRight size={14} aria-hidden="true" />
      </button>
    })}</div>
    {examples.length > 4 && <details className="kb-more" open={expanded}>
      <summary>{ui.more}<ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="kb-options">{examples.slice(4).map(({ text }) =>
        <button key={text} type="button" disabled={disabled} onClick={() => send(text)}>{text}</button>)}</div>
    </details>}
  </div>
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
  return <div className="kb-turn">
    <p className="kb-question" dir="auto">{turn.message}</p>
    {a && <div className={a.report || a.reports?.length ? 'kb-answer kb-results' : 'kb-answer'} lang={a.language === 'bn' ? 'bn' : a.language === 'latin' ? 'bn-Latn' : 'en'}>
      {a.mode === 'offline' && <small>{ui.offline}</small>}
      {a.partial && <small>{ui.partial}</small>}
      {a.reason === 'busy' && <small>{ui.providerBusy}</small>}
      {a.reason === 'app_limit' && <small>{ui.appLimit}</small>}
      {a.text && <Markdown text={a.text} />}
      {a.report && <FarmReport answer={a} user={inDashboard ? user : null} onClose={onClose} />}
      {!!a.reports?.length && <details className="kb-sources">
        <summary>{ui.sources} ({a.reports.length})<ChevronDown size={16} aria-hidden="true" /></summary>
        {a.reports.map((report, i) => <FarmReport key={i} answer={report} grouped user={inDashboard ? user : null} onClose={onClose} />)}
      </details>}
      {destinations.length > 0 && <div className="kb-options">
        {a.form && <Link to="/dashboard" state={{ chashiRecord: a.form }} onClick={onClose}>{t('overview.actions.' + a.form)}</Link>}
        {destinations.map(service => {
          const password = service === 'profile' && a.anchor === 'password'
          const label = service === 'profile' ? t(password ? 'profile.changePassword' : 'profile.title') : t('sidebar.' + service)
          return <Link key={service} to={`/dashboard/${service}${password ? '#password' : ''}`}
            onClick={() => onClose(!password)}>{label}</Link>
        })}
      </div>}
      {a.links.length > 0 && <div className="kb-options">{a.links.map(key => {
        const [url, en, bn] = links[key]
        const label = a.language === 'bn' && bn ? bn : en
        return url.startsWith('https:')
          ? <a key={key} href={url} target="_blank" rel="noopener noreferrer">{label}</a>
          : <Link key={key} to={url} onClick={onClose}>{label}</Link>
      })}</div>}
    </div>}
  </div>
})

const dailyBriefRequest = /^(?:(?:show(?: me)?|open|view)\s+)?(?:(?:my|the)\s+)?(?:daily brief|today['’]s brief)$|^(?:দৈনিক|আজকের) সারাংশ(?: দেখাও| দেখান)?$/iu

export default function ChatPanel({ open, onClose, bn, branchId, view, setView }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const ui = copy[bn ? 'bn' : 'en']
  const dashboard = useMatch('/dashboard/*')
  const user = useAuthStore(state => state.user)
  const logout = useAuthStore(state => state.logout)
  const farmId = useAuthStore(state => state.farm?.id)
  const canOpenBrief = Boolean(dashboard && farmId && canReadDailyBrief(user))
  const showBrief = canOpenBrief && view === 'brief'
  const [turns, setTurns] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [suggestions, showSuggestions] = useState(false)
  const active = useRef(null)
  const panel = useRef(null)
  const input = useRef(null)
  const log = useRef(null)
  const prompts = useRef(null)
  const minimize = useRef(null)
  const briefTab = useRef(null)
  const counter = useRef(0)
  useEffect(() => () => { active.current?.abort(); active.current = null }, [])
  useEffect(() => {
    if (!open) return
    const target = panel.current?.querySelector('[data-brief-tab][aria-pressed="true"]') ||
      (window.matchMedia('(pointer: coarse)').matches ? minimize : input).current
    target?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    const viewport = window.visualViewport
    const node = panel.current
    if (!open || !viewport || !node) return
    function fitViewport() {
      const inset = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      node.style.setProperty('--kb-keyboard-inset', inset + 'px')
    }
    fitViewport()
    viewport.addEventListener('resize', fitViewport)
    viewport.addEventListener('scroll', fitViewport)
    return () => {
      viewport.removeEventListener('resize', fitViewport)
      viewport.removeEventListener('scroll', fitViewport)
    }
  }, [open])
  useEffect(() => {
    if (!open || showBrief || !log.current) return
    const questions = log.current.getElementsByClassName('kb-turn')
    const latest = questions[questions.length - 1]
    // Keep the beginning of a long reply visible. Short replies scroll to the end.
    log.current.scrollTop = latest ? latest.offsetTop - 12 : 0
  }, [open, turns, busy, status, expanded, showBrief])
  useEffect(() => {
    if (open && suggestions && !showBrief) {
      const first = prompts.current?.querySelector('button')
      first?.focus()
    }
  }, [open, suggestions, showBrief])

  function clear() {
    active.current?.abort()
    active.current = null
    setTurns([])
    setDraft('')
    setBusy(false)
    setStatus('clearDone')
    showSuggestions(false)
    if (window.matchMedia('(pointer: coarse)').matches) log.current?.focus({ preventScroll: true })
    else input.current?.focus({ preventScroll: true })
  }

  function stop() {
    active.current?.abort()
    active.current = null
    setTurns(turns => turns.slice(0, -1))
    setDraft(draft => draft || turns.at(-1)?.message || '')
    setBusy(false)
    setStatus('stopped')
    input.current?.focus({ preventScroll: true })
  }

  async function signInAgain() {
    await logout()
    onClose()
    navigate('/login')
  }

  async function send(raw, retry = false) {
    const message = raw.trim()
    if (active.current || !message || message.length > 500) return
    if (canOpenBrief && dailyBriefRequest.test(message.normalize('NFC').replace(/[?!।.]+$/u, '').trim())) {
      setDraft('')
      showSuggestions(false)
      setView('brief')
      briefTab.current?.focus({ preventScroll: true })
      return
    }
    const history = retry ? turns.slice(0, -1) : turns.slice(-11)
    const social = smallTalk(message, bn, Boolean(user), history.length > 0)
    const turn = { message, id: ++counter.current }
    if (social) {
      setTurns([...history, { ...turn, answer: social }])
      setDraft('')
      setStatus('')
      showSuggestions(false)
      return
    }
    const request = new AbortController()
    active.current = request
    const timeout = setTimeout(() => request.abort(), user ? 42000 : 20000)
    setTurns([...history, turn])
    if (!retry) setDraft('')
    setStatus('')
    setBusy(true)
    showSuggestions(false)
    if (window.matchMedia('(pointer: coarse)').matches && document.activeElement !== input.current) {
      log.current?.focus({ preventScroll: true })
    } else input.current?.focus({ preventScroll: true })
    try {
      const answer = user
        ? await askDashboard(message, history, user, branchId, bn, request.signal)
        : await ask(message, history, bn ? 'bn' : 'en', request.signal)
      if (active.current === request) setTurns([...history, { ...turn, answer }])
    } catch (error) {
      if (active.current !== request) return
      const issue = error.status === 401 ? 'session' : error.status === 403 ? 'access' : 'farmRetry'
      const answer = user ? { mode: 'error',
        text: issue === 'session' ? ui.sessionEnded : issue === 'access' ? ui.accessChanged : ui.failure,
        language: bn ? 'bn' : 'en', links: [], topics: [] } : offline(message, bn)
      setTurns([...history, { ...turn, answer }])
      setStatus(user ? issue : error.message === '429' ? 'limit' : 'retry')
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
  const followUps = [...(latest?.choices || [])]
  if (!followUps.length && !latest?.clarification && query && query.sections.every(key => dated.has(key))) {
    const labels = copy[latest.language] || ui
    followUps.push(query.period === 'seven' ? (query.ranking ? labels.thirty : labels.today) : labels.otherPeriod)
    if (query.ranking) {
      if (query.sections[0] === 'sales') followUps.push(query.ranking.metric === 'revenue' ? labels.quantity : labels.revenue)
      else followUps.push(query.ranking.metric === 'entries' ? labels.quantity : labels.entries)
      if (query.ranking.metric === 'quantity' && !query.ranking.unit && !query.ranking.item) followUps.push(labels.kg)
      else if (!query.compareTo) followUps.push(labels.compare)
    } else if (!query.compareTo && !query.daily && query.period !== 'allTime') {
      followUps.push(labels.compare)
      if (query.period !== 'today' && query.period !== 'yesterday' && query.sections.length === 1 && query.sections[0] !== 'workers') {
        followUps.push(labels.average)
      }
    }
  }
  return <section ref={panel} className="kb-chat" data-expanded={expanded} role="dialog" aria-labelledby="kb-title"
    onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
    <header>
      <img className="kb-avatar" src={chashi} alt="" width="43" height="43" />
      <div className="kb-identity"><h2 id="kb-title">{ui.title}</h2><p>{!user ? ui.assistant
        : user.branchId ? ui.assignedBranch : branchId && branchId !== 'all' ? ui.selectedBranch : ui.allBranches}</p></div>
      {!showBrief && <button type="button" onClick={clear} disabled={!turns.length && !draft}
        aria-label={ui.clear} title={ui.clear}><RotateCcw size={17} /></button>}
      <button type="button" className="kb-expand" aria-label={expanded ? ui.shrink : ui.expand} title={expanded ? ui.shrink : ui.expand}
        onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>
      <button type="button" ref={minimize} onClick={onClose} aria-label={ui.close} title={ui.close}><Minus size={21} /></button>
    </header>
    {canOpenBrief && <div className="kb-views" role="group" aria-label={ui.views}>
      <button type="button" aria-pressed={!showBrief} onClick={() => setView('chat')}>
        <MessageCircle size={16} aria-hidden="true" />{ui.chat}
      </button>
      <button type="button" data-brief-tab ref={briefTab} aria-pressed={showBrief} onClick={() => setView('brief')}>
        <ClipboardList size={16} aria-hidden="true" />{t('dailyBrief.chatTab')}
      </button>
    </div>}
    {showBrief && <div className="kb-brief-view" tabIndex={0} aria-label={t('dailyBrief.chatTab')}>
      <DailyBrief onOpenRecord={onClose} />
    </div>}
    <div className="kb-chat-view" hidden={showBrief}>
      <div className="kb-log" role="log" aria-live="polite" aria-relevant="additions text" ref={log} tabIndex={0}>
        {!turns.length && <div className="kb-welcome">
          <img src={chashi} alt="" width="76" height="76" />
          <h3>{dashboard ? ui.farmTitle : ui.welcomeTitle}</h3>
          <p>{!dashboard ? ui.welcome : canAccess(user, 'overview') ? ui.dashboard : ui.staff}</p>
        </div>}
        {turns.map(turn => <Turn key={turn.id} turn={turn} ui={ui} inDashboard={Boolean(dashboard)} onClose={onClose} />)}
        {(!turns.length || latest?.help || suggestions) && <div id="kb-prompts" ref={prompts}>
          <Ideas user={user} bn={bn} ui={ui} send={send} dashboard={dashboard} disabled={busy} expanded={latest?.help} />
        </div>}
        {dashboard && !suggestions && followUps.length > 0 && <div className="kb-options kb-follow-ups">{followUps.map(text =>
          <button key={text} type="button" disabled={busy} onClick={() => send(text)}>{text}</button>)}</div>}
        {busy && <div className="kb-waiting">
          <p className="kb-status" role="status"><span className="kb-loading" aria-hidden="true"><i /><i /><i /></span>{ui.loading}</p>
          <button type="button" className="kb-retry" onClick={stop}><Square size={13} aria-hidden="true" />{ui.stop}</button>
        </div>}
        {status === 'session' && <button type="button" className="kb-retry" onClick={signInAgain}>{ui.signInAgain}</button>}
        {(['retry', 'farmRetry'].includes(status) || latest?.canRetry) && <div className="kb-options">
          <button type="button" className="kb-retry" onClick={() => send(turns.at(-1).message, true)}>{ui.retry}</button>
          {status === 'farmRetry' && <Link to="/contact" onClick={onClose}>{ui.support}</Link>}
        </div>}
        {status && ui[status] && <p className="kb-status" role="status">{ui[status]}</p>}
      </div>
      <footer>
        <form onSubmit={e => { e.preventDefault(); send(draft) }}>
          {!!turns.length && !latest?.help && <button type="button" className="kb-hint" aria-label={ui.ideas} title={ui.ideas}
            aria-expanded={suggestions} aria-controls={suggestions ? 'kb-prompts' : undefined}
            disabled={busy} onClick={() => showSuggestions(!suggestions)}><Lightbulb size={19} /></button>}
          <textarea rows={1} ref={input} autoComplete="off" maxLength={500} value={draft} dir="auto"
            aria-describedby="kb-notice" aria-label={ui.input} placeholder={ui.input} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
              e.preventDefault()
              e.currentTarget.form.requestSubmit()
            }} />
          <button type="submit" disabled={busy || !draft.trim()} aria-label={ui.send} title={ui.send}><ArrowUp size={20} /></button>
        </form>
        <p id="kb-notice"><Info size={13} aria-hidden="true" />{user ? ui.farmNotice : ui.notice}</p>
      </footer>
    </div>
  </section>
}
