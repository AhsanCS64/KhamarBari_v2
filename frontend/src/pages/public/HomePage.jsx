import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, ChartNoAxesColumn, Fence, Moon, Pause, Play, Sunrise, Sun, Warehouse, Wheat } from 'lucide-react'
import HomeLandscape from '@/components/home/HomeLandscape'
import './HomePage.css'

const records = [
  { key: 'livestock', icon: Fence, unit: 'L', values: [24, 36, 31, 42, 38, 43, 48] },
  { key: 'supplies', icon: Warehouse, unit: 'kg', values: [550, 490, 430, 370, 310, 250, 190] },
  { key: 'people', icon: BookOpen, unit: '', values: [12, 11, 10, 12, 12, 13, 14] },
  { key: 'finance', icon: ChartNoAxesColumn, unit: '৳', values: [3400, 6250, 5600, 4380, 7600, 5450, 8200] },
]

function WorkspacePreview() {
  const { t, i18n } = useTranslation()
  const [index, setIndex] = useState(0)
  const { key, unit, values, icon: Icon } = records[index]
  const copy = name => t('publicSite.' + name)
  const format = n => n.toLocaleString(i18n.language)
  const days = copy('week').split(' ')
  return <section id="features" className="records-section" aria-labelledby="records-heading">
    <div className="records-header">
      <h2 id="records-heading">{copy('records')}</h2>
      <p>{copy('recordsIntro')}</p>
    </div>
    <div className="record-grid">
      <div className="record-options">
        {records.map(({ key: id, icon: Symbol }, i) =>
          <button key={id} onClick={() => setIndex(i)} aria-pressed={index === i} aria-controls="home-sample">
            <Symbol size={22} strokeWidth={1.7}/>{copy(id + '.title')}<ArrowRight size={18}/>
          </button>
        )}
      </div>
      <div className="record-sample" id="home-sample" aria-live="polite" data-record={key}>
        <div className="sample-top"><span><Icon size={18}/>{copy(key + '.title')}</span>{copy('sample')}</div>
        <p>{copy(key + '.body')}</p>
        <h3>{copy(key + '.metric')} · {days.at(-1)}</h3>
        <strong>{unit === '৳' && unit}{format(values.at(-1))} {unit !== '৳' && unit}</strong>
        <div className="sample-bars" key={key}>
          {values.map((n, i) => <div key={i}>
            <span>{format(n)}</span>
            <i style={{ height: n / Math.max(...values) * 82, animationDelay: i * 35 + 'ms' }}/>
            {days[i]}
          </div>)}
        </div>
      </div>
    </div>
    <div className="record-end">
      <Link to="/about">{copy('team')} <ArrowUpRight size={16} /></Link>
      <Link className="field-primary" to="/signup">{copy('createFarm')} <ArrowRight size={17}/></Link>
    </div>
  </section>
}

const lighting = {
  daylight: { next: 'sunset', icon: Sunrise },
  sunset: { next: 'night', icon: Moon },
  night: { next: 'daylight', icon: Sun },
}

export default function HomePage() {
  const { t } = useTranslation()
  const [light, setLight] = useState('daylight')
  const [paused, setPaused] = useState(false)
  const { next, icon: Light } = lighting[light]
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
        <button onClick={() => setLight(next)} aria-label={lightLabel} title={lightLabel}><Light size={19}/></button>
        <button className="pasture-motion" onClick={() => setPaused(!paused)} aria-label={t(paused ? 'publicSite.resume' : 'publicSite.pause')} title={t(paused ? 'publicSite.resume' : 'publicSite.pause')}><Motion size={15} fill="currentColor"/></button>
        <Link to="/farm-scene">{t('publicSite.scene')} <ArrowUpRight size={16}/></Link>
      </div>
    </section>
    <WorkspacePreview/>
  </div>
}
