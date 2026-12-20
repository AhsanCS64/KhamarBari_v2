import { Component, createContext, lazy, Suspense, useContext, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MessageCircle } from 'lucide-react'
import chashi from './chashi.webp'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { companyWide } from '@/lib/access'
import './chat.css'

const Panel = lazy(() => import('./ChatPanel'))
const ChatContext = createContext(null)

export function AskChashi() {
  const chat = useContext(ChatContext)
  if (!chat) return null
  return (
    <button type="button" aria-haspopup="dialog" aria-expanded={chat.open} onClick={chat.toggle}
      className="kb-ask">
      <img src={chashi} width="30" height="30" alt="" />
      {chat.label}
    </button>
  )
}

class ChatBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed && !this.props.visible) return null
    return this.state.failed
      ? <a className="fixed bottom-24 right-5 z-50 rounded-xl bg-white p-4 shadow-xl" href="/contact">{this.props.help}</a>
      : this.props.children
  }
}

export default function ChatLauncher({ children }) {
  const { i18n } = useTranslation()
  const [state, setState] = useState('initial')
  const [view, setView] = useState('chat')
  const trigger = useRef(null)
  const floating = useRef(null)
  const user = useAuthStore(s => s.user)
  const selectedBranchId = useAppStore(s => s.selectedBranchId)
  const branchId = companyWide(user) ? selectedBranchId : user?.branchId || selectedBranchId
  const login = useMatch('/login')
  const signup = useMatch('/signup')
  const visible = !login && !signup
  const bn = i18n.language.startsWith('bn')
  const label = bn ? 'চাষিকে জিজ্ঞেস করুন' : 'Ask Chashi'
  if (import.meta.env.VITE_CHATBOT_ENABLED === 'false' || typeof document === 'undefined') return children
  const open = visible && state === 'open'
  function close(restoreFocus = true) {
    setState('closed')
    if (restoreFocus === false) return
    requestAnimationFrame(() => {
      const target = trigger.current?.isConnected ? trigger.current : floating.current
      target?.focus({ preventScroll: true })
    })
  }
  function toggle(event) {
    trigger.current = event.currentTarget
    setState(open ? 'closed' : 'open')
  }
  const launcher = createPortal(<>
    {visible && <button type="button" aria-expanded={open} aria-haspopup="dialog" aria-label={label}
      ref={floating} onClick={toggle} className="kb-launcher">
      <img src={chashi} alt="" width="42" height="42" />
      <span>{label}</span><MessageCircle className="kb-launch-icon" size={17} aria-hidden="true" />
    </button>}
    {state !== 'initial' && <ChatBoundary visible={visible} help={bn ? 'যোগাযোগ' : 'Contact support'}>
      <Suspense fallback={open ? <span role="status" className="fixed bottom-24 right-6 z-50 rounded-xl bg-white p-3">{bn ? 'লোড হচ্ছে…' : 'Opening…'}</span> : null}>
        <Panel key={JSON.stringify([user?.id, user?.farmId, user?.role, user?.branchId, branchId])}
          branchId={branchId} open={open} onClose={close} bn={bn} view={view} setView={setView} />
      </Suspense>
    </ChatBoundary>}
  </>, document.body)
  return (
    <ChatContext.Provider value={{ open, toggle, label }}>
      {children}
      {launcher}
    </ChatContext.Provider>
  )
}
