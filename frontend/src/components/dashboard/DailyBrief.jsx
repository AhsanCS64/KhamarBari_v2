import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, CheckCircle2, ClipboardList, Package, RefreshCw, TriangleAlert } from 'lucide-react'
import { Link, useMatch } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { canReadDailyBrief, companyWide } from '@/lib/access'
import { FARM_TIME_ZONE } from '@/lib/farmDates'
import { orderName } from '@/lib/orderOptions'
import { PRODUCTION_TYPES } from '@/lib/productionTypes'
import { getDailyBrief } from '@/services/dashboardService'
import { useAppStore } from '@/store/appStore'
import { useAuthStore } from '@/store/authStore'
import { BriefAgenda, BriefChanges, BriefFocus } from './DailyBriefOverview'
import './DailyBrief.css'

const destinations = {
  order: { icon: TriangleAlert, path: 'tracker', param: 'order' },
  stock: { icon: Package, path: 'inventory', param: 'item' },
  review: { icon: ClipboardList, path: 'production', param: 'submission' },
}

function AlertCard({ alert, t, locale, date, amount, onOpenRecord }) {
  const { icon: Icon, path, param } = destinations[alert.type]
  const production = PRODUCTION_TYPES.find(entry => entry.id === alert.product)
  const product = (locale === 'bn-BD' ? production?.labelBn : production?.label) || alert.product
  const title = alert.reference || alert.name || product
  const branch = alert.branchName || t('dailyBrief.sharedStock')
  const detail = {
    order: () => t('dailyBrief.order_' + alert.reason, { date: date(alert.readyBy) }),
    stock: () => t(alert.empty ? 'dailyBrief.stockEmpty' : 'dailyBrief.stockLow', {
      quantity: amount(alert.quantity, alert.unit), minimum: amount(alert.minimumThreshold, alert.unit),
    }),
    review: () => t('dailyBrief.reviewPending', { quantity: amount(alert.quantity, alert.unit), date: date(alert.submittedOn) }),
  }[alert.type]()

  return <li className="daily-brief-card" data-type={alert.type}>
    <div className="daily-brief-card-head">
      <span className="daily-brief-icon"><Icon size={17} aria-hidden="true" /></span>
      <div><h4>{title}</h4><p>{branch}</p></div>
    </div>
    <p className="daily-brief-reason">{detail}</p>
    {alert.type === 'order' && <>
      {alert.estimatedOn && <p className="daily-brief-estimate">{t('dailyBrief.estimatedReady', { date: date(alert.estimatedOn) })}</p>}
      {alert.items.length > 0 && <ul className="daily-brief-quantities">
        {alert.items.map((item, index) => <li key={item.product + ':' + index}>
          <strong>{orderName(t, item.product, item.cropName)} · {t(alert.reason === 'overdue' ? 'dailyBrief.offHand' : 'dailyBrief.deadlineGap', {
            amount: amount(item.gap, item.unit),
          })}</strong>
          <p>{t('dailyBrief.allocation', {
            actual: amount(item.actual, item.unit),
            planned: amount(item.planned, item.unit),
            projected: amount(item.projected, item.unit),
          })}</p>
        </li>)}
      </ul>}
    </>}
    <p className="daily-brief-action">{t('dailyBrief.action_' + alert.type)}</p>
    <Link className="daily-brief-link" to={'/dashboard/' + path + '?' + new URLSearchParams({ [param]: alert.id })}
      onClick={onOpenRecord}>
      {t('dailyBrief.open_' + alert.type)}<ArrowUpRight size={15} aria-hidden="true" />
    </Link>
  </li>
}

