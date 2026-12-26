import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, Clock3, MapPin, Navigation, Phone, Route, Save, Send, Truck, Undo2, UserRound } from 'lucide-react'
import L from 'leaflet'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/common/OperationsPage'
import { orderName } from '@/lib/orderOptions'
import { FARM_TIME_ZONE } from '@/lib/farmDates'
import { coordinates, deliveryStage, directions, parsePin, roadPreview, routeKey } from '@/lib/delivery'
import districts from '@/lib/districtCenters.json'
import sampleRoute from '@/lib/sampleRoute.json'
import DeliveryMap from './DeliveryMap'
import { sampleKey, samplePosition } from './deliveryDemo'

export const stages = ['ready', 'road', 'arrived', 'delivered']

function districtFor(text) {
  return districts.find(d => text?.toLowerCase().includes(d.en.toLowerCase()) || text?.includes(d.bn))
}

function contact(text) {
  return /^[+0-9 ()-]{6,25}$/.test(text) ? <a className="trip-contact" href={'tel:' + text.replace(/[^+0-9]/g, '')}>
    <Phone size={13} />{text}</a> : text
}

function Timeline({ order }) {
  const { t, i18n } = useTranslation()
  const trip = order.delivery
  const times = [order.readyOn, trip?.dispatchedAt, trip?.arrivedAt, trip?.deliveredAt]
  const current = stages.indexOf(deliveryStage(order))
  return <ol className="trip-timeline">
    {stages.map((stage, i) => <li key={stage} data-done={i <= current} aria-current={current === i ? 'step' : undefined}>
      <span>{i <= current ? <Check size={13} /> : i + 1}</span>
      <div>{t('delivery.' + stage)}
        {times[i] && <time dateTime={times[i]}>{new Date(times[i]).toLocaleString(i18n.language, {
          timeZone: FARM_TIME_ZONE, month: 'short', day: 'numeric', ...(i && { hour: 'numeric', minute: '2-digit' }),
        })}</time>}
      </div>
    </li>)}
  </ol>
}

