import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import LanguageToggle from '@/components/common/LanguageToggle'
import FarmBrand from './FarmBrand'
import loginSmall from '@/assets/account-login-640.webp'
import loginLarge from '@/assets/account-login-1086.webp'
import signupSmall from '@/assets/account-signup-640.webp'
import signupLarge from '@/assets/account-signup-1086.webp'
import sunriseSmall from '@/assets/account-sunrise-640.webp'
import sunriseLarge from '@/assets/account-sunrise-1122.webp'
import './AuthLayout.css'

const photos = {
  login: { small: loginSmall, large: loginLarge, width: 1086 },
  signup: { small: signupSmall, large: signupLarge, width: 1086 },
  sunrise: { small: sunriseSmall, large: sunriseLarge, width: 1122 },
}

export default function AuthLayout({ title, subtitle, children, wide = false, photo = 'sunrise' }) {
  const { t } = useTranslation()
  const { small, large, width } = photos[photo]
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
      <aside className="account-photo" data-photo={photo}>
        <img src={large} srcSet={`${small} 640w, ${large} ${width}w`}
          sizes={`(max-width: 760px) 100vw, ${wide ? '40vw' : '47vw'}`} alt="" fetchpriority="high" />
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
