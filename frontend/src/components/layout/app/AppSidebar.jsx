import { useEffect, useRef } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  BarChart3, Beef, Boxes, Building2, GitBranch, LayoutDashboard, Milk,
  Settings, ShoppingBasket, Users, Wallet, Wheat, X, Zap,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

const groups = [
  ['workspace', [['dashboard', LayoutDashboard], ['reports', BarChart3]]],
  ['operations', [['animals', Beef], ['production', Milk], ['inventory', Boxes], ['workers', Users], ['branches', GitBranch]]],
  ['finance', [['sales', ShoppingBasket], ['expenses', Wallet], ['utilities', Zap]]],
]

function Rail({ mobile = false, collapsed = false, onClose }) {
  const { t } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const role = useAuthStore((s) => s.user?.role)
  function navItem([key, Icon]) {
    const label = t('sidebar.' + key)
    return (
      <NavLink key={key} end={key === 'dashboard'} to={key === 'dashboard' ? '/dashboard' : '/dashboard/' + key}
        className="farm-nav-link" onClick={onClose} title={collapsed ? label : undefined} aria-label={label}>
        <Icon size={18} aria-hidden="true" />
        {!collapsed && <span>{label}</span>}
      </NavLink>
    )
  }
  return (
    <div className="farm-rail" data-collapsed={collapsed}>
      <div className="farm-brand-row">
        <Link to="/dashboard" aria-label={t('brand.name')} className="farm-brand" onClick={onClose}>
          <span className="farm-brand-mark"><Wheat size={24} strokeWidth={1.65} /></span>
          {!collapsed && <span>{t('brand.name')}</span>}
        </Link>
        {mobile && <button type="button" className="farm-close" onClick={onClose} aria-label={t('sidebar.hide')}><X size={20} /></button>}
      </div>
      <nav className="farm-nav" aria-label={t('overview.navigation')}>
        {groups.map(([group, items]) => (
          <div className="farm-nav-group" key={group}>
            {!collapsed && <p>{t('overview.' + group)}</p>}
            {items.filter(([key]) => key !== 'branches' || ['owner', 'admin'].includes(role)).map(navItem)}
          </div>
        ))}
      </nav>
      <div className="farm-rail-foot">
        {navItem(['settings', Settings])}
        <div className="farm-tenant" title={farm?.name}>
          {farm?.logo ? <img src={farm.logo} alt="" /> : <span className="farm-tenant-icon"><Building2 size={18} /></span>}
          {!collapsed && <div><strong>{farm?.name}</strong><small>{t('overview.farmAccount')}</small></div>}
        </div>
      </div>
    </div>
  )
}

export default function AppSidebar() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const open = useAppStore((s) => s.sidebarOpen)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const close = useAppStore((s) => s.closeSidebar)
  const toggle = useAppStore((s) => s.toggleSidebarCollapsed)
  const drawer = useRef(null)
  useEffect(() => { close() }, [pathname, close])
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    function handleResize() { if (desktop.matches) close() }
    function handleShortcut(event) {
      if (desktop.matches && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b'
        && !event.target.closest?.('input, textarea, select, [contenteditable="true"]')) {
        event.preventDefault()
        toggle()
      }
    }
    desktop.addEventListener('change', handleResize)
    window.addEventListener('keydown', handleShortcut)
    return () => {
      desktop.removeEventListener('change', handleResize)
      window.removeEventListener('keydown', handleShortcut)
    }
  }, [close, toggle])
  useEffect(() => {
    if (!open) return
    const dialog = drawer.current
    dialog.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
    }
  }, [open])
  return (
    <>
      <aside id="farm-navigation" className="farm-desktop-rail"><Rail collapsed={collapsed} /></aside>
      <dialog ref={drawer} id="farm-drawer" className="farm-drawer" aria-label={t('overview.navigation')}
        onCancel={close} onClick={(event) => { if (event.target === drawer.current) close() }}>
        {open && <Rail mobile onClose={close} />}
      </dialog>
    </>
  )
}
