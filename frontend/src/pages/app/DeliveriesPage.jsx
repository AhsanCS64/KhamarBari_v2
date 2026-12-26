import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, MapPin, PackageCheck, Play, RefreshCw, Search, Truck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/common/OperationsPage'
import { apiFetch, queryString } from '@/lib/api'
import { deliveryStage } from '@/lib/delivery'
import { farmDate } from '@/lib/farmDates'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import DeliveryTrip, { stages } from './DeliveryTrip'
import DeliveryMap from './DeliveryMap'
import { demoQueue, demoUpdate } from './deliveryDemo'
import './DeliveriesPage.css'

const icons = { ready: PackageCheck, road: Truck, arrived: MapPin, delivered: CheckCheck }

function Queue({ data, demo, selectedId, select, refresh, fetching }) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const branches = new Map(data.branches.map(b => [b.id, b]))
  const rows = data.orders.filter(row => !filter || deliveryStage(row) === filter).filter(row =>
    [row.buyer, row.reference, row.deliveryLocation, row.delivery?.driver, branches.get(row.branchId)?.name]
      .some(s => s?.toLowerCase().includes(search.toLowerCase().trim())))
  const selected = selectedId ? rows.find(row => row.id === selectedId) : rows[0]

  return <>
    <div className="trip-filters" role="group" aria-label={t('ops.status')}>
      {stages.map(stage => {
        const Icon = icons[stage]
        const count = data.orders.filter(row => deliveryStage(row) === stage).length
        return <button type="button" key={stage} data-stage={stage} aria-pressed={stage === filter}
          onClick={() => { setFilter(stage === filter ? '' : stage); select('') }}>
          <span><Icon size={19} /></span>{t('delivery.' + stage)}<strong>{count}</strong>
        </button>
      })}
    </div>
    <div className="trip-grid">
      <section className="trip-queue trip-panel">
        <div className="trip-queue-title">
          <h2>{t('delivery.queue')}</h2>
          {filter && <button className="trip-link" onClick={() => setFilter('')}>{t('ops.allStatuses')} <X size={13} /></button>}
          {!demo && <button disabled={fetching} onClick={refresh} aria-label={t('ops.refreshTracker')}><RefreshCw size={15} /></button>}
        </div>
        <label className="trip-search"><Search size={16} />
          <input type="search" placeholder={t('delivery.search')} aria-label={t('delivery.search')} value={search}
            onChange={e => { setSearch(e.target.value); select('') }} /></label>
        <div className="trip-list">
          {rows.map(row => {
            const stage = deliveryStage(row)
            const late = stage !== 'delivered' && row.deliveryDate < farmDate()
            return <button key={row.id} data-stage={stage} aria-pressed={row.id === selected?.id} onClick={() => select(row.id)}>
              <div><small>{row.reference}</small><span>{t('delivery.' + stage)}</span></div>
              <strong>{row.buyer}</strong>
              <p><MapPin size={13} />{row.deliveryLocation || t('delivery.pinNeeded')}</p>
              <div><small>{branches.get(row.branchId)?.name}</small><time data-late={late}>{late && t('delivery.late') + ' · '}{row.deliveryDate}</time></div>
            </button>
          })}
        </div>
        {!demo && <p className="trip-note">{t('delivery.scope')}</p>}
      </section>
      {selected ? <TripEditor key={selected.id} order={selected} branch={branches.get(selected.branchId)} demo={demo}
        afterUpdate={() => { setFilter(''); select(selected.id) }} />
        : <div className="trip-panel trip-empty"><DeliveryMap />
          <h2>{t(data.orders.length ? 'ops.noMatches' : 'delivery.empty')}</h2>
          {data.orders.length ? <Button variant="outline" onClick={() => { setFilter(''); setSearch(''); select('') }}>{t('ops.clearSearch')}</Button>
            : <><p>{t('delivery.emptyHelp')}</p><div>
              <Button asChild><Link to="/dashboard/tracker"><PackageCheck size={16} />{t('sidebar.tracker')}</Link></Button>
            </div></>}
        </div>}
    </div>
  </>
}

function TripEditor({ order, branch, demo, afterUpdate }) {
  const client = useQueryClient()
  const action = useMutation({
    mutationFn: async input => {
      if (demo) return demo(order, input)
      const fulfill = input.action === 'fulfill'
      return apiFetch('/orders/' + order.id + (fulfill ? '/actions' : '/delivery'), {
        method: fulfill ? 'POST' : 'PUT',
        body: JSON.stringify({ ...input, revision: order.delivery?.revision || 0 }),
      })
    },
    onSuccess: () => {
      afterUpdate()
      if (demo) return
      for (const key of ['buyer-orders', 'order-tracker', 'daily-brief', 'sales', 'sale-stock', 'production-records', 'dashboard']) {
        client.invalidateQueries({ queryKey: [key] })
      }
      return client.invalidateQueries({ queryKey: ['deliveries'] })
    },
    onError: err => { if (err.status === 409) client.invalidateQueries({ queryKey: ['deliveries'] }) },
  })
  return <DeliveryTrip key={order.delivery?.revision || 0} order={order} branch={branch} demo={Boolean(demo)}
    submit={action.mutate} busy={action.isPending} error={action.error?.message}
    saved={action.isSuccess && action.variables.action === 'plan'} />
}

export default function DeliveriesPage() {
  const { t } = useTranslation()
  const user = useAuthStore(s => s.user)
  const branchId = useAppStore(s => s.selectedBranchId)
  const [params, setParams] = useSearchParams()
  const [sample, setSample] = useState(null)
  const [sampleId, setSampleId] = useState('')
  const source = useQuery({
    queryKey: ['deliveries', user.id, branchId],
    queryFn: ({ signal }) => apiFetch('/orders/deliveries' + queryString({ branchId }), { signal }),
    enabled: !sample, refetchInterval: 30000, refetchOnWindowFocus: true,
  })
  function updateSample(order, input) {
    setSample(prev => prev && ({ ...prev, orders: prev.orders.map(row => row.id === order.id ? demoUpdate(row, input) : row) }))
  }
  function toggleDemo() {
    setSampleId('')
    setSample(sample ? null : demoQueue())
  }
  const data = sample || source.data
  const selectedId = sample ? sampleId : params.get('order')
  return <div className="deliveries">
    <header className="trip-hero">
      <div>
        <h1><Truck size={30} />{t('sidebar.deliveries')}</h1>
        <p>{t(sample ? 'delivery.demoHint' : 'delivery.intro')}</p>
      </div>
      <button onClick={toggleDemo}>{sample ? <X size={16} /> : <Play size={15} />}{t(sample ? 'delivery.exit' : 'delivery.try')}</button>
    </header>
    {!sample && source.isPending && <Notice>{t('common.loading')}</Notice>}
    {!sample && source.error && <Notice error={source.error.message} />}
    {selectedId && data && !data.orders.some(row => row.id === selectedId) && <Notice>{t('delivery.unavailable')}</Notice>}
    {data && <Queue key={sample ? 'demo' : branchId} data={data} demo={sample && updateSample}
      selectedId={selectedId} select={sample ? setSampleId : id => setParams(id ? { order: id } : {}, { replace: true })}
      refresh={() => source.refetch()} fetching={source.isFetching} />}
  </div>
}
