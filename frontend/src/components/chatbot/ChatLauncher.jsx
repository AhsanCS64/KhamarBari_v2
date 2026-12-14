import { Component, createContext, lazy, Suspense, useContext, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import chashi from './chashi.webp'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

const Panel = lazy(() => import('./ChatPanel'))
const ChatContext = createContext(null)

export function AskChashi() {
  const chat = useContext(ChatContext)
  if (!chat) return null
  return (
    <button type="button" aria-haspopup="dialog" aria-expanded={chat.open} onClick={chat.toggle}
      className="inline-flex items-center gap-2 rounded-lg bg-[#f4dc9a] px-3 py-2 text-sm font-semibold text-[#203e2c] hover:bg-[#ffeab4]">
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
  const trigger = useRef(null)
  const user = useAuthStore(s => s.user)
  const branchId = useAppStore(s => s.selectedBranchId)
  const login = useMatch('/login')
  const signup = useMatch('/signup')
  const visible = !login && !signup
  const bn = i18n.language.startsWith('bn')
  const label = bn ? 'চাষিকে জিজ্ঞেস করুন' : 'Ask Chashi'
  if (import.meta.env.VITE_CHATBOT_ENABLED === 'false' || typeof document === 'undefined') return children
  const open = visible && state === 'open'
  function close() {
    setState('closed')
    if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
  }
  function toggle(event) {
    trigger.current = event.currentTarget
    setState(open ? 'closed' : 'open')
  }
  const launcher = createPortal(<>
    {visible && <button type="button" aria-expanded={open} aria-haspopup="dialog"
      onClick={toggle}
      className="fixed z-50 inline-flex h-16 items-center gap-2 rounded-full font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-green-600 sm:h-14 sm:border sm:border-white/40 sm:bg-[#163e2b] sm:pr-5 sm:shadow-xl sm:hover:bg-[#215938]"
      style={{ right: 'max(1rem,env(safe-area-inset-right))', bottom: 'max(1rem,env(safe-area-inset-bottom))' }}
      aria-label={label}>
      <img src={chashi} alt="" width="68" height="68" className="shrink-0 drop-shadow-md sm:-ml-2" />
      <span className="hidden sm:inline">{label}</span>
    </button>}
    {state !== 'initial' && <ChatBoundary visible={visible} help={bn ? 'যোগাযোগ' : 'Contact support'}>
      <Suspense fallback={open ? <span role="status" className="fixed bottom-24 right-6 z-50 rounded-xl bg-white p-3">{bn ? 'লোড হচ্ছে…' : 'Opening…'}</span> : null}>
        <Panel key={JSON.stringify([user?.id, user?.farmId, user?.role, user?.branchId, branchId])}
          branchId={branchId} open={open} onClose={close} bn={bn} />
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
