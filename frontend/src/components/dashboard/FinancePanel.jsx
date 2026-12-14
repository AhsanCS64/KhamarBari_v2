import { useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function periods(days, range, locale) {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  const monthDay = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const groupSize = range === 7 ? 1 : 5
  const rows = days.slice(-range)
  const result = []
  for (let i = 0; i < rows.length; i += groupSize) {
    const group = rows.slice(i, i + groupSize)
    const first = new Date(group[0].date)
    const last = new Date(group.at(-1).date)
    const fullLabel = groupSize === 1 ? monthDay.format(first) : monthDay.formatRange(first, last)
    result.push({
      label: groupSize === 1 ? formatter.format(first) : monthDay.format(first),
      fullLabel,
      income: group.reduce((n, r) => n + r.income, 0),
      expense: group.reduce((n, r) => n + r.expense, 0),
    })
  }
  return result
}

function FinanceChart({ rows, locale, money, t }) {
  const [active, setActive] = useState(null)
  const peak = Math.max(...rows.map((r) => Math.max(r.income, r.expense)), 0)
  if (!peak) return (
    <div className="farm-chart-empty">
      <BarChart3 size={25} strokeWidth={1.5} />
      <p>{t('overview.noFinance')}</p>
    </div>
  )
  const magnitude = 10 ** Math.floor(Math.log10(peak / 3))
  const step = Math.ceil(peak / (3 * magnitude)) * magnitude
  const maximum = 3 * step
  const axis = new Intl.NumberFormat(locale, { notation: maximum >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 2 })
  return (
    <div className="farm-chart" role="group" aria-label={t('overview.finances')} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null) }}>
      <div className="farm-y-axis" aria-hidden="true">{[3, 2, 1, 0].map((n) => <span key={n}>{axis.format(n * step)}</span>)}</div>
      <div className="farm-chart-plot" onMouseLeave={() => setActive(null)}>
        <div className="farm-guides" aria-hidden="true"><i /><i /><i /><i /></div>
        {rows.map((row, i) => (
          <button type="button" className="farm-chart-group" data-active={active === i} key={row.fullLabel}
            aria-label={`${row.fullLabel}, ${t('overview.income')} ${money(row.income)}, ${t('overview.expense')} ${money(row.expense)}`}
            onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)}
            onKeyDown={(e) => { if (e.key === 'Escape') setActive(null) }}>
            <span className="farm-bars" aria-hidden="true">
              <i style={{ height: (row.income / maximum) * 100 + '%' }} />
              <i style={{ height: (row.expense / maximum) * 100 + '%' }} />
            </span>
            <span aria-hidden="true" className="farm-x-label">{row.label}</span>
            {active === i && <span aria-hidden="true" className="farm-chart-tip" data-edge={i < 2 ? 'start' : i >= rows.length - 2 ? 'end' : undefined}>
              <b>{row.fullLabel}</b>
              <span><i className="farm-dot income" />{t('overview.income')} <strong>{money(row.income)}</strong></span>
              <span><i className="farm-dot expense" />{t('overview.expense')} <strong>{money(row.expense)}</strong></span>
            </span>}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function FinancePanel({ days, locale, money }) {
  const { t } = useTranslation()
  const [range, setRange] = useState(7)
  const rows = periods(days, range, locale)
  const income = rows.reduce((n, r) => n + r.income, 0)
  const expense = rows.reduce((n, r) => n + r.expense, 0)
  return (
    <section className="farm-panel farm-finance">
      <div className="farm-panel-head">
        <h2>{t('overview.finances')}</h2>
        <div className="farm-periods" role="group" aria-label={t('overview.period')}>
          {[7, 30].map((n) => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{t('overview.days', { n: n.toLocaleString(locale) })}</button>)}
        </div>
      </div>
      <div className="farm-finance-totals">
        <div><span><i className="farm-dot income" />{t('overview.income')}</span><strong>{money(income)}</strong></div>
        <div><span><i className="farm-dot expense" />{t('overview.expense')}</span><strong>{money(expense)}</strong></div>
      </div>
      <FinanceChart key={range} rows={rows} locale={locale} money={money} t={t} />
      <div className="farm-finance-foot"><span>{t('overview.net')}</span><strong className={income < expense ? 'farm-negative' : ''}>{money(income - expense)}</strong></div>
    </section>
  )
}
