import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts'

const paid = '#14765B'
const due = '#EEAE4F'

function summarize(rows) {
  const monthly = new Set(rows.map(row => row.date.slice(0, 7))).size > 1
  const groups = new Map()
  for (const row of rows) {
    const date = row.date.slice(0, monthly ? 7 : 10)
    const group = groups.get(date) ?? { date, collected: 0, outstanding: 0, revenue: 0 }
    group.collected += Number(row.paidAmount)
    group.outstanding += Number(row.outstanding)
    group.revenue += Number(row.total)
    groups.set(date, group)
  }
  const periods = [...groups.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-6)
  const revenue = periods.reduce((sum, p) => sum + p.revenue, 0)
  const collected = periods.reduce((sum, p) => sum + p.collected, 0)
  return { monthly, periods, revenue, collected }
}

export default function SalesChart({ rows, bdt }) {
  const { t, i18n } = useTranslation()
  const { monthly, periods, revenue, collected } = useMemo(() => summarize(rows), [rows])
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-US'
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  const format = (key, short = false) => {
    const date = new Date(monthly ? key + '-01T00:00:00' : key + 'T00:00:00')
    return date.toLocaleDateString(locale, {
      month: 'short', day: monthly ? undefined : 'numeric', year: short ? undefined : 'numeric',
    })
  }
  const first = format(periods[0].date)
  const single = periods.length === 1
  const ratio = revenue ? collected / revenue : 0
  const percent = ratio.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 })
  const amounts = [
    { key: 'collected', color: paid, value: collected },
    { key: 'outstanding', color: due, value: revenue - collected },
  ]

  return (
    <section className="ws-panel !p-0 grid min-w-0 overflow-hidden lg:grid-cols-[minmax(0,1fr)_260px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-forest-900">{t(single ? 'sales.revenue' : monthly ? 'sales.monthlyTrend' : 'sales.dailyTrend')}</h3>
            <p className="mt-1 text-xs text-forest-700/70">
              {first}{!single && ' – ' + format(periods.at(-1).date)}
            </p>
          </div>
          <div className="flex gap-4 text-xs font-medium text-forest-700">
            {amounts.map(({ key, color }) => (
              <span key={key} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
                {t('sales.' + key)}
              </span>
            ))}
          </div>
        </div>
        {single ? (
          <div className="py-3">
            <p className="mb-3 text-2xl font-bold text-forest-900">{bdt(revenue)}</p>
            <div className="h-4 overflow-hidden rounded-full" style={{ background: revenue ? due : '#e4ede8' }}>
              <div className="h-full" style={{ width: ratio * 100 + '%', background: paid }} />
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={192}>
            <BarChart data={periods} maxBarSize={44} barCategoryGap="22%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
              <CartesianGrid strokeDasharray="4 5" stroke="#DFE9E3" vertical={false} />
              <XAxis dataKey="date" tickFormatter={key => format(key, true)} tickMargin={9} tickLine={false} axisLine={false} tick={{ fill: '#52685F', fontSize: 11 }} />
              <YAxis width={58} tickFormatter={v => '৳' + compact.format(v)} tickLine={false} axisLine={false} tick={{ fill: '#64786F', fontSize: 11 }} />
              <Tooltip cursor={{ fill: 'rgba(13,148,104,0.06)', radius: 8 }} content={({ payload }) => {
                const point = payload?.[0]?.payload
                return point && (
                  <div className="rounded-xl border border-emerald-100/20 bg-[#0e3025f5] p-3 text-xs text-[#f5fbf3] shadow-xl">
                    <strong className="text-[10.5px] font-bold uppercase tracking-wider text-[#d7f0c7]">{format(point.date)}</strong>
                    {['revenue', 'collected', 'outstanding'].map(key => (
                      <div key={key} className="mt-1.5 flex justify-between gap-5">
                        <span className="text-[#cde0d4]">{t('sales.' + key)}</span>
                        <b className="tabular-nums text-white">{bdt(point[key])}</b>
                      </div>
                    ))}
                  </div>
                )
              }} />
              <Bar dataKey="collected" stackId="sales" fill={paid} isAnimationActive={false}>
                {periods.map(p => <Cell key={p.date} radius={p.outstanding ? 0 : [6, 6, 0, 0]} />)}
              </Bar>
              <Bar dataKey="outstanding" stackId="sales" fill={due} radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4 border-t border-forest-100/70 bg-gradient-to-b from-[#f4f9f2] to-[#eef5ec] p-5 lg:flex-col lg:border-l lg:border-t-0">
        <div className="relative grid h-28 w-28 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true" fill="none" strokeWidth="9">
            <circle cx="50" cy="50" r="44" stroke={revenue ? due : '#e4ede8'} />
            <circle cx="50" cy="50" r="44" stroke={paid} pathLength="1" strokeDasharray={ratio + ' 1'} />
          </svg>
          <div className="text-center">
            <p className="text-xl font-bold text-forest-900">{revenue ? percent : '—'}</p>
            <p className="text-xs text-forest-700">{t('sales.collected')}</p>
          </div>
        </div>
        <dl className="grid flex-1 gap-2 text-xs text-forest-700 lg:w-full lg:flex-none">
          {amounts.map(({ key, color, value }) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-x-2">
              <dt className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{t('sales.' + key)}</dt>
              <dd className="text-sm font-semibold tabular-nums text-forest-900">{bdt(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
