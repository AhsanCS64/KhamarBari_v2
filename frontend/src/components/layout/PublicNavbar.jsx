import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import FarmBrand from './FarmBrand'
import LanguageToggle from '@/components/common/LanguageToggle'

export default function PublicNavbar() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const menuButton = useRef(null)
  useEffect(() => {
    if (!open) return
    function close(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  const links = [['/', 'home'], ['/farm-scene', 'farmScene'], ['/about', 'about'], ['/contact', 'contact']]
  const navigation = links.map(([path, label]) => (
    <NavLink key={path} to={path} end onClick={() => setOpen(false)}>{t('nav.' + label)}</NavLink>
  ))
  return (
    <header className="public-bar">
      <div className="public-bar-inner">
        <FarmBrand />
        <nav className="public-links">{navigation}</nav>
        <div className="public-actions">
          <LanguageToggle />
          <Link to="/login">{t('publicSite.signIn')}</Link>
          <Link to="/signup" className="public-join">{t('publicSite.create')} <ArrowUpRight size={15} /></Link>
          <button className="public-menu" ref={menuButton} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="public-mobile-menu" aria-label={t(open ? 'nav.closeMenu' : 'nav.openMenu')}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {open && <nav className="public-mobile" id="public-mobile-menu">
        {navigation}
        <Link to="/login" onClick={() => setOpen(false)}>{t('publicSite.signIn')}</Link>
        <Link to="/signup" className="public-join" onClick={() => setOpen(false)}>{t('publicSite.create')} <ArrowUpRight size={15} /></Link>
      </nav>}
    </header>
  )
}
