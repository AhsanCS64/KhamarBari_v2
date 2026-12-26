import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocateFixed, Maximize, Minimize } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const center = [23.77, 90.37]
function marker(group, pin, kind, title, change) {
  const icon = L.divIcon({
    className: 'trip-pin trip-' + kind, iconSize: [34, 34], iconAnchor: [17, 17],
    html: '<span>' + ({ pickup: 'A', dropoff: 'B', position: '●' })[kind] + '</span>',
  })
  const point = L.marker(pin, { icon, title, draggable: Boolean(change), riseOnHover: true }).addTo(group)
  point.bindTooltip(title, { direction: 'top', offset: [0, -18] })
  if (change) point.on('dragend', () => change(kind, point.getLatLng()))
}

export default function DeliveryMap({ pickup, dropoff, position, route, picking, onPick, focus, children }) {
  const { t } = useTranslation()
  const element = useRef(null)
  const map = useRef(null)
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)

  function fit() {
    map.current.invalidateSize({ pan: false })
    const points = [pickup, dropoff, position].filter(Boolean)
    if (points.length) map.current.fitBounds([...(route?.line || []), ...points], { paddingTopLeft: [40, 68], paddingBottomRight: [49, 33], maxZoom: 15, animate: false })
    else map.current.setView(center, 7)
  }

  useEffect(() => {
    const view = L.map(element.current, { zoomControl: false, scrollWheelZoom: false, attributionControl: false })
    map.current = view
    L.control.zoom({ position: 'bottomright' }).addTo(view)
    L.control.attribution({ prefix: false, position: 'bottomleft' }).addTo(view)
    let loaded = false
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).on('tileload', () => { loaded = true; setFailed(false) })
      .on('tileerror', () => { if (!loaded) setFailed(true) }).addTo(view)
    const observer = new ResizeObserver(() => view.invalidateSize({ animate: false }))
    observer.observe(element.current)
    return () => { observer.disconnect(); view.remove() }
  }, [])

  useEffect(() => {
    const view = map.current
    const group = L.layerGroup().addTo(view)
    if (pickup && dropoff) {
      const path = route?.line || [pickup, dropoff]
      L.polyline(path, { weight: 9, color: '#fff', opacity: .88 }).addTo(group)
      L.polyline(path, { weight: 5, color: '#08715a', dashArray: route ? null : '7 10', className: 'trip-path' }).addTo(group)
    }
    const change = picking ? onPick : null
    if (pickup) marker(group, pickup, 'pickup', t('delivery.pickup'), change)
    if (dropoff) marker(group, dropoff, 'dropoff', t('delivery.dropoff'), change)
    if (position) marker(group, position, 'position', t('delivery.last'), null)
    function click(e) { if (picking) onPick(picking, e.latlng.wrap()) }
    view.on('click', click)
    return () => { view.off('click', click); group.remove() }
  }, [pickup, dropoff, route, position, picking, onPick, t])

  // Avoid moving the map under the pointer after each edit.
  useEffect(() => { fit() }, [route, expanded, position, Boolean(pickup && dropoff)])
  useEffect(() => { if (focus) map.current.setView(focus, 12) }, [focus])
  useEffect(() => {
    if (!expanded) return
    function key(e) { if (e.key === 'Escape') setExpanded(false) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [expanded])

  return <div className="trip-map" data-expanded={expanded}>
    <div className="trip-canvas" ref={element} data-picking={Boolean(picking)} aria-label={t('delivery.map')} />
    <div className="trip-map-tools">
      <button type="button" onClick={fit} title={t('delivery.fit')} aria-label={t('delivery.fit')}><LocateFixed size={18} /></button>
      <button type="button" onClick={() => setExpanded(!expanded)} aria-label={t('delivery.expand')} aria-pressed={expanded}>
        {expanded ? <Minimize size={18} /> : <Maximize size={18} />}
      </button>
    </div>
    {failed && <span className="trip-map-fail">{t('delivery.offline')}</span>}
    {children}
  </div>
}
