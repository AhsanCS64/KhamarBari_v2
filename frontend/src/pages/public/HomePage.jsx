import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, ChartNoAxesColumn, Fence, Play, Warehouse, Wheat } from 'lucide-react'
import FieldPhoto from '@/components/layout/FieldPhoto'
import './HomePage.css'
import ChatLauncher from '@/components/chatbot/ChatLauncher'

const records = [
  { key: 'livestock', icon: Fence }, { key: 'supplies', icon: Warehouse },
  { key: 'people', icon: BookOpen }, { key: 'finance', icon: ChartNoAxesColumn },
]

export default function HomePage() {
  const { t } = useTranslation()
  return (
    <div className="farm-home">
      <ChatLauncher />
      <section className="field-hero" aria-labelledby="field-headline">
        <FieldPhoto />
        <div className="field-hero-inner">
          <div className="field-copy">
            <p className="field-kicker"><Wheat size={17} aria-hidden="true" />{t('brand.tagline')}</p>
            <h1 id="field-headline">{t('publicSite.headline')} <em>{t('publicSite.highlight')}</em></h1>
            <p className="field-intro">{t('publicSite.intro')}</p>
            <div className="field-actions">
              <Link className="field-primary" to="/signup">{t('publicSite.createFarm')} <ArrowRight size={17} /></Link>
              <a className="field-secondary" href="#features">{t('publicSite.explore')} <ArrowDown size={15} /></a>
            </div>
          </div>
          <Link to="/farm-scene" className="pasture-trigger"><span><Play size={14} fill="currentColor" /></span>{t('publicSite.scene')}</Link>
        </div>
      </section>
      <section id="features" className="records-section" aria-labelledby="records-heading">
        <div className="records-header">
          <h2 id="records-heading">{t('publicSite.records')}</h2>
          <p>{t('publicSite.recordsIntro')}</p>
        </div>
        <div className="record-grid">
          {records.map(({ key, icon: Icon }) => (
            <article key={key} className={'record-card record-' + key}>
              <span className="record-icon"><Icon size={25} strokeWidth={1.6} /></span>
              <h3>{t('publicSite.' + key + '.title')}</h3>
              <p>{t('publicSite.' + key + '.body')}</p>
            </article>
          ))}
        </div>
        <div className="record-end"><Link to="/about">{t('publicSite.team')} <ArrowUpRight size={16} /></Link></div>
      </section>
    </div>
  )
}
