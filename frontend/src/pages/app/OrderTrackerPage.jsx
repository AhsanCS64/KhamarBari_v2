import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CalendarRange, ChartNoAxesColumnIncreasing } from 'lucide-react'
import OperationsPage, { Field, Notice, panelClass, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiFetch, queryString } from '@/lib/api'
import { canManageOrders, canPlanOutput, companyWide } from '@/lib/access'
import { orderName, orderProducts } from '@/lib/orderOptions'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import './OrderTrackerPage.css'

const day = 86400000
const asDay = value => Date.parse(value + 'T00:00:00Z') / day
const statusOrder = { late: 0, unknown: 1, on_track: 2, ready: 3 }

function Timeline({ rows, today, branches, onReady, busy }) {
  const { t, i18n } = useTranslation()
  const now = asDay(today)
  const dates = [now, ...rows.flatMap(row => [asDay(row.orderDate), asDay(row.readyBy), ...(row.estimatedOn ? [asDay(row.estimatedOn)] : [])])]
  const start = Math.min(...dates) - 1
  const end = Math.max(start + 7, Math.max(...dates) + 1)
  const ticks = Array.from({ length: 5 }, (_, i) => start + Math.round((end - start) * i / 4))
  const position = value => ((value - start) / (end - start) * 100) + '%'
  const dateText = value => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(value * day))
  const branchName = id => branches.find(branch => branch.id === id)?.name
  return <section className="order-timeline" aria-label={t('ops.timeline')}>
    <div className="order-timeline-legend">
      <span><i className="order-legend-bar" />{t('ops.estimatedReady')}</span>
      <span><i className="order-legend-deadline" />{t('ops.readyBy')}</span>
      <span><i className="order-legend-today" />{t('ops.today')}</span>
    </div>
    <div className="order-timeline-scroll" tabIndex={0} aria-label={t('ops.timeline')}>
      <div className="order-timeline-grid">
        <div className="order-timeline-header" aria-hidden="true">
          <strong>{t('sidebar.orders')}</strong>
          <div className="order-axis">
            {ticks.map(tick => <span key={tick} style={{ left: position(tick) }}>{dateText(tick)}</span>)}
          </div>
          <strong>{t('ops.status')}</strong>
        </div>
        {rows.map(row => <article className="order-timeline-row" key={row.id}>
          <div className="min-w-0">
            <small>{row.reference} · {branchName(row.branchId)}</small>
            <h2 className="break-words font-bold text-forest-900">{row.buyer}</h2>
          </div>
          <div className="order-track" data-status={row.status} aria-hidden="true">
            {ticks.map(tick => <i className="order-axis-line" key={tick} style={{ left: position(tick) }} />)}
            <i className="order-today" style={{ left: position(now) }} />
            {row.estimatedOn && <i className="order-forecast-bar" style={{
              left: position(asDay(row.orderDate)),
              right: `calc(100% - ${position(asDay(row.estimatedOn))})`,
            }} />}
            <i className="order-deadline" style={{ left: position(asDay(row.readyBy)) }} />
          </div>
          <div className="order-forecast-summary">
            <strong className="order-status" data-status={row.status}>{t('ops.forecast_' + row.status)}</strong>
            <small>{t('ops.readyBy')} {row.readyBy}</small>
            {row.estimatedOn && <small>{t('ops.estimatedReady')} {row.estimatedOn}</small>}
            {onReady && row.orderStatus === 'in_production' && row.items.every(item => item.quantity - item.actual <= 1e-9) &&
              <Button size="sm" variant="outline" onClick={() => onReady(row.id)} disabled={busy}>{t('ops.action_ready')}</Button>}
          </div>
          <ul className="order-line-quantities">{row.items.map((item, index) => <li key={index}>
            <strong>{orderName(t, item.product, item.cropName)}</strong>{' '}
            {t('ops.quantityAvailable', { actual: +item.actual.toFixed(3), required: item.quantity, unit: item.unit })}
            {!item.estimatedOn && row.status !== 'ready' && <span> · {t('ops.supplyNeeded')}</span>}
          </li>)}</ul>
        </article>)}
      </div>
    </div>
  </section>
}

