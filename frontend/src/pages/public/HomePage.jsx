import { useState } from 'react'
import { useLandscapeLight } from '@/components/useLandscapeLight'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowRight, ArrowUpRight, Pause, Play, Wheat } from 'lucide-react'
import HomeLandscape from '@/components/home/HomeLandscape'
import WorkspacePreview from '@/components/home/WorkspacePreview'
import './HomePage.css'

export default function HomePage() {
  const { t } = useTranslation()
  const { light, Light, next, previewNext } = useLandscapeLight()
  const [paused, setPaused] = useState(false)
  const lightLabel = t('publicSite.' + next)
  const Motion = paused ? Play : Pause
  return <div className="farm-home">
    <section className="field-hero" aria-labelledby="field-headline" data-light={light} data-paused={paused}>
      <HomeLandscape/>
      <div className="field-copy">
        <p className="field-kicker"><Wheat size={18} aria-hidden="true" />{t('brand.tagline')}</p>
        <h1 id="field-headline">{t('publicSite.headline')} <em>{t('publicSite.highlight')}</em></h1>
        <p className="field-intro">{t('publicSite.intro')}</p>
        <div className="field-actions">
          <Link className="field-primary" to="/signup">{t('publicSite.createFarm')} <ArrowRight size={17} /></Link>
          <a className="field-secondary" href="#features">{t('publicSite.explore')} <ArrowDown size={15} /></a>
        </div>
      </div>
      <div className="pasture-controls">
        <button onClick={previewNext} aria-label={lightLabel} title={lightLabel}><Light size={19}/></button>
        <button className="pasture-motion" onClick={() => setPaused(!paused)} aria-label={t(paused ? 'publicSite.resume' : 'publicSite.pause')} title={t(paused ? 'publicSite.resume' : 'publicSite.pause')}><Motion size={15} fill="currentColor"/></button>
        <Link to="/farm-scene">{t('publicSite.scene')} <ArrowUpRight size={16}/></Link>
      </div>
    </section>
    <WorkspacePreview/>
  </div>
}