export default function DailyBrief({ embedded = false, onOpenRecord }) {
  const { t, i18n } = useTranslation()
  const headingId = useId()
  const onDashboardHome = useMatch('/dashboard')
  const user = useAuthStore(state => state.user)
  const farmId = useAuthStore(state => state.farm?.id)
  const selectedBranch = useAppStore(state => state.selectedBranchId)
  const branchRevision = useAppStore(state => state.branchRevision)
  const branchId = companyWide(user) ? selectedBranch : user?.branchId
  const enabled = Boolean(farmId && canReadDailyBrief(user))
  const brief = useQuery({
    queryKey: ['daily-brief', farmId, user?.id, user?.role, branchId, branchRevision],
    queryFn: ({ signal }) => getDailyBrief(branchId, signal),
    enabled, retry: false, staleTime: 30_000,
    refetchOnMount: embedded ? true : 'always',
    refetchOnWindowFocus: !embedded || !onDashboardHome,
    refetchInterval: embedded && onDashboardHome ? false : 120_000,
  })
  if (!enabled) return null

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-BD'
  const dates = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: FARM_TIME_ZONE })
  const numbers = new Intl.NumberFormat(locale, { maximumSignificantDigits: 10 })
  const date = value => dates.format(new Date(value + 'T00:00:00Z'))
  const amount = (value, unit) => numbers.format(value) + ' ' + t('dailyBrief.units.' + unit, { defaultValue: unit })
  const { data } = brief
  const number = value => numbers.format(value)
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'BDT', maximumFractionDigits: 2 })
  const percents = new Intl.NumberFormat(locale, { style: 'percent', signDisplay: 'always', maximumFractionDigits: 1 })
  const money = value => currency.format(value)
  const signedPercent = value => percents.format(value)
  const upgraded = Boolean(data?.scope)
  const partial = Boolean(data?.unavailable?.length)
  const incompletePriorities = data?.unavailable?.some(key => ['orderRisks', 'inventory', 'reviews'].includes(key))
  const hasComparisons = upgraded && (data.metrics.length > 0 || data.coverage || data.unavailable?.includes('sales'))
  return <section className={embedded ? 'daily-brief daily-brief--embedded' : 'daily-brief'} aria-labelledby={headingId}>
    <div className="daily-brief-head">
      <div>
        <h2 id={headingId}>{t(embedded ? 'dailyBrief.chatTab' : 'dailyBrief.title')}</h2>
        {data && <p>
          {upgraded && <>{data.scope.branchName || t('branch.all')} <span aria-hidden="true">·</span> </>}
          {t('dailyBrief.checkedAt', { date: date(data.today), time: time.format(new Date(data.asOf)) })}
        </p>}
      </div>
      <button type="button" aria-label={t('dailyBrief.refresh')} title={t('dailyBrief.refresh')}
        disabled={brief.isFetching} onClick={() => brief.refetch()}><RefreshCw size={17} aria-hidden="true" /></button>
    </div>
    {brief.isError ? <p className="daily-brief-state" role="alert">{t('dailyBrief.error')}</p>
      : !data ? <p className="daily-brief-state" role="status">{t('dailyBrief.loading')}</p>
        : <>
          {partial && <p className="daily-brief-partial" role="status">{t('dailyBrief.partial', {
            sources: new Intl.ListFormat(locale).format(data.unavailable.map(key => t('dailyBrief.sources.' + key))),
          })}</p>}
          {upgraded && <BriefFocus {...{ data, t, number }} />}
          <section className="daily-brief-priorities">
            {upgraded && <div className="daily-brief-priority-title">
              <h3 className="daily-brief-section-title"><TriangleAlert size={18} aria-hidden="true" />{t('dailyBrief.priorities')}</h3>
              {data.attention.count > 0 && <span className="daily-brief-priority-count">{t('dailyBrief.issueCount', {
                count: data.attention.count, number: number(data.attention.count),
              })}</span>}
            </div>}
            {data.alerts.length
              ? <ul className="daily-brief-grid">
                {data.alerts.map(alert => <AlertCard key={alert.type + ':' + alert.id} {...{ alert, t, locale, date, amount, onOpenRecord }} />)}
              </ul>
              : <p className="daily-brief-state">
                {incompletePriorities ? <TriangleAlert size={17} aria-hidden="true" /> : <CheckCircle2 size={17} aria-hidden="true" />}
                {t(incompletePriorities ? 'dailyBrief.prioritiesIncomplete' : 'dailyBrief.empty')}
              </p>}
            {upgraded && data.attention.count > data.alerts.length && <p className="daily-brief-period">
              {t('dailyBrief.shownIssues', { visible: number(data.alerts.length), total: number(data.attention.count) })}
            </p>}
          </section>
          {upgraded && <div className="daily-brief-context">
            {hasComparisons && <BriefChanges {...{ data, t, date, amount, number, money, signedPercent, onOpenRecord }} />}
            <BriefAgenda {...{ data, t, date, number, onOpenRecord }} />
          </div>}
        </>}
  </section>
}
