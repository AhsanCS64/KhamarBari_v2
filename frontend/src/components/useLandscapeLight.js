import { useEffect, useState } from 'react'
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import { landscapePhase } from '@/lib/landscapePhase'

const cycle = {
  sunrise: { next: 'daylight', icon: Sun },
  daylight: { next: 'sunset', icon: Sunset },
  sunset: { next: 'night', icon: Moon },
  night: { next: 'sunrise', icon: Sunrise },
}

export function useLandscapeLight() {
  const [automatic, setAutomatic] = useState(() => landscapePhase().light)
  const [preview, setPreview] = useState(null)
  useEffect(() => {
    let timer
    function sync() {
      clearTimeout(timer)
      const { light, until } = landscapePhase()
      setAutomatic(light)
      setPreview(null)
      timer = setTimeout(sync, Math.max(1, until.getTime() - Date.now()))
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  useEffect(() => {
    if (!preview) return
    const timer = setTimeout(() => setPreview(null), 30_000)
    return () => clearTimeout(timer)
  }, [preview])

  const light = preview ?? automatic
  const { next, icon: Light } = cycle[light]
  return { light, Light, next, previewNext: () => setPreview(next === automatic ? null : next) }
}
