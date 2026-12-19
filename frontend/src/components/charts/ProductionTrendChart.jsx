import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartColumn, ChartLine } from 'lucide-react'
import { Area, Bar, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { productionSeries } from '@/lib/productionSeries'
import SproutLoader from '@/components/common/SproutLoader'

export default function ProductionTrendChart({ query, config, label, dateFrom, dateTo, fmt }) {
  const { t, i18n } = useTranslation()
  const [bars, setBars] = useState(false)
  const [yieldMode, setYieldMode] = useState(false)
  if (!config) return null
  const meat = config.hasMeatYield && yieldMode
  const a = key => t('production.' + key)
  const { points, value, count, interval } = productionSeries(query.data || [], config.id, dateFrom, dateTo, meat)
  const recorded = points.filter(point => point.count)
  const peak = recorded.reduce((best, row) => !best || row.quantity > best.quantity ? row : best, null)
  const unit = meat ? 'kg' : config.unit
  const color = config.id === 'egg' ? '#b86a0b' : config.color
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    timeZone: 'UTC', year: 'numeric', month: interval === 'yearly' ? undefined : 'short',
    day: interval === 'daily' ? 'numeric' : undefined,
  })
  const dateLabel = date => dateFormat.format(new Date(date))
  const axisFormat = new Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 2 })
  const axisDate = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' })
  const ticks = { fill: '#526859', fontSize: 11 }
  const metric = meat ? a('meatYield') : label
  return <section className="prod-panel prod-trend">
    <div className="prod-row">
      <h2>{a('trend')} · {label}</h2>
      <div className="prod-row">
        {config.hasMeatYield && <div className="prod-toggle">
          <button aria-pressed={!yieldMode} onClick={() => setYieldMode(false)}>{a('quantity')}</button>
          <button aria-pressed={yieldMode} onClick={() => setYieldMode(true)}>{a('meatYield')}</button>
        </div>}
        <div className="prod-toggle">
          <button aria-pressed={!bars} aria-label={a('lineChart')} title={a('lineChart')} onClick={() => setBars(false)}><ChartLine size={17} /></button>
          <button aria-pressed={bars} aria-label={a('barChart')} title={a('barChart')} onClick={() => setBars(true)}><ChartColumn size={17} /></button>
        </div>
      </div>
    </div>
    {query.error ? <p role="alert">{query.error.message}</p> : query.isPending ? <SproutLoader label={t('common.loading')} /> :
      !points.length ? <p className="py-10 text-center">{metric} · {a('noMatches')}</p> : <>
        <div className="prod-summary">
          <div>{config.id === 'weight' ? t('animalPicker.averageWeight') : meat ? metric : a('total')}<strong>{fmt(value, unit)}</strong></div>
          <div>{a('peak')} · {dateLabel(peak.date)}<strong>{fmt(peak.quantity, unit)}</strong></div>
          <div>{a('records')}<strong>{fmt(count)}</strong></div>
          <div>{a(interval)} · {a('periods')}<strong>{fmt(recorded.length)} / {fmt(points.length)}</strong></div>
        </div>
        <ResponsiveContainer width="100%" height={245}>
          <ComposedChart data={points} margin={{ top: 10, right: 16, bottom: 5, left: 0 }} accessibilityLayer>
            <defs><linearGradient id="productionShade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.26} />
              <stop offset="100%" stopColor={color} stopOpacity={0.015} />
            </linearGradient></defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#dce7df" />
            <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} tick={ticks}
              tickFormatter={date => interval === 'daily' ? axisDate.format(new Date(date)) : dateLabel(date)} />
            <YAxis width={48} tickLine={false} axisLine={false} tick={ticks} tickFormatter={axisFormat.format}
              allowDecimals={unit !== 'head' && unit !== 'pcs'} />
            <Tooltip filterNull={false} cursor={{ stroke: color, fill: '#245c3a0d' }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload
                if (!active || !point) return null
                return <div className="rounded-xl border border-emerald-100/20 bg-[#0e3025f5] p-3 text-xs text-[#f5fbf3] shadow-xl">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#d7f0c7]">{dateLabel(point.date)}</span>
                  <strong className="mt-1 block text-sm font-bold text-white">{metric} · {point.count ? fmt(point.quantity, unit) : a('noEntry')}</strong>
                  {point.count > 0 && <span className="mt-0.5 block text-[#c9dfd2]">{a('records')} · {fmt(point.count)}</span>}
                </div>
              }} />
            {bars ? <Bar name={metric} dataKey="quantity" maxBarSize={48} radius={[5,5,0,0]} fill={color} isAnimationActive={false} />
              : <Area name={metric} dataKey="quantity" stroke={color} strokeWidth={2.6} fill="url(#productionShade)"
                dot={{ r: points.length > 40 ? 2 : 4, fill: color, stroke: 'white', strokeWidth: 1 }} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </>}
  </section>
}
