import { useState } from 'react'
import { useLandscapeLight } from '@/components/useLandscapeLight'
import { useTranslation } from 'react-i18next'
import { Pause, Play } from 'lucide-react'
import estateLg from '@/assets/dashboard-estate.webp'
import estateSm from '@/assets/dashboard-estate-sm.webp'
import './FarmLandscape.css'

export default function FarmLandscape() {
  const { t } = useTranslation()
  const { light, Light, next, previewNext } = useLandscapeLight()
  const [paused, setPaused] = useState(false)
  const Motion = paused ? Play : Pause
  const lightLabel = t('publicSite.' + next)
  const motionLabel = t(paused ? 'publicSite.resume' : 'publicSite.pause')

  return (
    <div className="farm-scene" data-light={light} data-paused={paused}>
      <img
        src={estateLg}
        srcSet={`${estateSm} 800w, ${estateLg} 1920w`}
        sizes="(max-width: 710px) 100vw, (max-width: 1120px) 65vw, min(74vw, 1070px)"
        alt=""
      />
      <div className="farm-scene-controls">
        <button type="button" onClick={previewNext} aria-label={lightLabel} title={lightLabel}>
          <Light size={17} />
        </button>
        <button type="button" onClick={() => setPaused(!paused)} aria-label={motionLabel} title={motionLabel}>
          <Motion size={13} fill="currentColor" />
        </button>
      </div>
    </div>
  )
}
