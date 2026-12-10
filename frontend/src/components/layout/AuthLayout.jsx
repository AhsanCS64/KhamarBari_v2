import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import LanguageToggle from '@/components/common/LanguageToggle'
import FarmBrand from './FarmBrand'
import FieldPhoto from './FieldPhoto'
import './AuthLayout.css'

export default function AuthLayout({ title, subtitle, children, wide = false }) {
  const { t } = useTranslation()
  return (
    <div className="account-page">
      <header className="account-header">
        <FarmBrand />
        <div><Link to="/"><ArrowLeft size={15} />{t('auth.layout.backHome')}</Link><LanguageToggle /></div>
      </header>
      <main className={'account-body' + (wide ? ' account-wide' : '')}>
        <aside className="account-photo" aria-hidden="true">
          <FieldPhoto sizes="(min-width: 860px) 1280px, 1px" />
          <div className="account-photo-caption"><p>{t('brand.tagline')}</p><strong>KhamarBari</strong></div>
        </aside>
        <section className="account-form" aria-labelledby="account-heading">
          <h1 id="account-heading">{title}</h1>
          {subtitle && <p className="account-subtitle">{subtitle}</p>}
          {children}
        </section>
      </main>
    </div>
  )
}
