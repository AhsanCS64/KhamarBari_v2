import { Component, lazy, Suspense, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import chashi from './chashi.webp'

const Panel = lazy(() => import('./ChatPanel'))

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

export default function ChatLauncher() {
  const { i18n } = useTranslation()
  const [state, setState] = useState('initial')
  const trigger = useRef(null)
  const login = useMatch('/login')
  const signup = useMatch('/signup')
  const visible = !login && !signup
  const bn = i18n.language.startsWith('bn')
  const label = bn ? 'চাষিকে জিজ্ঞেস করুন' : 'Ask Chashi'
  if (import.meta.env.VITE_CHATBOT_ENABLED === 'false' || typeof document === 'undefined') return null
  const open = visible && state === 'open'
  function close() {
    setState('closed')
    trigger.current?.focus()
  }
  return createPortal(<>
    {visible && <button ref={trigger} type="button" aria-expanded={open} aria-haspopup="dialog"
      onClick={() => open ? close() : setState('open')}
      className="fixed z-50 inline-flex h-16 items-center gap-2 rounded-full font-semibold text-white focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-green-600 sm:h-14 sm:border sm:border-white/40 sm:bg-[#163e2b] sm:pr-5 sm:shadow-xl sm:hover:bg-[#215938]"
      style={{ right: 'max(1rem,env(safe-area-inset-right))', bottom: 'max(1rem,env(safe-area-inset-bottom))' }}
      aria-label={label}>
      <img src={chashi} alt="" width="68" height="68" className="shrink-0 drop-shadow-md sm:-ml-2" />
      <span className="hidden sm:inline">{label}</span>
    </button>}
    {state !== 'initial' && <ChatBoundary visible={visible} help={bn ? 'যোগাযোগ' : 'Contact support'}>
      <Suspense fallback={open ? <span role="status" className="fixed bottom-24 right-6 z-50 rounded-xl bg-white p-3">{bn ? 'লোড হচ্ছে…' : 'Opening…'}</span> : null}>
        <Panel open={open} onClose={close} bn={bn} />
      </Suspense>
    </ChatBoundary>}
  </>, document.body)
}
