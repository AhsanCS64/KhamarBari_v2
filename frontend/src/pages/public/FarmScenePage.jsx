import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Moon, Sun, Sunrise, Wheat } from 'lucide-react'
import HomeLandscape from '@/components/home/HomeLandscape'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import './FarmScenePage.css'

const Pasture = lazy(() => import('@/components/home/AnimatedPastureScene'))
const lightOptions = [
  { mood: 'morning', light: 'sunrise', icon: Sunrise },
  { mood: 'meadow', light: 'daylight', icon: Sun },
  { mood: 'harvest', light: 'sunset', icon: Wheat },
  { mood: 'dusk', light: 'night', icon: Moon },
]

export default function FarmScenePage() {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const [mood, setMood] = useState('morning')
  const [still, setStill] = useState(false)
  const [pastureOpen, setPastureOpen] = useState(false)
  const staticLandscape = still || pastureOpen || prefersReducedMotion

  return (
    <section className="farm-gallery" aria-labelledby="landscape-heading">
      <div className="farm-gallery-inner">
        <header className="farm-gallery-header">
          <h1 id="landscape-heading">{t('publicSite.landscapeTitle')}</h1>
          <Dialog open={pastureOpen} onOpenChange={setPastureOpen}>
            <DialogTrigger className="gallery-pasture">{t('publicSite.visitPasture')} <ArrowUpRight size={17} /></DialogTrigger>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>{t('home.scene.livingPasture')}</DialogTitle>
                <DialogDescription>{t('publicSite.sceneIntro')}</DialogDescription>
              </DialogHeader>
              <Suspense fallback={<p role="status">{t('common.loading')}</p>}><Pasture mood={mood} /></Suspense>
            </DialogContent>
          </Dialog>
        </header>
        <div className="gallery-frame">
          <div className="gallery-landscape" role="img" aria-label={t('publicSite.landscapeDescription')}
            data-light={lightOptions.find(option => option.mood === mood).light} data-paused={staticLandscape}>
            <HomeLandscape />
          </div>
          <div className="gallery-controls">
            <div className="gallery-light" role="group" aria-label={t('home.mood.atmosphere')}>
              {lightOptions.map(({ mood: option, icon: Icon }) => (
                <button type="button" key={option} onClick={() => setMood(option)} aria-pressed={option === mood}>
                  <Icon size={17} aria-hidden="true" />{t('home.mood.' + option)}
                </button>
              ))}
            </div>
            {!prefersReducedMotion && <label className="gallery-still">
              <input type="checkbox" checked={still} onChange={(event) => setStill(event.target.checked)} />
              {t('publicSite.stillView')}
            </label>}
          </div>
        </div>
      </div>
    </section>
  )
}