export default function DeliveryTrip({ order, branch, demo, submit, busy, error, saved }) {
  const { t, i18n } = useTranslation()
  const stage = deliveryStage(order)
  const editing = stage === 'ready'
  const trip = order.delivery || {}
  const [stops, setStops] = useState(() => ({
    pickup: coordinates(trip.pickup || parsePin(branch?.location)),
    dropoff: coordinates(trip.dropoff || parsePin(order.deliveryLocation)),
  }))
  const [picking, setPicking] = useState(stops.pickup ? 'dropoff' : 'pickup')
  const [focus, setFocus] = useState(() => !stops.pickup && !stops.dropoff && districtFor(branch?.location))
  const [minutes, setMinutes] = useState(trip.minutes || '')
  const [edited, setEdited] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const pickup = useMemo(() => parsePin(stops.pickup), [stops.pickup])
  const dropoff = useMemo(() => parsePin(stops.dropoff), [stops.dropoff])
  const valid = pickup && dropoff && coordinates(pickup) !== coordinates(dropoff)
  const key = valid ? routeKey(pickup, dropoff) : ''
  const preview = useQuery({
    queryKey: ['road-preview', key], enabled: false, retry: false, staleTime: Infinity,
    queryFn: ({ signal }) => roadPreview(key, AbortSignal.any([signal, AbortSignal.timeout(12000)])),
  })
  const sample = demo && key === sampleKey
  const route = sample ? sampleRoute : preview.data
  const km = route?.km ?? (valid && L.latLng(pickup).distanceTo(dropoff) / 1000)
  const formatTime = value => new Date(value).toLocaleString(i18n.language, { timeZone: FARM_TIME_ZONE, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const eta = Date.parse(trip.dispatchedAt) + trip.minutes * 60000
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const position = stage === 'road' ? trip.lastPosition : null

  const pick = useCallback((kind, pin) => {
    setEdited(true)
    setStops(old => ({ ...old, [kind]: coordinates(pin) }))
    if (kind === 'pickup' && !dropoff) setPicking('dropoff')
  }, [dropoff])

  function choose(kind) {
    setPicking(kind)
    const point = parsePin(stops[kind]) || districtFor(kind === 'pickup' ? branch?.location : order.deliveryLocation)
    if (point) setFocus({ lat: point.lat, lng: point.lng })
  }

  function save(e) {
    e.preventDefault()
    if (!valid) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    submit({ action: e.nativeEvent.submitter?.value || 'plan', plan: { ...data, minutes: Number(minutes), pickup, dropoff } })
  }

  function reportPosition() {
    if (demo) return submit({ action: 'position', position: sample ? samplePosition : {
      lat: (pickup.lat + dropoff.lat) / 2, lng: (pickup.lng + dropoff.lng) / 2,
    } })
    if (!window.confirm(t('delivery.gpsConsent'))) return
    setLocationError('')
    function failed() { setLocating(false); setLocationError(t('delivery.gpsError')) }
    if (!navigator.geolocation) return failed()
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (!active.current) return
      setLocating(false)
      submit({ action: 'position', position: { lat: coords.latitude, lng: coords.longitude } })
    }, failed, { timeout: 12000, enableHighAccuracy: true })
  }

  return <section className="trip-detail trip-panel">
    <div className="trip-summary">
      <div>
        <small>{order.reference} · {t('ops.deliveryDate')} {order.deliveryDate}</small>
        <h2>{order.buyer}</h2>
        <p>{order.items.map(item => orderName(t, item.product, item.cropName) + ' × ' + item.quantity + ' ' + item.unit).join(' · ')}</p>
      </div>
      {contact(order.buyerContact)}
      {valid && <a href={directions(pickup, dropoff)} target="_blank" rel="noreferrer" className="trip-directions">
        <Navigation size={15} />{t('delivery.directions')}</a>}
    </div>
    <Timeline order={order} />
    <DeliveryMap {...{ pickup, dropoff, position, route, focus }} picking={editing && picking} onPick={pick}>
      <div className="trip-map-caption">
        {valid ? <><Route size={16} /><strong>{km.toLocaleString(i18n.language, { maximumFractionDigits: 2 })} {t('delivery.km')}</strong>
          {route ? t('delivery.drive', { minutes: route.minutes }) : t('delivery.direct')}</>
          : <><MapPin size={16} />{t('delivery.tap', { stop: t('delivery.' + picking) })}</>}
      </div>
    </DeliveryMap>
    <div className="trip-info">
      <div className="trip-stops">
        {['pickup', 'dropoff'].map(kind => <div key={kind} data-active={editing && picking === kind}>
          <button type="button" disabled={!editing} onClick={() => choose(kind)} aria-pressed={editing && picking === kind}>
            <span>{kind === 'pickup' ? 'A' : 'B'}</span>
            <div><small>{t('delivery.' + kind)}</small>
              <strong>{kind === 'pickup' ? [branch?.name, branch?.location].filter(Boolean).join(' · ') : order.deliveryLocation || order.buyer}</strong>
            </div>
          </button>
          {editing && <input aria-label={t('delivery.' + kind) + ' · ' + t('delivery.coords')} placeholder={t('delivery.coords')}
            onFocus={() => setPicking(kind)} value={stops[kind]} onChange={e => { setEdited(true); setStops({ ...stops, [kind]: e.target.value }) }} />}
        </div>)}
      </div>
      {editing && <div className="trip-guide">
        <select aria-label={t('delivery.district')} value="" onChange={e => setFocus({ ...districts[Number(e.target.value)] })}>
          <option value="" disabled>{t('delivery.district')}</option>
          {districts.map((district, i) => <option key={district.en} value={i}>{district[i18n.language] || district.en}</option>)}
        </select>
        <p>{t('delivery.pinGuide', { stop: t('delivery.' + picking) })}</p>
      </div>}
      {valid && !route && <div className="trip-guide">
        <Button type="button" variant="outline" size="sm" disabled={preview.isFetching} onClick={() => preview.refetch()}>
          <Route size={15} />{t(preview.isFetching ? 'common.loading' : 'delivery.preview')}</Button>
        <p>{t(preview.isError ? 'delivery.routeError' : 'delivery.consent')}</p>
      </div>}
      {editing ? <form onSubmit={save} onChange={() => setEdited(true)}>
        <div className="trip-fields">
          <label>{t('delivery.driver')}<input name="driver" required maxLength={80} defaultValue={trip.driver} pattern=".*\S.*" /></label>
          <label>{t('delivery.vehicle')}<input name="vehicle" required maxLength={80} defaultValue={trip.vehicle} pattern=".*\S.*" /></label>
          <label>{t('delivery.phone')}<input name="phone" type="tel" maxLength={25} defaultValue={trip.phone} pattern="[+0-9 \(\)\-]*" /></label>
          <label>{t('delivery.minutes')}<input type="number" min="1" max="4320" required value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
        </div>
        <div className="trip-actions">
          {valid && route && <button className="trip-link" type="button" onClick={() => { setEdited(true); setMinutes(route.minutes) }}>
            <Clock3 size={14} />{t('delivery.use', { minutes: route.minutes })}</button>}
          <Button variant="outline" value="plan" disabled={!valid || busy}><Save size={15} />{t('delivery.save')}</Button>
          <Button value="dispatch" disabled={!valid || busy}><Send size={15} />{t('delivery.dispatch')}</Button>
        </div>
      </form> : <>
        <div className="trip-crew">
          <span><UserRound size={16} />{trip.driver}</span>{contact(trip.phone)}
          <span><Truck size={16} />{trip.vehicle}</span>
          {stage === 'road' && <strong><Clock3 size={15} />{t('delivery.eta')} {new Date(eta).toLocaleString(i18n.language, {
            timeZone: FARM_TIME_ZONE, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
          })}</strong>}
        </div>
        {stage === 'road' && <p>{position ? t('delivery.reported', { time: formatTime(trip.positionAt) }) : t('delivery.noPosition')}</p>}
        {stage !== 'delivered' && <div className="trip-actions">
          <button type="button" className="trip-link" disabled={busy || locating}
            onClick={() => window.confirm(t('delivery.returnConfirm')) && submit({ action: 'return' })}>
            <Undo2 size={15} />{t('delivery.return')}</button>
          {stage === 'road' ? <>
            <Button variant="outline" disabled={busy || locating} onClick={reportPosition}>
              <MapPin size={15} />{t(locating ? 'common.loading' : demo ? 'delivery.simulate' : 'delivery.report')}</Button>
            <Button disabled={busy || locating} onClick={() => submit({ action: 'arrive' })}>{t('delivery.arrive')}</Button>
          </> : <Button disabled={busy} onClick={() => (demo || window.confirm(t('ops.confirmFulfillment'))) && submit({ action: 'fulfill' })}>
            <Check size={16} />{t('delivery.complete')}</Button>}
        </div>}
      </>}
      {saved && !edited && <Notice>{t('delivery.saved')}</Notice>}
      <Notice error={error || locationError} />
    </div>
  </section>
}
