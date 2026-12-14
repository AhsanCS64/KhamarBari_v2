import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, ClipboardList, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'

const agendaKeys = ['deliveries', 'harvests']
const buckets = ['overdue', 'today', 'upcoming']
const units = { milk: 'L', egg: 'pcs', fish: 'kg', harvest: 'kg' }

export function BriefFocus({ data, t, number }) {
  const priority = data.alerts[0]
  const title = priority?.reference || priority?.name
  const deliveries = data.agenda?.deliveries
  const harvests = data.agenda?.harvests
  const dueToday = (deliveries?.today.count ?? 0) + (harvests?.today.count ?? 0)
  const overdue = (deliveries?.overdue.count ?? 0) + (harvests?.overdue.count ?? 0)
  const urgent = priority?.empty || (priority?.type === 'order' && priority.readyBy <= data.today)
  const change = (data.metrics ?? []).reduce((best, candidate) =>
    candidate.percent && (!best || Math.abs(candidate.percent) > Math.abs(best.percent)) ? candidate : best, null)
  let lead = t('dailyBrief.focusQuiet')
  if (urgent && title) lead = t('dailyBrief.focusRecord', { record: title })
  else if (overdue) lead = t('dailyBrief.focusOverdue')
  else if (dueToday) lead = t('dailyBrief.focusDue')
  else if (title) lead = t('dailyBrief.focusRecord', { record: title })
  else if (priority) lead = t('dailyBrief.focusReview')
  else if (change) lead = t('dailyBrief.focusChange', { metric: t('dailyBrief.metrics.' + change.key) })
  else if (data.unavailable?.length) lead = t('dailyBrief.focusPartial')
  else if (data.metrics?.length) lead = t('dailyBrief.focusOutput')

  const facts = [
    deliveries && { label: t('dailyBrief.deliveriesToday'), value: deliveries.today.count },
    harvests && { label: t('dailyBrief.harvestsToday'), value: harvests.today.count },
    data.attention?.pendingReviews !== undefined && {
      label: t('dailyBrief.reviewsPending'), value: data.attention.pendingReviews,
    },
    data.attention?.outOfStock !== undefined && { label: t('dailyBrief.itemsOut'), value: data.attention.outOfStock },
  ].filter(Boolean)

  return <div className="daily-brief-focus">
    <div className="daily-brief-focus-copy">
      <span className="daily-brief-eyebrow"><ClipboardList size={15} aria-hidden="true" />{t('dailyBrief.focus')}</span>
      <h3>{lead}</h3>
    </div>
    {facts.length > 0 && <dl className="daily-brief-facts">{facts.map(({ label, value }) => (
      <div key={label}><dd>{number(value)}</dd><dt>{label}</dt></div>
    ))}</dl>}
  </div>
}

function Metric({ metric, data, t, date, amount, money, signedPercent, onOpenRecord }) {
  const format = value => value === null ? t('dailyBrief.unrecorded') : metric.key === 'sales' ? money(value) : amount(value, units[metric.key])
  const title = t('dailyBrief.metrics.' + metric.key)
  const maximum = Math.max(1, ...metric.history.map(day => day.value ?? 0))
  const change = metric.change
  const Direction = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : ArrowRight
  const lastRecorded = metric.history.findLast(day => day.value !== null)
  const hasYesterday = metric.yesterday !== null
  const headlineIsToday = !hasYesterday && metric.today !== null
  const headline = hasYesterday ? { date: data.yesterday, value: metric.yesterday }
    : headlineIsToday ? { date: data.today, value: metric.today } : lastRecorded
  const headlineLabel = hasYesterday ? 'yesterday' : headlineIsToday ? 'todaySoFarLabel' : 'lastRecorded'
  const missingComparison = metric.previous === null && !hasYesterday
    ? t('dailyBrief.missingComparisonBoth', { earlier: date(data.previous), later: date(data.yesterday) })
    : t('dailyBrief.missingComparisonDay', { date: date(hasYesterday ? data.previous : data.yesterday) })
  const href = metric.key === 'sales' ? '/dashboard/sales'
    : '/dashboard/production?' + new URLSearchParams({
      date: headline?.date ?? data.today,
      ...(['milk', 'egg', 'harvest'].includes(metric.key) && { type: metric.key }),
    })
  return <article className="daily-brief-metric">
    <Link to={href} onClick={onOpenRecord} className="daily-brief-metric-title">
      {title}<ArrowUpRight size={15} aria-hidden="true" />
    </Link>
    {headline && <div className="daily-brief-metric-value"><strong>{format(headline.value)}</strong>
      <span>{t('dailyBrief.' + headlineLabel, { date: date(headline.date) })}</span>
    </div>}
    {change !== null && <p className="daily-brief-delta" data-direction={Math.sign(change)}>
      <Direction size={14} aria-hidden="true" />
      {change === 0 ? t('dailyBrief.unchanged') : metric.percent !== null
        ? signedPercent(metric.percent)
        : t('dailyBrief.fromZero')}
    </p>}
    {hasYesterday && metric.previous !== null ? <>
      <p className="daily-brief-previous">{t('dailyBrief.previous', { date: date(data.previous), value: format(metric.previous) })}</p>
      {change === null && <p className="daily-brief-previous">{t('dailyBrief.differentBranches')}</p>}
    </> : <p className="daily-brief-previous">{missingComparison}</p>}
    {lastRecorded && <details className="daily-brief-history">
      <summary>
        <span>{t('dailyBrief.completedDays')} <ChevronDown size={13} aria-hidden="true" /></span>
        <ul className="daily-brief-trend" aria-hidden="true">
          {metric.history.map(day => <li key={day.date} data-missing={day.value === null}>
            <i style={{ '--brief-bar': (day.value ?? 0) / maximum * 100 + '%' }} />
          </li>)}
        </ul>
      </summary>
      <dl>{metric.history.map(day => <div key={day.date}>
        <dt><time dateTime={day.date}>{date(day.date)}</time></dt><dd>{format(day.value)}</dd>
      </div>)}</dl>
    </details>}
    {!headlineIsToday && metric.today !== null && <p className="daily-brief-today">
      {t('dailyBrief.todaySoFar', { value: format(metric.today) })}
    </p>}
  </article>
}

