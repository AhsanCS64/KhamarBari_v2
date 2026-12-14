import { lazy, Suspense, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity, ArrowRight, ArrowUpRight, Beef, Bell, CalendarDays, ChartNoAxesCombined, CheckCheck,
  ChevronDown, ChevronRight, CircleAlert, Clock3, Egg, HeartPulse, Milk, Package,
  Plus, Receipt, RefreshCw, ShoppingBasket, Sprout, Users, Wallet, Warehouse, Zap,
} from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import FinancePanel from '@/components/dashboard/FinancePanel'
import DailyBrief from '@/components/dashboard/DailyBrief'
import { AskChashi } from '@/components/chatbot/ChatLauncher'
import { getDashboardSummary } from '@/services/dashboardService'
import { FARM_TIME_ZONE, farmDate } from '@/lib/farmDates'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import fieldSmall from '@/assets/farm-fields-640.webp'
import fieldWide from '@/assets/farm-fields-1280.webp'
import fieldAvifSmall from '@/assets/farm-fields-640.avif'
import fieldAvifWide from '@/assets/farm-fields-1280.avif'
import './DashboardPage.css'

const forms = {
  production: lazy(() => import('@/components/production/ProductionDialog')),
  sale: lazy(() => import('@/components/sales/SaleDialog')),
  expense: lazy(() => import('@/components/expenses/ExpenseDialog')),
}
const records = {
  animal: { path: 'animals', icon: Beef }, crop: { path: 'crops', icon: Sprout }, production: { path: 'production', icon: Milk },
  sale: { path: 'sales', icon: ShoppingBasket }, expense: { path: 'expenses', icon: Receipt },
}
const alertLinks = { enclosure: 'animals', animal: 'animals', stock: 'inventory', bill: 'utilities' }
const healthColors = { healthy: '#607c41', watch: '#e0ad53', affected: '#b96550' }

function Metric({ icon: Icon, tone, label, value, unit, period, path }) {
  return (
    <Link className={'farm-metric ' + tone} to={'/dashboard/' + path}>
      <div className="farm-metric-top"><span className="farm-metric-icon"><Icon size={20} strokeWidth={1.7} /></span><ArrowUpRight size={15} aria-hidden="true" /></div>
      <h3>{label}</h3>
      <p><strong>{value}</strong>{unit && <span>{unit}</span>}</p>
      <small>{period}</small>
    </Link>
  )
}

function HealthPanel({ health, total, format }) {
  const { t } = useTranslation()
  const pct = (count) => total ? (count / total) * 100 : 0
  const healthy = pct(health.healthy)
  const watched = healthy + pct(health.watch)
  const fill = total ? `conic-gradient(${healthColors.healthy} 0 ${healthy}%, ${healthColors.watch} ${healthy}% ${watched}%, ${healthColors.affected} ${watched}% 100%)` : '#e4e8de'
  return (
    <section className="farm-panel farm-health">
      <div className="farm-panel-head"><h2>{t('overview.health')}</h2><HeartPulse size={19} aria-hidden="true" /></div>
      <div className="farm-health-body">
        <div className="farm-ring" style={{ background: fill }}>
          <div><strong>{total ? format(healthy, 0) + '%' : '—'}</strong><span>{t('overview.healthy')}</span></div>
        </div>
        <dl className="farm-health-list">{Object.entries(healthColors).map(([key, color]) => (
          <div key={key}><dt><i className="farm-dot" style={{ background: color }} />{t('overview.' + key)}</dt><dd>{format(health[key])}</dd></div>
        ))}</dl>
      </div>
      <Link to="/dashboard/animals" className="farm-panel-link">{t('overview.viewLivestock')}<ArrowRight size={15} /></Link>
    </section>
  )
}

