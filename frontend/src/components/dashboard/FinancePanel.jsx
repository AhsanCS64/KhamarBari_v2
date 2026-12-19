import { useState } from 'react'
import { BarChart3, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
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
      <span className="farm-empty-orb"><BarChart3 size={22} strokeWidth={1.6} /></span>
      <p>{t('overview.noFinance')}</p>
    </div>
  )
  const magnitude = 10 ** Math.floor(Math.log10(peak / 3))
  const step = Math.ceil(peak / (3 * magnitude)) * magnitude
  const maximum = 3 * step
  const axis = new Intl.NumberFormat(locale, { notation: maximum >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 })
  const heightPct = (value) => (value > 0 ? Math.max(4, (value / maximum) * 100) : 0)

  return (
    <div
      className="farm-chart"
      role="group"
      aria-label={t('overview.finances')}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null) }}
    >
      <div className="farm-y-axis" aria-hidden="true">
        {[3, 2, 1, 0].map((n) => <span key={n}>{axis.format(n * step)}</span>)}
      </div>
      <div className="farm-chart-plot" onMouseLeave={() => setActive(null)}>
        <div className="farm-guides" aria-hidden="true"><i /><i /><i /><i /></div>
        {rows.map((row, i) => {
          const bucketNet = row.income - row.expense
          const tipEdge = i < 2 ? 'start' : i >= rows.length - 2 ? 'end' : undefined
          return (
            <button
              type="button"
              className="farm-chart-group"
              data-active={active === i}
              key={row.fullLabel}
              style={{ '--bar-delay': `${i * 42}ms` }}
              aria-label={`${row.fullLabel}, ${t('overview.income')} ${money(row.income)}, ${t('overview.expense')} ${money(row.expense)}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              onKeyDown={(e) => { if (e.key === 'Escape') setActive(null) }}
            >
              <span className="farm-bars" aria-hidden="true">
                <i className="farm-bar-income" style={{ '--bar-h': heightPct(row.income) + '%' }} />
                <i className="farm-bar-expense" style={{ '--bar-h': heightPct(row.expense) + '%' }} />
              </span>
              <span aria-hidden="true" className="farm-x-label">{row.label}</span>
              {active === i && (
                <span aria-hidden="true" className="farm-chart-tip" data-edge={tipEdge}>
                  <b>{row.fullLabel}</b>
                  <span><i className="farm-dot income" />{t('overview.income')}<strong>{money(row.income)}</strong></span>
                  <span><i className="farm-dot expense" />{t('overview.expense')}<strong>{money(row.expense)}</strong></span>
                  <span className="farm-tip-net">
                    {t('overview.net')}
                    <strong className={bucketNet < 0 ? 'farm-tip-neg' : 'farm-tip-pos'}>
                      {money(bucketNet)}
                    </strong>
                  </span>
                </span>
              )}
            </button>
          )
        })}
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
  const net = income - expense
  const combined = income + expense
  const incomeShare = combined > 0 ? Math.round((income / combined) * 100) : 50
  const expenseShare = combined > 0 ? 100 - incomeShare : 50
  const margin = income > 0 ? Math.round((net / income) * 100) : null
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const isNegative = net < 0

  return (
    <section className="farm-panel farm-finance">
      <div className="farm-panel-head">
        <div className="farm-panel-title">
          <span className="farm-panel-badge finance" aria-hidden="true"><Wallet size={17} strokeWidth={1.8} /></span>
          <div>
            <h2>{t('overview.finances')}</h2>
            <p className="farm-panel-sub">{t('overview.days', { n: range.toLocaleString(locale) })}</p>
          </div>
        </div>
        <div className="farm-periods" role="group" aria-label={t('overview.period')}>
          {[7, 30].map((n) => (
            <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>
              {t('overview.days', { n: n.toLocaleString(locale) })}
            </button>
          ))}
        </div>
      </div>

      <div className="farm-finance-totals">
        <div className="farm-finance-stat income">
          <span><i className="farm-dot income" />{t('overview.income')}</span>
          <div className="farm-finance-stat-val">
            <strong>{money(income)}</strong>
            {combined > 0 && <small>{percent.format(incomeShare)}%</small>}
          </div>
        </div>
        <div className="farm-finance-stat expense">
          <span><i className="farm-dot expense" />{t('overview.expense')}</span>
          <div className="farm-finance-stat-val">
            <strong>{money(expense)}</strong>
            {combined > 0 && <small>{percent.format(expenseShare)}%</small>}
          </div>
        </div>
      </div>

      {combined > 0 && (
        <div className="farm-ratio-bar" aria-hidden="true">
          <i className="income" style={{ width: incomeShare + '%' }} />
          <i className="expense" style={{ width: expenseShare + '%' }} />
        </div>
      )}

      <FinanceChart key={range} rows={rows} locale={locale} money={money} t={t} />

      <div className="farm-finance-foot">
        <span className="farm-net-label">
          {isNegative ? <TrendingDown size={15} className="farm-negative" aria-hidden="true" /> : <TrendingUp size={15} className="farm-positive" aria-hidden="true" />}
          {t('overview.net')}
        </span>
        <div className="farm-net-group">
          {margin !== null && (
            <span className={'farm-margin-pill ' + (isNegative ? 'negative' : 'positive')}>
              {margin > 0 ? '+' : ''}{percent.format(margin)}%
            </span>
          )}
          <strong className={isNegative ? 'farm-negative' : 'farm-positive'}>{money(net)}</strong>
        </div>
      </div>
    </section>
  )
}
