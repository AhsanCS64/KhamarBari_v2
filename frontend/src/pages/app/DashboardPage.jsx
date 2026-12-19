import { lazy, Suspense, useId, useState } from 'react'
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
import { AskChashi } from '@/components/chatbot/ChatLauncher'
import { getDashboardSummary } from '@/services/dashboardService'
import { FARM_TIME_ZONE, farmDate } from '@/lib/farmDates'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import RiverLandscape from '@/components/dashboard/RiverLandscape'
import './DashboardPage.css'

const forms = {
  production: lazy(() => import('@/components/production/ProductionDialog')),
  sale: lazy(() => import('@/components/sales/SaleDialog')),
  expense: lazy(() => import('@/components/expenses/ExpenseDialog')),
}
const records = {
  animal: { path: 'animals', icon: Beef },
  crop: { path: 'crops', icon: Sprout },
  production: { path: 'production', icon: Milk },
  sale: { path: 'sales', icon: ShoppingBasket },
  expense: { path: 'expenses', icon: Receipt },
}
const alertLinks = { enclosure: 'animals', animal: 'animals', stock: 'inventory', bill: 'utilities' }
const healthColors = { healthy: '#0fa678', watch: '#e89d26', affected: '#dc4a64' }

function RevenueSparkline({ days }) {
  const id = useId().replace(/:/g, '')
  const values = days.map((d) => d.income)
  const max = Math.max(...values, 0)
  if (!max || values.length < 2) return null
  const w = 140
  const h = 30
  const pad = 2.5
  const step = w / (values.length - 1)
  const coords = values.map((v, i) => [
    Number((i * step).toFixed(1)),
    Number((h - pad - (v / max) * (h - pad * 2)).toFixed(1)),
  ])
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ')
  const area = `${line} L${w},${h} L0,${h} Z`
  return (
    <svg className="farm-sparkline" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function HealthMiniBar({ health, total }) {
  if (!total) return null
  return (
    <div className="farm-mini-health" aria-hidden="true">
      {Object.entries(healthColors).map(([key, color]) => {
        const share = (health[key] / total) * 100
        if (share <= 0) return null
        return <i key={key} style={{ width: `${share}%`, background: color }} />
      })}
    </div>
  )
}

function Metric({ icon: Icon, tone, label, value, unit, period, path, delay = 0, visual }) {
  return (
    <Link
      className={'farm-metric ' + tone}
      to={'/dashboard/' + path}
      style={{ '--enter-delay': `${delay}ms` }}
    >
      <div className="farm-metric-glow" aria-hidden="true" />
      <div className="farm-metric-top">
        <span className="farm-metric-icon"><Icon size={20} strokeWidth={1.75} /></span>
        <span className="farm-metric-arrow" aria-hidden="true"><ArrowUpRight size={15} /></span>
      </div>
      <h3>{label}</h3>
      <p className="farm-metric-value">
        <strong>{value}</strong>
        {unit && <span>{unit}</span>}
      </p>
      <div className="farm-metric-foot">
        <small>{period}</small>
        {visual}
      </div>
    </Link>
  )
}

function HealthPanel({ health, total, format }) {
  const { t } = useTranslation()
  const [focused, setFocused] = useState(null)
  const size = 160
  const stroke = 15
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const entries = Object.entries(healthColors).map(([key, color]) => ({
    key,
    color,
    count: health[key] || 0,
    ratio: total ? (health[key] || 0) / total : 0,
  }))
  const nonZeroCount = entries.filter((e) => e.count > 0).length
  const gap = nonZeroCount > 1 ? 5 : 0
  let offset = 0
  const segments = entries.map((entry) => {
    const raw = entry.ratio * circumference
    const length = raw > 0 ? Math.max(2, raw - gap) : 0
    const segment = { ...entry, length, offset }
    offset += raw
    return segment
  })

  const activeEntry = focused ? entries.find((e) => e.key === focused) : entries[0]
  const displayPct = total ? format(activeEntry.ratio * 100, 0) + '%' : '—'

  return (
    <section className="farm-panel farm-health">
      <div className="farm-panel-head">
        <div className="farm-panel-title">
          <span className="farm-panel-badge health" aria-hidden="true"><HeartPulse size={17} strokeWidth={1.8} /></span>
          <div>
            <h2>{t('overview.health')}</h2>
            <p className="farm-panel-sub">{total ? `${format(total)} · ${t('overview.currentStock')}` : t('overview.currentStock')}</p>
          </div>
        </div>
      </div>

      <div className="farm-health-body" onMouseLeave={() => setFocused(null)}>
        <div className="farm-ring-wrap">
          <svg className="farm-ring-svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={t('overview.health')}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#edf2eb"
              strokeWidth={stroke}
            />
            <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              {segments.map((seg) => seg.length > 0 && (
                <circle
                  key={seg.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={focused === seg.key ? stroke + 3 : stroke}
                  strokeDasharray={`${seg.length} ${circumference}`}
                  strokeDashoffset={-seg.offset}
                  strokeLinecap={nonZeroCount === 1 ? 'butt' : 'round'}
                  className="farm-ring-seg"
                  data-dimmed={focused && focused !== seg.key}
                  onMouseEnter={() => setFocused(seg.key)}
                />
              ))}
            </g>
          </svg>
          <div className="farm-ring-center">
            <strong style={focused ? { color: activeEntry.color } : undefined}>{displayPct}</strong>
            <span>{t('overview.' + activeEntry.key)}</span>
          </div>
        </div>

        <dl className="farm-health-list">
          {entries.map((entry) => {
            const pct = total ? Math.round(entry.ratio * 100) : 0
            return (
              <div
                key={entry.key}
                className="farm-health-row"
                data-active={focused === entry.key}
                style={{ '--status-color': entry.color }}
                onMouseEnter={() => setFocused(entry.key)}
              >
                <div className="farm-health-row-top">
                  <dt><i className="farm-dot" />{t('overview.' + entry.key)}</dt>
                  <dd>
                    <span className="farm-health-pct">{format(pct, 0)}%</span>
                    <b>{format(entry.count)}</b>
                  </dd>
                </div>
                <div className="farm-health-track" aria-hidden="true">
                  <i style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </dl>
      </div>

      <Link to="/dashboard/animals" className="farm-panel-link">
        <span>{t('overview.viewLivestock')}</span>
        <ArrowRight size={15} />
      </Link>
    </section>
  )
}

function RecordMenu({ openForm, t }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="farm-primary-action" type="button">
          <Plus size={16} strokeWidth={2.3} />
          {t('overview.addRecord')}
          <ChevronDown size={14} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {Object.entries(records).map(([type, { icon: Icon, path }]) => !forms[type] ? (
          <DropdownMenuItem key={type} asChild>
            <Link to={'/dashboard/' + path}><Icon size={16} />{t('overview.actions.' + type)}</Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem key={type} onSelect={() => openForm(type)}>
            <Icon size={16} />{t('overview.actions.' + type)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ActivityPanel({ activity, locale, t, format }) {
  const date = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  return (
    <section className="farm-panel farm-activity-panel">
      <div className="farm-panel-head">
        <div className="farm-panel-title">
          <span className="farm-panel-badge activity" aria-hidden="true"><Activity size={17} strokeWidth={1.8} /></span>
          <h2>{t('overview.activity')}</h2>
        </div>
        {activity.length > 0 && <span className="farm-count neutral">{format(activity.length)}</span>}
      </div>
      {activity.length ? (
        <ul className="farm-row-list farm-timeline">
          {activity.map((r, index) => {
            const { icon: Icon, path } = records[r.type]
            return (
              <li key={r.type + r.id} style={{ '--row-delay': `${index * 35}ms` }}>
                <Link to={'/dashboard/' + path + (r.cropCycleId ? '/' + r.cropCycleId : '')}>
                  <span className={'farm-row-icon ' + r.type}><Icon size={16} strokeWidth={1.85} /></span>
                  <div className="farm-row-copy">
                    <strong>{t('overview.events.' + r.type)}</strong>
                    <small>{r.type === 'production' ? t('overview.products.' + r.label, { defaultValue: r.label }) : r.label}</small>
                  </div>
                  <time dateTime={r.createdAt}>{date.format(new Date(r.createdAt))}</time>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="farm-empty">
          <span className="farm-empty-orb"><Clock3 size={21} strokeWidth={1.6} /></span>
          <p>{t('overview.noActivity')}</p>
        </div>
      )}
    </section>
  )
}

function OverviewDetails({ data, t, locale, format }) {
  const utilization = data.capacity ? Math.round((data.occupied * 100) / data.capacity) : 0
  const occupancyTone = utilization > 95 ? 'high' : utilization > 80 ? 'medium' : 'healthy'
  const barWidth = Math.min(100, Math.max(0, utilization))
  return (
    <div className="farm-detail-grid">
      <ActivityPanel activity={data.activity} locale={locale} t={t} format={format} />
      <div className="farm-side-stack">
        <section className="farm-panel farm-attention-panel">
          <div className="farm-panel-head">
            <div className="farm-panel-title">
              <span className={'farm-panel-badge ' + (data.alertCount > 0 ? 'warn' : 'ok')} aria-hidden="true">
                {data.alertCount > 0 ? <Bell size={16} strokeWidth={1.85} /> : <CheckCheck size={16} strokeWidth={1.9} />}
              </span>
              <h2>{t('overview.attention')}</h2>
            </div>
            <span className={'farm-count ' + (data.alertCount > 0 ? 'alert' : 'ok')}>
              {data.alertCount > 0 && <i className="farm-pulse-dot warn" aria-hidden="true" />}
              {format(data.alertCount)}
            </span>
          </div>
          {data.alerts.length ? (
            <ul className="farm-row-list farm-alerts-list">
              {data.alerts.map((r) => {
                const Icon = r.kind === 'stock' ? Package : r.kind === 'bill' ? Zap : HeartPulse
                return (
                  <li key={r.kind + r.id} data-severity={r.severity}>
                    <Link to={'/dashboard/' + alertLinks[r.kind]}>
                      <span className={'farm-row-icon ' + r.severity}><Icon size={16} strokeWidth={1.85} /></span>
                      <div className="farm-row-copy">
                        <strong>{r.label}</strong>
                        <small>{t('overview.alerts.' + r.kind, { n: format(r.count || 0), quantity: format(r.quantity || 0), unit: r.unit, minimum: format(r.minimum || 0) })}</small>
                      </div>
                      <ChevronRight size={15} className="farm-row-arrow" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="farm-empty ok">
              <span className="farm-empty-orb ok"><CheckCheck size={21} strokeWidth={1.75} /></span>
              <p>{t('overview.noAlerts')}</p>
            </div>
          )}
          {data.alertCount > data.alerts.length && (
            <p className="farm-alert-note">
              {t('overview.alertLimit', { n: format(data.alerts.length), total: format(data.alertCount) })}
            </p>
          )}
        </section>

        <section className="farm-panel farm-ops-panel">
          <div className="farm-panel-head">
            <div className="farm-panel-title">
              <span className="farm-panel-badge ops" aria-hidden="true"><Warehouse size={16} strokeWidth={1.85} /></span>
              <h2>{t('overview.operations')}</h2>
            </div>
          </div>

          <Link to="/dashboard/animals" className={'farm-occupancy-card ' + occupancyTone}>
            <div className="farm-occupancy-head">
              <span><Warehouse size={15} aria-hidden="true" />{t('overview.occupancy')}</span>
              <b>{format(utilization)}%</b>
            </div>
            <div className="farm-occupancy-track" aria-hidden="true">
              <i style={{ width: `${barWidth}%` }} />
            </div>
            <p className="farm-occupancy-meta">{format(data.occupied)} / {format(data.capacity)}</p>
          </Link>

          <ul className="farm-ops-grid">
            <li>
              <Link to="/dashboard/workers">
                <span className="farm-ops-icon workers"><Users size={15} aria-hidden="true" /></span>
                <b>{format(data.activeWorkers)}</b>
                <span>{t('overview.workers')}</span>
              </Link>
            </li>
            <li>
              <Link to="/dashboard/inventory">
                <span className="farm-ops-icon inventory"><Package size={15} aria-hidden="true" /></span>
                <b>{format(data.inventoryItems)}</b>
                <span>{t('overview.inventory')}</span>
              </Link>
            </li>
            <li data-warning={data.lowStock > 0}>
              <Link to="/dashboard/inventory">
                <span className={'farm-ops-icon ' + (data.lowStock > 0 ? 'low-warn' : 'low-ok')}><CircleAlert size={15} aria-hidden="true" /></span>
                <b>{format(data.lowStock)}</b>
                <span>{t('overview.lowStock')}</span>
              </Link>
            </li>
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
        <RiverLandscape />
        <div className="farm-hero-content">
          <div className="farm-hero-eyebrow">
            {farm?.name && (
              <span className="farm-identity-pill">
                <i className="farm-live-pulse" aria-hidden="true" />
                {farm.name}
              </span>
            )}
            <p className="farm-date">
              <CalendarDays size={13} aria-hidden="true" />
              {date.toLocaleDateString(locale, { timeZone: FARM_TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
          </div>
          <h1>{t('overview.title')}</h1>
          <p className="farm-intro">{firstName ? t('overview.greeting', { name: firstName }) : t('dashboard.subtitle')}</p>
          <div className="farm-hero-actions">
            {['owner', 'admin', 'manager'].includes(user?.role) && <RecordMenu openForm={openForm} t={t} />}
            <Link to="/dashboard/reports" className="farm-reports-action">
              <ChartNoAxesCombined size={16} />
              {t('overview.reports')}
              <ArrowUpRight size={14} />
            </Link>
            <AskChashi />
          </div>
        </div>
      </header>

      <div className="farm-section-head">
        <div className="farm-section-title">
          <h2>{t('overview.snapshot')}</h2>
        </div>
        {updated && (
          <div className="farm-update">
            <span className="farm-update-pill">
              <i className={'farm-update-dot' + (isFetching ? ' fetching' : '')} aria-hidden="true" />
              {t('overview.updated', { time: updated.toLocaleTimeString(locale, { timeZone: FARM_TIME_ZONE, hour: 'numeric', minute: '2-digit' }) })}
            </span>
            <button
              type="button"
              className={isFetching ? 'is-spinning' : undefined}
              aria-label={t('overview.refresh')}
              title={t('overview.refresh')}
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        )}
      </div>

      {(!farmId || error) && (
        <div className="farm-error" role="alert">
          <CircleAlert size={19} />
          <span>{!farmId ? t('overview.noFarm') : t('overview.loadError')}</span>
          {farmId && <button onClick={() => refetch()} disabled={isFetching}>{t('overview.retry')}</button>}
        </div>
      )}

      {!data && farmId && !error && (
        <div className="farm-loading" role="status">
          <span className="sr-only">{t('overview.loading')}</span>
          <div className="farm-metrics" aria-hidden="true">
            {[0, 1, 2, 3].map((n) => <div key={n} className="farm-placeholder" />)}
          </div>
          <div className="farm-analysis" aria-hidden="true">
            <div className="farm-placeholder" />
            <div className="farm-placeholder" />
          </div>
          <div className="farm-detail-grid" aria-hidden="true">
            <div className="farm-placeholder tall" />
            <div className="farm-side-stack">
              <div className="farm-placeholder med" />
              <div className="farm-placeholder med" />
            </div>
          </div>
        </div>
      )}

      {data && (
        <>
          <div className="farm-metrics">
            <Metric
              icon={Beef}
              tone="herd"
              label={t('overview.animals')}
              value={format(total)}
              period={t('overview.currentStock')}
              path="animals"
              delay={0}
              visual={<HealthMiniBar health={data.health} total={total} />}
            />
            <Metric
              icon={Milk}
              tone="milk"
              label={t('overview.milk')}
              value={format(data.production.milk || 0)}
              unit={t('overview.litres')}
              period={t('overview.today')}
              path={`production?type=milk&date=${farmDate(date)}`}
              delay={55}
            />
            <Metric
              icon={Egg}
              tone="eggs"
              label={t('overview.eggs')}
              value={format(data.production.egg || 0)}
              unit={t('overview.pieces')}
              period={t('overview.today')}
              path={`production?type=egg&date=${farmDate(date)}`}
              delay={110}
            />
            <Metric
              icon={Wallet}
              tone="revenue"
              label={t('overview.revenue')}
              value={money(revenue)}
              period={t('overview.last30')}
              path="sales"
              delay={165}
              visual={<RevenueSparkline days={data.finance} />}
            />
          </div>
          <div className="farm-analysis">
            <FinancePanel days={data.finance} locale={locale} money={money} />
            <HealthPanel health={data.health} total={total} format={format} />
          </div>
          <OverviewDetails data={data} t={t} locale={locale} format={format} />
        </>
      )}

      {Form && (
        <Suspense fallback={<span role="status" className="farm-form-loading">{t('overview.loading')}</span>}>
          <Form
            open
            onOpenChange={(open) => {
              if (!open && fromChat) navigate(location.pathname, { replace: true, state: null })
              if (!open) openForm(null)
            }}
            onSaved={() => queryClient.invalidateQueries({ queryKey: scopeKey })}
          />
        </Suspense>
      )}
    </article>
  )
}