export default function OrderTrackerPage() {
  const { t } = useTranslation()
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const [filter, setFilter] = useState('all')
  const [planning, setPlanning] = useState(false)
  const [product, setProduct] = useState('milk')
  const client = useQueryClient()
  const prefix = ['order-tracker', user.id]
  const source = useQuery({
    queryKey: [...prefix, branchId],
    queryFn: () => apiFetch('/orders/tracker' + queryString({ branchId })),
  })
  const branches = source.data?.branches || []
  const action = useMutation({
    mutationFn: ({ url, body, method = 'POST' }) => apiFetch(url, { method, body: body && JSON.stringify(body) }),
    onSuccess() {
      setPlanning(false)
      client.invalidateQueries({ queryKey: prefix })
      client.invalidateQueries({ queryKey: ['buyer-orders'] })
    },
  })
  const rows = (source.data?.orders || []).filter(row => filter === 'all' || row.status === filter)
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.readyBy.localeCompare(b.readyBy))
  const tomorrow = source.data?.today ? new Date((asDay(source.data.today) + 1) * day).toISOString().slice(0, 10) : undefined

  function addPlan(event) {
    event.preventDefault()
    const input = Object.fromEntries(new FormData(event.currentTarget))
    action.mutate({
      url: '/orders/plans',
      body: { ...input, branchId: user.branchId || input.branchId, quantity: Number(input.quantity) },
    })
  }

  return <OperationsPage title={t('sidebar.tracker')} description={t('ops.trackerIntro')} action={<div className="flex flex-wrap gap-2">
    {canManageOrders(user) && <Button variant="outline" asChild><Link to="/dashboard/orders">{t('sidebar.orders')}</Link></Button>}
    {canPlanOutput(user) && <Button disabled={!branches.length} onClick={() => setPlanning(!planning)}><CalendarRange size={18} />{t('ops.planOutput')}</Button>}
  </div>}>
    <Notice error={source.error?.message || action.error?.message} />
    {planning && <form onSubmit={addPlan} className={panelClass + ' grid gap-4 sm:grid-cols-2 lg:grid-cols-4'}>
      {companyWide(user) && <Field label={t('ops.branch')}><select name="branchId" className={selectClass} required defaultValue={branchId === 'all' ? '' : branchId}>
        <option value="">{t('ops.chooseBranch')}</option>
        {branches.map(branch => <option value={branch.id} key={branch.id}>{branch.name}</option>)}
      </select></Field>}
      <Field label={t('ops.product')}><select name="product" className={selectClass} value={product} onChange={e => setProduct(e.target.value)}>
        {Object.keys(orderProducts).filter(key => key !== 'harvest').map(key => <option key={key} value={key}>{orderName(t, key)}</option>)}
      </select></Field>
      <Field label={t('ops.expectedDate')}><Input type="date" name="date" min={tomorrow} defaultValue={tomorrow} required /></Field>
      <Field label={t('ops.quantityUnit', { unit: orderProducts[product] })}><Input type="number" name="quantity" required
        min={product === 'egg' ? 1 : .001} step={product === 'egg' ? 1 : 'any'} /></Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
        <Button disabled={action.isPending}>{t('common.save')}</Button>
        <Button type="button" variant="outline" onClick={() => setPlanning(false)}>{t('common.cancel')}</Button>
        <p className="w-full text-sm text-forest-700">{t('ops.planNote')}</p>
      </div>
    </form>}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <Field label={t('ops.status')}><select className={selectClass} value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">{t('ops.allStatuses')}</option>
        {Object.keys(statusOrder).map(status => <option key={status} value={status}>{t('ops.forecast_' + status)}</option>)}
      </select></Field>
      {source.isSuccess && <p className="flex items-center gap-2 text-sm text-forest-700"><ChartNoAxesColumnIncreasing size={18} />{t('ops.activeOrders', { count: rows.length })}</p>}
    </div>
    {source.isPending && <Notice>{t('common.loading')}</Notice>}
    {source.isSuccess && !rows.length && <Notice>{t('ops.noForecasts')}</Notice>}
    {rows.length > 0 && <Timeline rows={rows} today={source.data.today} branches={branches} busy={action.isPending}
      onReady={canPlanOutput(user) ? id => action.mutate({ url: '/orders/' + id + '/actions', body: { action: 'ready' } }) : null} />}
    {canPlanOutput(user) && source.data?.plans.length > 0 && <section className={panelClass}>
      <h2 className="mb-3 text-lg font-bold">{t('ops.upcomingOutput')}</h2>
      <ul className="divide-y divide-forest-100">{source.data.plans.map(plan => <li key={plan.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
        <span>{orderName(t, plan.product)} · {plan.quantity} {orderProducts[plan.product]} · {plan.date} · {branches.find(branch => branch.id === plan.branchId)?.name}</span>
        <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => {
          if (window.confirm(t('ops.confirmRemovePlan'))) action.mutate({ url: '/orders/plans/' + plan.id, method: 'DELETE' })
        }}>{t('common.delete')}</Button>
      </li>)}</ul>
    </section>}
  </OperationsPage>
}