export function BriefChanges({ data, t, date, amount, number, money, signedPercent, onOpenRecord }) {
  const { coverage } = data
  const hasMissingPosts = coverage && coverage.branchesYesterday > coverage.repeatBranches && data.scope.activeBranches > 1
  return <section className="daily-brief-changes">
    <h3 className="daily-brief-section-title"><TrendingUp size={18} aria-hidden="true" />{t('dailyBrief.changes')}</h3>
    {hasMissingPosts ? <p className="daily-brief-coverage">{t('dailyBrief.coverage', {
      repeated: number(coverage.repeatBranches), yesterday: number(coverage.branchesYesterday),
    })}</p> : coverage && !coverage.hasEntriesToday &&
      <p className="daily-brief-coverage">{t('dailyBrief.noProductionToday')}</p>}
    {data.metrics.length ? <div className="daily-brief-metrics">
      {data.metrics.map(metric => <Metric key={metric.key} {...{ metric, data, t, date, amount, money, signedPercent, onOpenRecord }} />)}
    </div> : <p className="daily-brief-state">{t('dailyBrief.noMetrics')}</p>}
  </section>
}

function AgendaList({ kind, groups, t, date, number, onOpenRecord }) {
  const deliveries = kind === 'deliveries'
  const path = deliveries ? '/dashboard/tracker' : '/dashboard/crops'
  return <div className="daily-brief-schedule-card">
    <h4>{t('dailyBrief.schedule.' + kind)}</h4>
    {buckets.map(key => {
      const { count, ready, records } = groups[key]
      const label = t('dailyBrief.schedule.' + key)
      if (!count) return <div key={key} className="daily-brief-slot"><span>{label}</span><strong>{number(0)}</strong></div>
      return <details key={key} open={key !== 'upcoming'}>
        <summary className="daily-brief-slot" data-overdue={key === 'overdue'}>
          <span>{label}{deliveries && ready > 0 && <small>{t('dailyBrief.schedule.ready', { count: number(ready) })}</small>}</span>
          <strong>{number(count)}</strong><ChevronDown size={15} aria-hidden="true" />
        </summary>
        <ul className="daily-brief-commitments">{records.map(record => (
          <li key={record.id}><Link to={deliveries ? path + '?order=' + record.id : path + '/' + record.id} onClick={onOpenRecord}>
            <div><strong>{record.title}</strong><span>{[record.field, record.branchName].filter(Boolean).join(' · ')}</span></div>
            <div><time dateTime={record.due}>{date(record.due)}</time>
              <span>{t(deliveries ? 'ops.order_' + record.status : 'dailyBrief.schedule.' + record.status)}</span></div>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link></li>
        ))}</ul>
        {count > records.length && <Link to={path} onClick={onOpenRecord} className="daily-brief-schedule-more">
          {t('dailyBrief.schedule.viewAll', { count: number(count) })}<ArrowRight size={14} aria-hidden="true" />
        </Link>}
      </details>
    })}
  </div>
}

export function BriefAgenda({ data, t, date, number, onOpenRecord }) {
  const agenda = agendaKeys.filter(key => data.agenda[key])
  if (!agenda.length) return null
  return <section className="daily-brief-agenda">
    <h3 className="daily-brief-section-title"><CalendarDays size={18} aria-hidden="true" />{t('dailyBrief.schedule.title')}</h3>
    <p className="daily-brief-period">{t('dailyBrief.schedule.through', { date: date(data.through) })}</p>
    {agenda.map(kind => <AgendaList key={kind} groups={data.agenda[kind]} {...{ kind, t, date, number, onOpenRecord }} />)}
  </section>
}
