import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  BarChart3, Beef, Boxes, ChevronRight, GitBranch, LayoutDashboard, Milk,
  ClipboardList, MessageSquare, ShieldCheck, Settings, ShoppingBasket, Sprout, Sun, Users, Wallet, X, Zap,
} from 'lucide-react'
import { canAccess } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import farmMark from '@/assets/farm-mark.webp'

const groups = [
  ['workspace', [['dashboard', LayoutDashboard], ['reports', BarChart3], ['tracker', BarChart3]]],
  ['operations', [['animals', Beef], ['crops', Sprout], ['production', Milk], ['inventory', Boxes], ['workers', Users], ['branches', GitBranch], ['staff', ShieldCheck], ['complaints', MessageSquare]]],
  ['finance', [['orders', ClipboardList], ['sales', ShoppingBasket], ['expenses', Wallet], ['utilities', Zap]]],
]

function FieldScene() {
  return (
    <svg className="farm-rail-landscape" viewBox="0 0 260 116" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g stroke="#d5c57e" strokeWidth="1" fill="none">
        <path d="M163 50a17 17 0 0 1 34 0" fill="#f1cc77" fillOpacity=".35" />
        <path d="M180 24v-7m-15 12-4-6m-7 17-7-3m48-9 4-6m6 18 7-3" />
      </g>
      <path d="M0 65Q47 31 95 47t83 1q39-5 82 8v60H0Z" fill="#799468" />
      <path d="M0 57q50 2 109 30 61-48 151-25v54H0Z" fill="#456b4c" />
      <path d="M0 80q51-32 109 0 72 32 151 7v29H0Z" fill="#284f37" />
      <g stroke="#baca92" strokeWidth="1" fill="none" opacity=".82">
        <path d="M0 80q51-32 109 0 72 32 151 7M0 90q52-36 109-5 74 39 151 11M0 103q44-39 102-14 71 41 146 20M18 116q36-46 84-22 57 32 82 33M60 116q18-22 42-15 31 15 41 23" />
        <path d="M109 77q57-33 136-22m-119 26q62-32 134-18m-115 24q55-27 115-17m-91 21q45-20 91-14" />
      </g>
    </svg>
  )
}

function RailLight() {
  const light = useRef(null)
  useEffect(() => {
    const spot = light.current
    const rail = spot.parentElement
    const media = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    let frame = 0
    let bounds, x, y
    function move(event) {
      if (!media.matches || event.pointerType === 'touch') return
      bounds ??= rail.getBoundingClientRect()
      x = event.clientX - bounds.left
      y = event.clientY - bounds.top
      if (!frame) frame = requestAnimationFrame(() => {
        spot.style.transform = `translate3d(${x}px, ${y}px, 0)`
        spot.style.opacity = '1'
        frame = 0
      })
    }
    function clear() {
      cancelAnimationFrame(frame)
      frame = 0
      bounds = null
      spot.style.opacity = '0'
    }
    rail.addEventListener('pointermove', move, { passive: true })
    rail.addEventListener('pointerleave', clear)
    media.addEventListener('change', clear)
    window.addEventListener('resize', clear)
    return () => {
      clear()
      rail.removeEventListener('pointermove', move)
      rail.removeEventListener('pointerleave', clear)
      media.removeEventListener('change', clear)
      window.removeEventListener('resize', clear)
    }
  }, [])
  return <span ref={light} className="farm-rail-light" aria-hidden="true" />
}

