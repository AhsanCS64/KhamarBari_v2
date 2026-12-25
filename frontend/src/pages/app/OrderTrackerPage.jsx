import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Activity, CalendarDays, CalendarPlus, Check, CircleHelp, Clock3, Package,
  PackageCheck, ShoppingBasket, TriangleAlert, RefreshCw,
} from 'lucide-react'
import { Field, Notice, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { apiFetch, queryString } from '@/lib/api'
import { canManageOrders, canPlanOutput, companyWide } from '@/lib/access'
import { SESSIONS } from '@/lib/productionTypes'
import { orderName, orderProducts } from '@/lib/orderOptions'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import packing from '@/assets/order-packing.webp'
import './OrderTrackerPage.css'

const day = 86400000
const asDay = value => Date.parse(value + 'T00:00:00Z') / day
const timestamp = date => asDay(date) * day
const statusOrder = { late: 0, unknown: 1, on_track: 2, ready: 3 }
const statusIcons = { all: Package, on_track: Activity, late: TriangleAlert, unknown: CircleHelp, ready: Check }
const filters = Object.keys(statusIcons)

function TrackerHeader({ today, actions }) {
  const { t, i18n } = useTranslation()
  const date = today && new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(timestamp(today))
  return <header className="tracker-hero">
    <picture className="tracker-hero-photo">
      <img src={packing} alt="" />
    </picture>
    <div className="tracker-hero-content">
      {date && <p className="tracker-hero-date"><CalendarDays size={15} aria-hidden="true" />
        {t('ops.today')} <span aria-hidden="true">·</span> <time dateTime={today}>{date}</time>
      </p>}
      <h1>{t('sidebar.tracker')}</h1>
      <p className="tracker-hero-description">{t('ops.trackerIntro')}</p>
      {actions && <div className="tracker-hero-actions">{actions}</div>}
    </div>
  </header>
}

function StatusFilters({ counts, filter, setFilter }) {
  const { t, i18n } = useTranslation()
  const numbers = new Intl.NumberFormat(i18n.language)
  return <div className="tracker-filters" role="group" aria-label={t('ops.status')}>
    {filters.map(status => {
      const Icon = statusIcons[status]
      return <button className="tracker-filter" type="button" key={status} data-status={status}
        aria-pressed={status === filter} onClick={() => setFilter(status)}>
        <span className="tracker-filter-icon"><Icon size={19} aria-hidden="true" /></span>
        <span className="tracker-filter-text">
          <span className="tracker-filter-count">{numbers.format(counts[status])}</span>
          <span>{t(status === 'all' ? 'ops.trackerAll' : 'ops.forecast_' + status)}</span>
        </span>
      </button>
    })}
  </div>
}

function readinessRange(rows, today) {
  const { first, last } = rows.reduce((range, row) => {
    const order = asDay(row.orderDate)
    const deadline = asDay(row.readyBy)
    const estimate = row.estimatedOn ? asDay(row.estimatedOn) : deadline
    return { first: Math.min(range.first, order, deadline, estimate), last: Math.max(range.last, order, deadline, estimate, asDay(row.deliveryDate)) }
  }, { first: today, last: today })
  const start = first - 1
  const end = Math.max(start + 7, last + 1)
  const ticks = Array.from({ length: 5 }, (_, i) => start + Math.round((end - start) * i / 4))
  return { start, end, ticks, position: date => ((date - start) / (end - start) * 100) + '%' }
}

function SourceName({ record }) {
  const { i18n } = useTranslation()
  const session = SESSIONS.find(entry => entry.id === record.session)
  return <span className="source-name">
    {[record.date, record.source, session?.[i18n.language === 'bn' ? 'labelBn' : 'label']].filter(Boolean).join(' · ')}
    <small> #{record.productionId.slice(-6).toUpperCase()}</small>
  </span>
}

function StockAssignment({ row, item, label, amount, busy }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [manual, setManual] = useState(false)
  const [inputs, setInputs] = useState({})
  const endpoint = '/orders/' + row.id + '/items/' + item.id
  const user = useAuthStore(s => s.user)
  const options = useQuery({
    queryKey: ['order-tracker', user.id, 'sources', row.id, item.id],
    queryFn: ({ signal }) => apiFetch(endpoint + '/sources', { signal }),
    enabled: open && manual,
    staleTime: 0,
    refetchOnWindowFocus: false,
  })
  const sources = options.data?.sources || []
  const changes = sources.map(({ productionId, assigned }) => ({
    productionId, previous: assigned, quantity: Number(inputs[productionId] ?? assigned),
  })).filter(change => change.previous !== change.quantity)
  const total = Number(changes.reduce((n, c) => n + c.quantity - c.previous, item.actual).toFixed(9))
  const available = item.actual + item.unassigned
  const maximum = available + 1e-9 >= item.quantity ? item.quantity : Number(available.toPrecision(14))
  const assignment = useMutation({
    mutationFn: quantity => apiFetch(endpoint + '/assignment', {
      method: 'PUT', body: JSON.stringify({ quantity, previous: item.actual, changes: manual ? changes : undefined }),
    }),
    onSuccess() {
      setOpen(false)
      for (const key of ['production-records', 'buyer-orders', 'sale-stock', 'daily-brief']) client.invalidateQueries({ queryKey: [key] })
    },
    onSettled() { return client.invalidateQueries({ queryKey: ['order-tracker'] }) },
  })
  const action = t(item.actual ? 'ops.adjustStock' : 'ops.assignStock')
  function changeOpen(next) {
    if (assignment.isPending) return
    if (next) {
      assignment.reset()
      setManual(false)
      setInputs({})
      setValue(String(item.actual || maximum))
    }
    setOpen(next)
  }
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      <Button size="sm" className="order-assign-button" variant={item.actual ? 'outline' : 'default'}
        disabled={busy || assignment.isPending || maximum <= 0}>
        <PackageCheck size={16} />{action}
      </Button>
    </DialogTrigger>
    <DialogContent className="stock-assignment">
      <DialogHeader>
        <DialogTitle>{action} · {label}</DialogTitle>
        <DialogDescription>{row.reference} · {row.buyer}</DialogDescription>
      </DialogHeader>
      <form onSubmit={event => { event.preventDefault(); assignment.mutate(manual ? total : Number(value)) }}>
        <dl>
          <div><dt>{t('ops.orderQuantity')}</dt><dd>{amount(item.quantity)}</dd></div>
          <div><dt>{t('ops.currentAssignment')}</dt><dd>{amount(item.actual)}</dd></div>
          <div><dt>{t('ops.freeStock')}</dt><dd>{amount(item.unassigned)}</dd></div>
        </dl>
        <div className="source-mode">
          <button type="button" aria-pressed={!manual} onClick={() => setManual(false)}>{t('ops.oldestFirst')}</button>
          <button type="button" aria-pressed={manual} onClick={() => setManual(true)}>{t('ops.pickSources')}</button>
        </div>
        {manual ? <>
          {options.isLoading && <p>{t('common.loading')}</p>}
          {options.isSuccess && !sources.length && <p>{t('ops.noSources')}</p>}
          <Notice error={options.error?.message} />
          {item.pooled > 0 && <p>{t('ops.pooledStock')} · {amount(item.pooled)}</p>}
          <div className="source-options">
            {sources.map(record => <label key={record.productionId}>
              <span><SourceName record={record} />
                <small>{t('ops.splitMax', { amount: amount(record.maximum) })}</small>
              </span>
              <Input type="number" min="0" max={record.maximum} step={item.product === 'egg' ? 1 : 'any'}
                placeholder="0" value={inputs[record.productionId] ?? (record.assigned || '')}
                onChange={event => setInputs({ ...inputs, [record.productionId]: event.target.value })} />
            </label>)}
          </div>
          <strong className={total > maximum ? 'text-red-800' : 'text-forest-800'}>
            {t('ops.assignmentTotal', { unit: item.unit })} · {amount(total)} / {amount(maximum)}
          </strong>
          {total > maximum && <p role="alert">{t('ops.excessSources')}</p>}
        </> : <>
        <Field label={t('ops.assignmentTotal', { unit: item.unit })}>
          <Input type="number" min={0} max={maximum} step={item.product === 'egg' ? 1 : 'any'}
            value={value} onChange={event => setValue(event.target.value)} required />
        </Field>
        <div className="assignment-presets">
          <button type="button" onClick={() => setValue(String(maximum))}>{t('ops.useMaximum', { amount: amount(maximum) })}</button>
          {item.actual > 0 && <button type="button" onClick={() => setValue('0')}>{t('ops.releaseAll')}</button>}
        </div>
        <p>{t('ops.assignmentHint')}</p>
        </>}
        <Notice error={assignment.error?.message} />
        <footer>
          <Button variant="outline" type="button" disabled={assignment.isPending} onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button disabled={assignment.isPending || (manual ? options.isFetching || options.isError || !changes.length || total > maximum : !value || Number(value) === item.actual)}>
            <PackageCheck size={16} />{t('ops.saveAssignment')}
          </Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>
}

function OrderQuantities({ row, canAssign, busy }) {
  const { t, i18n } = useTranslation()
  const numbers = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 })
  return <ul className="order-line-quantities">
    {row.items.map(item => {
      const label = orderName(t, item.product, item.cropName)
      const stock = t('ops.quantityAvailable', {
        actual: numbers.format(item.actual), required: numbers.format(item.quantity), unit: item.unit,
      })
      const amount = n => numbers.format(n) + ' ' + item.unit
      return <li className="order-quantity" key={item.id}>
        <div className="order-quantity-heading"><strong>{label}</strong><span>{stock}</span></div>
        <span className="order-quantity-meter" aria-hidden="true">
          <i style={{ width: item.actual / item.quantity * 100 + '%' }} />
        </span>
        {item.actual > 0 && <div className="order-sources">
          <strong>{t('ops.productionSources')}</strong>
          {item.sources?.map(record => <div key={record.productionId}>
            <SourceName record={record} /><strong>{amount(record.quantity)}</strong>
          </div>)}
          {item.pooled > 0 && <div><span>{t('ops.pooledStock')}</span><strong>{amount(item.pooled)}</strong></div>}
        </div>}
        {row.orderStatus !== 'ready' && <div className="order-assignment">
          <span>{t('ops.freeStock')} · <strong>{amount(item.unassigned)}</strong></span>
          {canAssign && <StockAssignment key={JSON.stringify([item.actual, item.sources])} row={row} item={item} label={label} amount={amount} busy={busy} />}
        </div>}
        {item.planned > 0 && <span>{t('ops.plannedAmount', { amount: amount(item.planned) })}</span>}
        {item.projected > 0 && <span>{t('ops.projectedAmount', { amount: amount(item.projected), rate: amount(item.rate) })}</span>}
        {item.batchEstimate && <span>{t('ops.fishBatchEstimate')}</span>}
        {item.estimatedOn && row.status !== 'ready' && <span>{t('ops.estimatedReady')} · {item.estimatedOn}</span>}
        {item.deadlineGap > 0 && item.estimatedOn && <b>{t('ops.deadlineGap', { amount: amount(item.deadlineGap) })}</b>}
        {item.missing > 0 && <b>{t('ops.uncovered', { amount: amount(item.missing) })}</b>}
      </li>
    })}
  </ul>
}

