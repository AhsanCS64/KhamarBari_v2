import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import LanguageToggle from '@/components/common/LanguageToggle'
import FarmBrand from './FarmBrand'
import sunriseSmall from '@/assets/account-sunrise-640.webp'
import sunriseLarge from '@/assets/account-sunrise-1122.webp'
import './AuthLayout.css'

export default function AuthLayout({ title, subtitle, children, wide = false }) {
  const { t } = useTranslation()
  return (
    <div className={wide ? 'account-page account-wide' : 'account-page'}>
      <header className="account-header">
        <div className="account-brand"><FarmBrand /></div>
        <div className="account-nav">
          <Link className="account-home" to="/" aria-label={t('auth.layout.backHome')}>
            <ArrowLeft size={17} aria-hidden="true" /><span>{t('auth.layout.backHome')}</span>
          </Link>
          <LanguageToggle />
        </div>
      </header>
      <aside className="account-photo">
        <img src={sunriseLarge} srcSet={`${sunriseSmall} 640w, ${sunriseLarge} 1122w`}
          sizes="(max-width: 760px) 100vw, 48vw" alt="" fetchPriority="high" />
        <div className="account-photo-caption">
          <p>{t('authExtra.farmWorkspace')}</p>
          <Link to="/about">{t('authExtra.aboutKhamarBari')}<ArrowUpRight size={17} aria-hidden="true" /></Link>
        </div>
      </aside>
      <main className="account-body">
        <section className="account-form" aria-labelledby="account-heading">
          <div className="account-intro">
            <h1 id="account-heading">{title}</h1>
            {subtitle && <p className="account-subtitle">{subtitle}</p>}
          </div>
          {children}
        </section>
      </main>
    </div>
  )
}