function Rail({ mobile = false, collapsed = false, onClose }) {
  const { t } = useTranslation()
  const farmName = useAuthStore((s) => s.farm?.name)
  const user = useAuthStore((s) => s.user)
  const [tip, setTip] = useState(null)
  useEffect(() => { setTip(null) }, [collapsed])
  function showTip(event) {
    if (!collapsed || event.pointerType === 'touch') return
    const link = event.currentTarget
    const rect = link.getBoundingClientRect()
    setTip({ label: link.getAttribute('aria-label'), x: rect.right + 13, y: rect.top + rect.height / 2 })
  }
  const hideTip = () => setTip(null)
  const tipEvents = collapsed ? { onPointerEnter: showTip, onPointerLeave: hideTip, onFocus: showTip, onBlur: hideTip } : {}
  function navItem([key, Icon]) {
    const label = t('sidebar.' + key)
    return (
      <NavLink key={key} end={key === 'dashboard'} to={key === 'dashboard' ? '/dashboard' : '/dashboard/' + key}
        className="farm-nav-link" onClick={onClose} aria-label={label} {...tipEvents}>
        <span className="farm-nav-icon"><Icon size={18} aria-hidden="true" /></span>
        {!collapsed && <span className="farm-nav-label">{label}</span>}
      </NavLink>
    )
  }
  return (
    <>
      <div className="farm-rail" data-collapsed={collapsed} onKeyDown={(e) => { if (e.key === 'Escape' && tip) hideTip() }}>
        {!mobile && !collapsed && <RailLight />}
        <Sun className="farm-rail-sun" strokeWidth={0.7} aria-hidden="true" />
        {!collapsed && <FieldScene />}
        <div className="farm-brand-row">
          <Link to="/dashboard" aria-label={[t('brand.name'), farmName].filter(Boolean).join(' - ')} className="farm-brand" onClick={onClose} {...tipEvents}>
            <span className="farm-brand-mark"><img src={farmMark} width="44" height="44" alt="" /></span>
            {!collapsed && <span className="farm-brand-words">
              <strong>{t('brand.name')}</strong><small title={farmName}>{farmName || t('overview.farmAccount')}</small>
            </span>}
          </Link>
          {mobile && <button type="button" className="farm-close" onClick={onClose} aria-label={t('sidebar.hide')}><X size={19} /></button>}
        </div>
        <nav className="farm-nav" aria-label={t('overview.navigation')} onScroll={collapsed ? hideTip : undefined}>
          {groups.map(([group, items]) => [group, items.filter(([key]) => key === 'dashboard' || canAccess(user, key))]).filter(([, items]) => items.length).map(([group, items]) => (
            <div className="farm-nav-group" key={group}>
              {!collapsed && <p>{t('overview.' + group)}</p>}
              {items.map(navItem)}
            </div>
          ))}
        </nav>
        <div className="farm-rail-foot">
          {canAccess(user, 'settings') && navItem(['settings', Settings])}
          <NavLink to="/dashboard/profile" className="farm-member" onClick={onClose} aria-label={t('profile.title')} {...tipEvents}>
            {user?.avatar ? <img src={user.avatar} width="35" height="35" alt="" /> : <span className="farm-member-initial">{user?.name?.trim().charAt(0) || '?'}</span>}
            {!collapsed && <>
              <div><strong>{user?.name}</strong><small>{t('overview.roles.' + user?.role, { defaultValue: user?.role || '' })}</small></div>
              <ChevronRight size={14} aria-hidden="true" />
            </>}
          </NavLink>
        </div>
      </div>
      {collapsed && tip && <span aria-hidden="true" className="farm-rail-tip" style={{ left: tip.x, top: tip.y }}>{tip.label}</span>}
    </>
  )
}

function RailHandle({ collapsed, toggle, label }) {
  const start = useRef(null)
  function grab(event) {
    if (!event.isPrimary || event.button !== 0) return
    start.current = event.clientX
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function pull(event) {
    if (start.current === null || !event.isPrimary) return
    const offset = Math.max(-14, Math.min(14, (event.clientX - start.current) / 2))
    event.currentTarget.style.setProperty('--pull', offset + 'px')
  }
  function activate(event) {
    // Pointer capture keeps the click on this button even when released outside it.
    const distance = event.detail && start.current !== null ? event.clientX - start.current : 0
    start.current = null
    if (Math.abs(distance) < 6 || (collapsed ? distance > 18 : distance < -18)) toggle()
  }
  return (
    <button type="button" className="farm-rail-handle" aria-expanded={!collapsed}
      aria-controls="farm-navigation" aria-label={label} title={label + ' (Ctrl+B)'}
      onPointerDown={grab} onPointerMove={pull} onPointerCancel={() => { start.current = null }}
      onLostPointerCapture={event => event.currentTarget.style.removeProperty('--pull')}
      onClick={activate}>
      <svg viewBox="0 0 24 36" width="22" height="33" fill="currentColor" aria-hidden="true">
        <path d="M12 32V13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M12 15Q5 10 12 3Q19 10 12 15" fill="#f6d486" />
        <path d="M12 21Q4 21 3 12Q11 13 12 21M12 28Q20 28 21 19Q13 20 12 28" />
      </svg>
    </button>
  )
}

export default function AppSidebar({ mode, collapsed, toggleRail }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const open = useAppStore((s) => s.sidebarOpen)
  const close = useAppStore((s) => s.closeSidebar)
  const drawer = useRef(null)
  const touch = useRef(null)
  useEffect(() => { close() }, [pathname, mode, close])
  useEffect(() => {
    if (mode === 'drawer') return
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b'
        && !event.target.closest?.('input, textarea, select, [contenteditable="true"]')) {
        event.preventDefault()
        toggleRail()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [mode, toggleRail])
  useEffect(() => {
    if (!open || mode !== 'drawer') return
    const dialog = drawer.current
    dialog.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
    }
  }, [open, mode])
  function startSwipe(event) {
    touch.current = event.touches.length === 1 ? event.touches[0] : null
  }
  function endSwipe(event) {
    const start = touch.current
    touch.current = null
    const end = event.changedTouches[0]
    if (!start || !end || start.identifier !== end.identifier) return
    const distance = start.clientX - end.clientX
    if (distance > 65 && distance > 2 * Math.abs(start.clientY - end.clientY)) close()
  }
  const toggleLabel = t(collapsed ? 'sidebar.expand' : 'sidebar.collapse')
  return mode !== 'drawer' ? (
    <aside id="farm-navigation" className="farm-desktop-rail">
      <Rail collapsed={collapsed} />
      <RailHandle collapsed={collapsed} toggle={toggleRail} label={toggleLabel} />
    </aside>
  ) : (
    <dialog ref={drawer} id="farm-drawer" className="farm-drawer" aria-label={t('overview.navigation')}
      onCancel={close} onClick={(event) => { if (event.target === drawer.current) close() }}
      onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={() => { touch.current = null }}>
      {open && <Rail mobile onClose={close} />}
    </dialog>
  )
}