function Timeline({ rows, today, branches, onReady, onStart, busy }) {
  const { t, i18n } = useTranslation()
  const now = asDay(today)
  const { start, end, ticks, position } = readinessRange(rows, now)
  const crossesYear = new Date(start * day).getUTCFullYear() !== new Date(end * day).getUTCFullYear()
  const dates = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric', month: 'short', ...(crossesYear && { year: '2-digit' }), timeZone: 'UTC',
  })
  const branchNames = new Map(branches.map(branch => [branch.id, branch.name]))

  return <section className="order-timeline" aria-labelledby="tracker-timeline">
    <div className="order-timeline-toolbar">
      <h2 id="tracker-timeline">{t('ops.timeline')}</h2>
      <ul className="order-timeline-legend">
        <li><i className="order-legend-bar" aria-hidden="true" />{t('ops.estimatedReady')}</li>
        <li><i className="order-legend-deadline" aria-hidden="true" />{t('ops.readyBy')}</li>
        <li><i className="order-legend-today" aria-hidden="true" />{t('ops.today')}</li>
      </ul>
    </div>
    <div className="order-timeline-header" aria-hidden="true">
      <strong>{t('sidebar.orders')}</strong>
      <div className="order-axis" data-spans-years={crossesYear}>
        {ticks.map(tick => <span key={tick} style={{ left: position(tick) }}>{dates.format(tick * day)}</span>)}
      </div>
      <strong>{t('ops.status')}</strong>
    </div>
    {rows.map(row => {
      const StatusIcon = statusIcons[row.status]
      const dateLabel = t(row.status === 'ready' ? 'ops.readyOn' : 'ops.estimatedReady')
      const readyAllowed = onReady && row.orderStatus === 'in_production' && row.items.every(item => item.quantity === item.actual)
      return <article className="order-timeline-row" key={row.id} data-status={row.status}>
        <header className="order-row-heading">
          <p className="order-row-reference">{row.reference}</p>
          <h3>{row.buyer}</h3>
          <p className="order-row-branch">{branchNames.get(row.branchId)}</p>
          <p className="order-row-branch">{t('ops.order_' + row.orderStatus)}</p>
        </header>
        <div className="order-track" aria-hidden="true">
          {ticks.map(tick => <i className="order-axis-line" key={tick} style={{ left: position(tick) }} />)}
          {row.estimatedOn && <i className="order-forecast-bar" style={{
            left: position(asDay(row.orderDate)),
            right: `calc(100% - ${position(asDay(row.estimatedOn))})`,
          }} />}
          <i className="order-today" style={{ left: position(now) }} />
          <i className="order-deadline" style={{ left: position(asDay(row.readyBy)) }} />
        </div>
        <div className="order-forecast-summary">
          <strong className="order-status"><StatusIcon size={14} aria-hidden="true" />
            {t(row.status !== 'ready' && row.readyBy < today ? 'ops.pastDeadline' : 'ops.forecast_' + row.status)}
          </strong>
          <dl className="order-forecast-dates">
            <div><dt>{t('ops.readyBy')}</dt><dd><time dateTime={row.readyBy}>{dates.format(timestamp(row.readyBy))}</time></dd></div>
            {row.estimatedOn && <div><dt>{dateLabel}</dt><dd><time dateTime={row.estimatedOn}>{dates.format(timestamp(row.estimatedOn))}</time></dd></div>}
            <div><dt>{t('ops.deliveryDate')}</dt><dd><time dateTime={row.deliveryDate}>{dates.format(timestamp(row.deliveryDate))}</time></dd></div>
          </dl>
          {onStart && row.orderStatus === 'confirmed' && <Button size="sm" variant="outline" onClick={() => onStart(row.id)} disabled={busy}>{t('ops.action_start')}</Button>}
          {readyAllowed && <Button size="sm" variant="outline" onClick={() => onReady(row.id)} disabled={busy}>{t('ops.action_ready')}</Button>}
        </div>
        <OrderQuantities row={row} canAssign={Boolean(onReady)} busy={busy} />
      </article>
    })}
  </section>
}