function RecordMenu({ openForm, t }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><button className="farm-primary-action" type="button"><Plus size={16} />{t('overview.addRecord')}<ChevronDown size={14} /></button></DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {Object.entries(records).map(([type, { icon: Icon, path }]) => !forms[type] ? (
          <DropdownMenuItem key={type} asChild><Link to={'/dashboard/' + path}><Icon size={16} />{t('overview.actions.' + type)}</Link></DropdownMenuItem>
        ) : (
          <DropdownMenuItem key={type} onSelect={() => openForm(type)}><Icon size={16} />{t('overview.actions.' + type)}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ActivityPanel({ activity, locale, t }) {
  const date = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  return (
    <section className="farm-panel">
      <div className="farm-panel-head"><h2>{t('overview.activity')}</h2><Activity size={18} aria-hidden="true" /></div>
      {activity.length ? <ul className="farm-row-list">{activity.map((r) => {
        const { icon: Icon, path } = records[r.type]
        return <li key={r.type + r.id}><Link to={'/dashboard/' + path + (r.cropCycleId ? '/' + r.cropCycleId : '')}>
          <span className={'farm-row-icon ' + r.type}><Icon size={17} /></span>
          <div><strong>{t('overview.events.' + r.type)}</strong><small>{r.type === 'production' ? t('overview.products.' + r.label, { defaultValue: r.label }) : r.label}</small></div>
          <time dateTime={r.createdAt}>{date.format(new Date(r.createdAt))}</time>
        </Link></li>
      })}</ul> : <div className="farm-empty"><Clock3 size={23} /><p>{t('overview.noActivity')}</p></div>}
    </section>
  )
}

function OverviewDetails({ data, t, locale, format }) {
  const utilization = data.capacity ? Math.round(data.occupied * 100 / data.capacity) : 0
  return (
    <div className="farm-detail-grid">
      <ActivityPanel activity={data.activity} locale={locale} t={t} />
      <div className="farm-side-stack">
        <section className="farm-panel">
          <div className="farm-panel-head"><h2>{t('overview.attention')}</h2><span className="farm-count"><Bell size={13} />{format(data.alertCount)}</span></div>
          {data.alerts.length ? <ul className="farm-row-list">{data.alerts.map((r) => {
            const Icon = r.kind === 'stock' ? Package : r.kind === 'bill' ? Zap : HeartPulse
            return <li key={r.kind + r.id}><Link to={'/dashboard/' + alertLinks[r.kind]}>
              <span className={'farm-row-icon ' + r.severity}><Icon size={17} /></span>
              <div><strong>{r.label}</strong><small>{t('overview.alerts.' + r.kind, { n: format(r.count || 0), quantity: format(r.quantity || 0), unit: r.unit, minimum: format(r.minimum || 0) })}</small></div>
              <ChevronRight size={15} className="farm-row-arrow" />
            </Link></li>
          })}</ul> : <div className="farm-empty"><CheckCheck size={23} /><p>{t('overview.noAlerts')}</p></div>}
          {data.alertCount > data.alerts.length && <p className="farm-alert-note">{t('overview.alertLimit', { n: format(data.alerts.length), total: format(data.alertCount) })}</p>}
        </section>
        <section className="farm-panel">
          <div className="farm-panel-head"><h2>{t('overview.operations')}</h2></div>
          <ul className="farm-operations">
            <li><Link to="/dashboard/animals"><Warehouse size={16} /><span>{t('overview.occupancy')}</span><b>{format(data.occupied)} / {format(data.capacity)} · {format(utilization)}%</b></Link></li>
            <li><Link to="/dashboard/workers"><Users size={16} /><span>{t('overview.workers')}</span><b>{format(data.activeWorkers)}</b></Link></li>
            <li><Link to="/dashboard/inventory"><Package size={16} /><span>{t('overview.inventory')}</span><b>{format(data.inventoryItems)}</b></Link></li>
            <li><Link to="/dashboard/inventory"><CircleAlert size={16} /><span>{t('overview.lowStock')}</span><b>{format(data.lowStock)}</b></Link></li>
          </ul>
        </section>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const user = useAuthStore((s) => s.user)
  const branchId = useAppStore((s) => s.selectedBranchId)
  const farmId = farm?.id || farm?._id
  const queryClient = useQueryClient()
  const scopeKey = ['dashboard', farmId, user?.id || user?._id]
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: [...scopeKey, branchId],
    queryFn: ({ signal }) => getDashboardSummary(branchId, signal),
    enabled: Boolean(farmId),
  })
  const [form, openForm] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const requested = location.state?.chashiRecord
  const fromChat = Object.hasOwn(forms, requested) && ['owner', 'admin', 'manager'].includes(user?.role)
  const Form = forms[fromChat ? requested : form]
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-BD'
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const format = (n, digits) => numbers.format(digits === 0 ? Math.round(n) : n)
  const money = (n) => (n < 0 ? '−৳' : '৳') + format(Math.abs(n))
  const total = data && Object.values(data.health).reduce((sum, n) => sum + n, 0)
  const revenue = data && data.finance.reduce((sum, r) => sum + r.income, 0)
  const updated = data && new Date(data.asOf)
  const date = updated || new Date()
  const firstName = user?.name?.trim().split(/\s+/)[0]
  return (
    <article className="farm-dashboard">
      <header className="farm-hero">
        <picture>
          <source type="image/avif" media="(max-width: 767px)" srcSet={fieldAvifSmall} />
          <source type="image/avif" srcSet={fieldAvifWide} />
          <source media="(max-width: 767px)" srcSet={fieldSmall} />
          <img src={fieldWide} alt="" width="1280" height="427" fetchpriority="high" />
        </picture>
        <div className="farm-hero-content">
          <p className="farm-date"><CalendarDays size={14} />{date.toLocaleDateString(locale, { timeZone: FARM_TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
          <h1>{t('overview.title')}</h1>
          <p className="farm-intro">{firstName ? t('overview.greeting', { name: firstName }) : t('dashboard.subtitle')}</p>
          <div className="farm-hero-actions">
            {['owner', 'admin', 'manager'].includes(user?.role) && <RecordMenu openForm={openForm} t={t} />}
            <Link to="/dashboard/reports" className="farm-reports-action"><ChartNoAxesCombined size={16} />{t('overview.reports')}<ArrowUpRight size={14} /></Link>
            <AskChashi />
          </div>
        </div>
      </header>

      <DailyBrief />

      <div className="farm-section-head">
        <h2>{t('overview.snapshot')}</h2>
        {updated && <div className="farm-update"><span>{t('overview.updated', { time: updated.toLocaleTimeString(locale, { timeZone: FARM_TIME_ZONE, hour: 'numeric', minute: '2-digit' }) })}</span>
          <button type="button" aria-label={t('overview.refresh')} title={t('overview.refresh')} onClick={() => refetch()} disabled={isFetching}><RefreshCw size={14} /></button></div>}
      </div>
      {(!farmId || error) && <div className="farm-error" role="alert">
        <CircleAlert size={19} /><span>{!farmId ? t('overview.noFarm') : t('overview.loadError')}</span>
        {farmId && <button onClick={() => refetch()} disabled={isFetching}>{t('overview.retry')}</button>}
      </div>}
      {!data && farmId && !error && <div className="farm-loading" role="status">
        <span className="sr-only">{t('overview.loading')}</span>
        <div className="farm-metrics" aria-hidden="true">{[0, 1, 2, 3].map((n) => <div key={n} className="farm-placeholder" />)}</div>
        <div className="farm-analysis" aria-hidden="true"><div className="farm-placeholder" /><div className="farm-placeholder" /></div>
      </div>}
      {data && <>
        <div className="farm-metrics">
          <Metric icon={Beef} tone="herd" label={t('overview.animals')} value={format(total)} period={t('overview.currentStock')} path="animals" />
          <Metric icon={Milk} tone="milk" label={t('overview.milk')} value={format(data.production.milk || 0)} unit={t('overview.litres')} period={t('overview.today')} path={`production?type=milk&date=${farmDate(date)}`} />
          <Metric icon={Egg} tone="eggs" label={t('overview.eggs')} value={format(data.production.egg || 0)} unit={t('overview.pieces')} period={t('overview.today')} path={`production?type=egg&date=${farmDate(date)}`} />
          <Metric icon={Wallet} tone="revenue" label={t('overview.revenue')} value={money(revenue)} period={t('overview.last30')} path="sales" />
        </div>
        <div className="farm-analysis">
          <FinancePanel days={data.finance} locale={locale} money={money} />
          <HealthPanel health={data.health} total={total} format={format} />
        </div>
        <OverviewDetails data={data} t={t} locale={locale} format={format} />
      </>}
      {Form && <Suspense fallback={<span role="status" className="farm-form-loading">{t('overview.loading')}</span>}>
        <Form open onOpenChange={(open) => {
          if (!open && fromChat) navigate(location.pathname, { replace: true, state: null })
          if (!open) openForm(null)
        }}
          onSaved={() => queryClient.invalidateQueries({ queryKey: scopeKey })} />
      </Suspense>}
    </article>
  )
}