function UpcomingOutput({ plans, branches, onRemove, busy }) {
  const { t, i18n } = useTranslation()
  const dates = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const numbers = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 })
  const branchNames = new Map(branches.map(branch => [branch.id, branch.name]))
  return <section className="tracker-panel" aria-labelledby="tracker-plans">
    <h2 id="tracker-plans">{t('ops.upcomingOutput')}</h2>
    <ul className="tracker-plans">
      {plans.map(plan => <li key={plan.id}>
        <span className="tracker-plan-icon"><CalendarDays size={19} aria-hidden="true" /></span>
        <div className="tracker-plan-product">
          <strong>{orderName(t, plan.product)}</strong>
          <p>{branchNames.get(plan.branchId)} · <time dateTime={plan.date}>{dates.format(timestamp(plan.date))}</time></p>
        </div>
        <strong className="tracker-plan-amount">{numbers.format(plan.quantity)} {orderProducts[plan.product]}</strong>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onRemove(plan.id)}>{t('common.delete')}</Button>
      </li>)}
    </ul>
  </section>
}

export default function OrderTrackerPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const orderId = params.get('order')
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const [filter, setFilter] = useState('all')
  const [history, setHistory] = useState(false)
  const [search, setSearch] = useState('')
  const [planning, setPlanning] = useState(false)
  const [product, setProduct] = useState('milk')
  const client = useQueryClient()
  const prefix = ['order-tracker', user.id]
  const source = useQuery({
    queryKey: [...prefix, branchId, history],
    queryFn: ({ signal }) => apiFetch('/orders/tracker' + queryString({ branchId, forecast: history ? 'history' : 'plans' }), { signal }),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: 60000,
  })
  const branches = source.data?.branches || []
  const action = useMutation({
    mutationFn: ({ url, body, method = 'POST' }) => apiFetch(url, { method, body: body && JSON.stringify(body) }),
    onSuccess() {
      setPlanning(false)
      client.invalidateQueries({ queryKey: prefix })
      client.invalidateQueries({ queryKey: ['production-records'] })
      client.invalidateQueries({ queryKey: ['buyer-orders'] })
      client.invalidateQueries({ queryKey: ['daily-brief'] })
    },
  })
  const term = search.trim().toLowerCase()
  const orders = (source.data?.orders || []).filter(row => orderId ? row.id === orderId : !term ||
    [row.reference, row.buyer, branches.find(b => b.id === row.branchId)?.name,
      ...row.items.map(item => orderName(t, item.product, item.cropName))]
      .some(value => value?.toLowerCase().includes(term)))
  const counts = { all: orders.length, on_track: 0, late: 0, unknown: 0, ready: 0 }
  for (const order of orders) counts[order.status]++
  const rows = orders.filter(row => orderId || filter === 'all' || row.status === filter)
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.readyBy.localeCompare(b.readyBy))
  const planningDate = source.data?.today
  const canPlan = canPlanOutput(user)
  const canManage = canManageOrders(user)

  function addPlan(event) {
    event.preventDefault()
    const input = Object.fromEntries(new FormData(event.currentTarget))
    action.mutate({
      url: '/orders/plans',
      body: { ...input, branchId: companyWide(user) ? input.branchId : user.branchId, quantity: Number(input.quantity) },
    })
  }

  return <div className="order-tracker">
    <TrackerHeader today={planningDate} actions={(canPlan || canManage) && <>
      {canPlan && <Button className="tracker-action-primary" disabled={!branches.length} aria-expanded={planning}
        onClick={() => setPlanning(!planning)}><CalendarPlus size={17} />{t('ops.planOutput')}</Button>}
      {canManage && <Button className="tracker-action-secondary" variant="outline" asChild>
        <Link to="/dashboard/orders"><ShoppingBasket size={17} />{t('sidebar.orders')}</Link>
      </Button>}
    </>} />
    <Notice error={source.error?.message || action.error?.message} />
    <section className="tracker-panel tracker-tools">
      {orderId ? <Button variant="outline" asChild><Link to="/dashboard/tracker">{t('dailyBrief.allOrders')}</Link></Button>
        : <Input type="search" aria-label={t('ops.searchTracker')} placeholder={t('ops.searchTracker')}
          value={search} onChange={event => setSearch(event.target.value)} />}
      <Button variant="outline" disabled={source.isFetching} onClick={() => source.refetch()}>
        <RefreshCw size={15} />{t('ops.refreshTracker')}
      </Button>
      <label><input type="checkbox" checked={history} onChange={event => { setHistory(event.target.checked); setFilter('all') }} />
        {t('ops.projectOutput')}</label>
      <p>{t(history ? 'ops.historyBasis' : 'ops.planBasis')}</p>
    </section>
    {planning && <section key={branchId} className="tracker-panel" aria-labelledby="tracker-plan-form">
      <h2 id="tracker-plan-form">{t('ops.planOutput')}</h2>
      <form onSubmit={addPlan} className="tracker-plan-form">
        {companyWide(user) && <Field label={t('ops.branch')}><select name="branchId" className={selectClass} required defaultValue={branchId === 'all' ? '' : branchId}>
          <option value="">{t('ops.chooseBranch')}</option>
          {branches.map(branch => <option value={branch.id} key={branch.id}>{branch.name}</option>)}
        </select></Field>}
        <Field label={t('ops.product')}><select name="product" className={selectClass} value={product} onChange={e => setProduct(e.target.value)}>
          {Object.keys(orderProducts).filter(key => key !== 'harvest').map(key => <option key={key} value={key}>{orderName(t, key)}</option>)}
        </select></Field>
        <Field label={t('ops.expectedDate')}><Input type="date" name="date" min={planningDate} defaultValue={planningDate} required /></Field>
        <Field label={t('ops.quantityUnit', { unit: orderProducts[product] })}><Input type="number" name="quantity" required
          min={product === 'egg' ? 1 : .001} step={product === 'egg' ? 1 : 'any'} /></Field>
        <div className="tracker-plan-controls">
          <Button disabled={action.isPending}>{t('common.save')}</Button>
          <Button type="button" variant="outline" onClick={() => setPlanning(false)}>{t('common.cancel')}</Button>
          <p>{t('ops.planNote')}</p>
        </div>
      </form>
    </section>}
    {source.isPending && <Notice>{t('common.loading')}</Notice>}
    {source.isSuccess && <>
      {!orderId && <StatusFilters counts={counts} filter={filter} setFilter={setFilter} />}
      <span className="sr-only" role="status">{t('ops.activeOrders', { count: rows.length })}</span>
      {rows.length === 0 ? <div className="tracker-empty">
        <Clock3 size={24} aria-hidden="true" />
        <p>{t(orderId ? 'dailyBrief.orderUnavailable' : term ? 'ops.noMatches' : 'ops.noForecasts')}</p>
        {!orderId && term && <Button variant="outline" onClick={() => setSearch('')}>{t('ops.clearSearch')}</Button>}
        {!orderId && filter !== 'all' && <Button variant="outline" onClick={() => setFilter('all')}>{t('ops.allStatuses')}</Button>}
      </div> : <Timeline rows={rows} today={source.data.today} branches={branches} busy={action.isPending}
        onStart={canManage ? id => action.mutate({ url: '/orders/' + id + '/actions', body: { action: 'start' } }) : null}
        onReady={canPlan ? id => action.mutate({ url: '/orders/' + id + '/actions', body: { action: 'ready' } }) : null} />}
      {canPlan && source.data.plans.length > 0 && <UpcomingOutput plans={source.data.plans} branches={branches} busy={action.isPending}
        onRemove={id => {
          if (window.confirm(t('ops.confirmRemovePlan'))) action.mutate({ url: '/orders/plans/' + id, method: 'DELETE' })
        }} />}
    </>}
  </div>
}
