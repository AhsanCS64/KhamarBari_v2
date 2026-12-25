import reportBanner from '@/assets/banner-reports.webp'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TrendingUp, TrendingDown, Wallet, ShoppingCart, Package, Users,
  Beef, DollarSign, BarChart3, AlertTriangle, Printer, Boxes,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
  PieChart, Pie, Cell,
} from 'recharts'
import { Button } from '@/components/ui/button'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ReportFilters from '@/components/reports/ReportFilters'
import {
  WorkspaceHero, WorkspaceKpi, WorkspaceMiniKpi,
  wsTooltipStyle, wsTooltipLabelStyle, wsTooltipItemStyle,
} from '@/components/common/WorkspaceUI'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import {
  getOverview, getProfitLoss, getExpensesBreakdown,
  getSalesReport, getProductionReport, getInventoryReport, getWorkersReport,
} from '@/services/reportsService'
import { EXPENSE_CATEGORIES } from '@/lib/expenseCategories'
import { SALE_ITEM_TYPES } from '@/lib/saleOptions'
import { PRODUCTION_TYPES } from '@/lib/productionTypes'
import { INVENTORY_CATEGORIES } from '@/lib/inventoryOptions'
import { cn } from '@/lib/utils'
import { reportPeriod } from '@/lib/reportFinance'

const TABS = [
  { id: 'overview',   label: 'reports.overview',   icon: BarChart3 },
  { id: 'profitLoss', label: 'reports.profitLoss', icon: TrendingUp },
  { id: 'expenses',   label: 'reports.expenses',   icon: Wallet },
  { id: 'sales',      label: 'reports.sales',      icon: ShoppingCart },
  { id: 'production', label: 'reports.production', icon: Package },
  { id: 'inventory',  label: 'reports.inventory',  icon: Boxes },
  { id: 'workers',    label: 'reports.workers',    icon: Users },
]

export default function ReportsPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)

  const [dateFrom, setDateFrom] = useState(() => reportPeriod('thisMonth').from)
  const [dateTo, setDateTo] = useState(() => reportPeriod('thisMonth').to)
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [data, setData] = useState({})

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-US'
  const bdt = (n) => `৳${Number(n || 0).toLocaleString(locale)}`
  const compact = (n) => `৳${new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0)}`

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    const params = { farmId: farm?.id, branchId: selectedBranchId, dateFrom, dateTo }

    Promise.all([
      getOverview(params),
      getProfitLoss(params),
      getExpensesBreakdown(params),
      getSalesReport(params),
      getProductionReport(params),
      getInventoryReport(params),
      getWorkersReport(params),
    ])
      .then(([ov, pl, ex, sa, pr, iv, wk]) => {
        if (cancelled) return
        const firstError = [ov, pl, ex, sa, pr, iv, wk].find((r) => r.error)
        if (firstError) {
          setError(firstError.error)
          setLoading(false)
          return
        }
        setData({
          overview: ov.data,
          profitLoss: pl.data,
          expenses: ex.data,
          sales: sa.data,
          production: pr.data,
          inventory: iv.data,
          workers: wk.data,
        })
        setLoading(false)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e?.message || 'Failed to load reports')
        setLoading(false)
      })

    return () => { cancelled = true }
  }, [farm?.id, selectedBranchId, dateFrom, dateTo])

  const exportCsv = () => {
    let header = []
    let rows = []

    if (tab === 'profitLoss') {
      header = ['Month', 'Revenue', 'Collected', 'Expense entries', 'Utilities', 'Worker payments', 'Total expenditure', 'Net income']
      rows = data.profitLoss.map((r) => [
        r.month, r.revenue, r.collected, r.expenses, r.utilities, r.workerPayments, r.totalExpenditure, r.profit,
      ])
    } else if (tab === 'expenses') {
      header = ['Category', 'Amount', 'Count']
      rows = data.expenses.categories.map((r) => [r.category, r.amount, r.count])
    } else if (tab === 'sales') {
      header = ['Item Type', 'Revenue', 'Collected', 'Count']
      rows = data.sales.items.map((r) => [r.itemType, r.revenue, r.collected, r.count])
    } else if (tab === 'production') {
      header = ['Type', 'Quantity', 'Unit', 'Records']
      rows = data.production.types.map((r) => [r.type, r.quantity, r.unit, r.count])
    } else if (tab === 'inventory') {
      header = ['Category', 'Items', 'Value']
      rows = data.inventory.categories.map((r) => [r.category, r.items, r.value])
    } else if (tab === 'workers') {
      header = ['Payment type', 'Amount']
      rows = [...Object.entries(data.workers.paidByType), ['Total paid (excluding deductions)', data.workers.totalPaid]]
    } else {
      header = ['Metric', 'Value']
      rows = Object.entries(data.overview).filter(([, v]) => typeof v !== 'object')
    }

    const lines = [header.join(','), ...rows.map((r) => r.join(','))]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `report-${tab}-${dateFrom}-to-${dateTo}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={reportBanner}
        eyebrow={farm?.name || t('overview.workspace')}
        icon={BarChart3}
        title={t('sidebar.reports')}
        description={t('reports.subtitle')}
        theme="teal"
        actions={
          <Button variant="outline" className="ws-btn-glass" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> {t('reports.print')}
          </Button>
        }
      />

      {loading ? (
        <div className="ws-panel py-12">
          <SproutLoader label={t('common.loading')} />
        </div>
      ) : error ? (
        <div className="ws-panel">
          <EmptyState
            icon={AlertTriangle}
            title={t('errors.generic')}
            description={error}
            action={<Button onClick={() => window.location.reload()}>{t('common.retry')}</Button>}
          />
        </div>
      ) : (
        <>
          <ReportFilters
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onExport={exportCsv}
            canExport
          />

          <div className="ws-tabs print:hidden" role="tablist" aria-label={t('sidebar.reports')}>
            {TABS.map((tb) => {
              const Icon = tb.icon
              const active = tab === tb.id
              return (
                <button
                  key={tb.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  onClick={() => setTab(tb.id)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t(tb.label)}
                </button>
              )
            })}
          </div>

          {(tab === 'overview' || tab === 'profitLoss') && (
            <p className="ws-notice info">{t('reports.incomeBasis')}</p>
          )}
          {tab === 'overview' && <OverviewTab data={data.overview} bdt={bdt} t={t} />}
          {tab === 'profitLoss' && <ProfitLossTab data={data.profitLoss} bdt={bdt} compact={compact} t={t} />}
          {tab === 'expenses' && <ExpensesTab data={data.expenses} bdt={bdt} t={t} />}
          {tab === 'sales' && <SalesTab data={data.sales} bdt={bdt} compact={compact} t={t} />}
          {tab === 'production' && <ProductionTab data={data.production} t={t} />}
          {tab === 'inventory' && <InventoryTab data={data.inventory} bdt={bdt} t={t} />}
          {tab === 'workers' && <WorkersTab data={data.workers} bdt={bdt} t={t} />}
        </>
      )}
    </div>
  )
}

/* ─────────── TAB COMPONENTS ─────────── */

function OverviewTab({ data, bdt, t }) {
  const occupancyPct = data.capacity ? Math.min(100, Math.round((data.occupancy / data.capacity) * 100)) : 0
  const collectionPct = data.revenue > 0 ? Math.min(100, Math.round((data.collected / data.revenue) * 100)) : 0
  return (
    <div className="space-y-4">
      <div className="ws-kpi-grid">
        <WorkspaceKpi icon={TrendingUp} label={t('reports.revenue')} value={bdt(data.revenue)} tone="emerald" />
        <WorkspaceKpi icon={TrendingDown} label={t('reports.totalExpenditure')} value={bdt(data.totalExpenditure)} tone="earth" />
        <WorkspaceKpi
          icon={DollarSign}
          label={t('reports.netProfit')}
          value={bdt(data.netProfit)}
          tone={data.netProfit >= 0 ? 'teal' : 'danger'}
          warning={data.netProfit < 0}
        />
        <WorkspaceKpi icon={Beef} label={t('reports.animals')} value={Number(data.animals || 0).toLocaleString()} tone="default" />
      </div>
      <div className="ws-kpi-grid">
        <WorkspaceMiniKpi
          label={t('reports.collected')}
          value={bdt(data.collected)}
          footer={data.revenue > 0 && (
            <div className="ws-meter mt-2.5"><i style={{ width: `${collectionPct}%`, background: '#0d9468' }} /></div>
          )}
        />
        <WorkspaceMiniKpi label={t('reports.receivables')} value={bdt(data.receivables)} warning={data.receivables > 0} />
        <WorkspaceMiniKpi label={t('reports.profitMargin')} value={`${data.profitMargin.toFixed(1)}%`} warning={data.profitMargin < 0} />
        <WorkspaceMiniKpi label={t('reports.inventoryValue')} value={bdt(data.inventoryValue)} />
      </div>
      <div className="ws-kpi-grid cols-5">
        <WorkspaceMiniKpi label={t('reports.activeWorkers')} value={`${data.activeWorkers} / ${data.totalWorkers}`} />
        <WorkspaceMiniKpi label={t('reports.monthlySalary')} value={bdt(data.monthlySalary)} />
        <WorkspaceMiniKpi label={t('reports.lowStock')} value={data.lowStockCount} warning={data.lowStockCount > 0} />
        <WorkspaceMiniKpi label={t('reports.enclosures')} value={data.enclosures} />
        <WorkspaceMiniKpi
          label={t('reports.occupancy')}
          value={`${data.occupancy.toLocaleString()} / ${data.capacity.toLocaleString()}`}
          footer={
            <div className="ws-meter mt-2.5">
              <i style={{ width: `${occupancyPct}%`, background: occupancyPct > 90 ? '#d94661' : occupancyPct > 75 ? '#dc8d1a' : '#0d9468' }} />
            </div>
          }
        />
      </div>
    </div>
  )
}

function ProfitLossTab({ data, bdt, compact, t }) {
  if (!data || data.length === 0) return <div className="ws-panel"><EmptyState icon={TrendingUp} title={t('reports.noData')} /></div>
  return (
    <div className="space-y-4">
      <div className="ws-panel">
        <h3 className="ws-panel-title mb-4"><BarChart3 className="h-4 w-4 text-emerald-700" />{t('reports.pnlTrend')}</h3>
        <ResponsiveContainer width="100%" height={310}>
          <BarChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} barGap={4}>
            <defs>
              <linearGradient id="rpRev" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#26cf96" />
                <stop offset="100%" stopColor="#0b8d66" />
              </linearGradient>
              <linearGradient id="rpExp" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f4ac58" />
                <stop offset="100%" stopColor="#d46b24" />
              </linearGradient>
              <linearGradient id="rpProfit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a7a5c" />
                <stop offset="100%" stopColor="#0f3e2c" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="4 4" stroke="rgba(15,58,44,0.10)" vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#4c6558', fontSize: 12, fontWeight: 500 }} />
            <YAxis width={60} tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fill: '#5d7066', fontSize: 11 }} />
            <Tooltip formatter={(v) => bdt(v)} contentStyle={wsTooltipStyle} labelStyle={wsTooltipLabelStyle} itemStyle={wsTooltipItemStyle} cursor={{ fill: 'rgba(13,148,104,0.06)' }} />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} iconType="circle" />
            <Bar dataKey="revenue" name={t('reports.revenue')} fill="url(#rpRev)" radius={[6, 6, 0, 0]} maxBarSize={36} />
            <Bar dataKey="totalExpenditure" name={t('reports.totalExpenditure')} fill="url(#rpExp)" radius={[6, 6, 0, 0]} maxBarSize={36} />
            <Bar dataKey="profit" name={t('reports.netProfit')} fill="url(#rpProfit)" radius={[6, 6, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="ws-table-card overflow-x-auto">
        <table className="ws-table min-w-[780px]">
          <thead>
            <tr>
              <th>{t('reports.month')}</th>
              <th className="text-right">{t('reports.revenue')}</th>
              <th className="text-right">{t('reports.collected')}</th>
              <th className="text-right">{t('reports.expenseEntries')}</th>
              <th className="text-right">{t('reports.utilities')}</th>
              <th className="text-right">{t('reports.workerPayments')}</th>
              <th className="text-right">{t('reports.totalExpenditure')}</th>
              <th className="text-right">{t('reports.netProfit')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.month}>
                <td className="font-semibold text-forest-900">{r.month}</td>
                <td className="text-right tabular-nums text-emerald-800">{bdt(r.revenue)}</td>
                <td className="text-right tabular-nums">{bdt(r.collected)}</td>
                <td className="text-right tabular-nums">{bdt(r.expenses)}</td>
                <td className="text-right tabular-nums">{bdt(r.utilities)}</td>
                <td className="text-right tabular-nums">{bdt(r.workerPayments)}</td>
                <td className="text-right tabular-nums">{bdt(r.totalExpenditure)}</td>
                <td className={cn('text-right font-bold tabular-nums', r.profit < 0 ? 'text-rose-600' : 'text-forest-900')}>
                  <span className={cn('ws-badge', r.profit < 0 ? 'coral' : 'emerald')}>{bdt(r.profit)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ExpensesTab({ data, bdt, t }) {
  if (!data || data.categories.length === 0) return <div className="ws-panel"><EmptyState icon={Wallet} title={t('reports.noData')} /></div>
  const colors = EXPENSE_CATEGORIES.reduce((acc, c) => { acc[c.id] = c.color; return acc }, {})
  const total = data.total || 0
  const pieData = data.categories.map((c) => ({
    name: EXPENSE_CATEGORIES.find((x) => x.id === c.category)?.label || c.category,
    value: c.amount,
    color: colors[c.category] || '#7c8f83',
  }))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="ws-panel">
        <h3 className="ws-panel-title mb-3"><Wallet className="h-4 w-4 text-amber-700" />{t('reports.byCategory')}</h3>
        <div className="relative">
          <ResponsiveContainer width="100%" height={290}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={68} outerRadius={106} paddingAngle={3} stroke="#fff" strokeWidth={2}>
                {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={(v) => bdt(v)} contentStyle={wsTooltipStyle} itemStyle={wsTooltipItemStyle} />
              <Legend wrapperStyle={{ fontSize: 11.5 }} iconType="circle" />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-x-0 top-[41%] flex flex-col items-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700/60">{t('expenses.total')}</span>
            <strong className="text-base font-bold text-forest-900 tabular-nums">{bdt(total)}</strong>
          </div>
        </div>
      </div>
      <div className="ws-table-card overflow-hidden">
        <table className="ws-table">
          <thead>
            <tr>
              <th>{t('expenses.category')}</th>
              <th className="text-right">{t('expenses.count')}</th>
              <th className="text-right">{t('expenses.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {data.categories.map((c) => {
              const cat = EXPENSE_CATEGORIES.find((x) => x.id === c.category)
              const share = total > 0 ? Math.round((c.amount / total) * 100) : 0
              return (
                <tr key={c.category}>
                  <td>
                    <div className="flex items-center gap-2 font-medium text-forest-900">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat?.color || '#7c8f83' }} />
                      <span>{cat?.label || c.category}</span>
                      <span className="ml-auto text-[11px] font-semibold text-forest-700/55 tabular-nums">{share}%</span>
                    </div>
                    <div className="ws-meter mt-1.5">
                      <i style={{ width: `${share}%`, background: cat?.color || '#7c8f83' }} />
                    </div>
                  </td>
                  <td className="text-right tabular-nums text-forest-700/80">{c.count}</td>
                  <td className="text-right font-semibold tabular-nums text-forest-900">{bdt(c.amount)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className="font-bold text-forest-900" colSpan={2}>{t('expenses.total')}</td>
              <td className="text-right text-base font-bold tabular-nums text-forest-900">{bdt(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

function SalesTab({ data, bdt, compact, t }) {
  if (!data || data.items.length === 0) return <div className="ws-panel"><EmptyState icon={ShoppingCart} title={t('reports.noData')} /></div>
  const chartData = data.items.map((i) => ({
    name: SALE_ITEM_TYPES.find((x) => x.id === i.itemType)?.label || i.itemType,
    revenue: i.revenue,
    collected: i.collected,
  }))
  return (
    <div className="space-y-4">
      <div className="ws-panel">
        <h3 className="ws-panel-title mb-4"><ShoppingCart className="h-4 w-4 text-emerald-700" />{t('reports.byItemType')}</h3>
        <ResponsiveContainer width="100%" height={270}>
          <BarChart data={chartData} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} barGap={5}>
            <defs>
              <linearGradient id="rpSalesRev" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#26cf96" />
                <stop offset="100%" stopColor="#0b8d66" />
              </linearGradient>
              <linearGradient id="rpSalesCol" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a7a5c" />
                <stop offset="100%" stopColor="#0f3e2c" />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="4 4" stroke="rgba(15,58,44,0.10)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#4c6558', fontSize: 12, fontWeight: 500 }} />
            <YAxis width={60} tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fill: '#5d7066', fontSize: 11 }} />
            <Tooltip formatter={(v) => bdt(v)} contentStyle={wsTooltipStyle} labelStyle={wsTooltipLabelStyle} itemStyle={wsTooltipItemStyle} cursor={{ fill: 'rgba(13,148,104,0.06)' }} />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} iconType="circle" />
            <Bar dataKey="revenue" name={t('reports.revenue')} fill="url(#rpSalesRev)" radius={[6, 6, 0, 0]} maxBarSize={42} />
            <Bar dataKey="collected" name={t('reports.collected')} fill="url(#rpSalesCol)" radius={[6, 6, 0, 0]} maxBarSize={42} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="ws-table-card overflow-x-auto">
        <table className="ws-table">
          <thead>
            <tr>
              <th>{t('sales.item')}</th>
              <th className="text-right">{t('reports.revenue')}</th>
              <th className="text-right">{t('reports.collected')}</th>
              <th className="text-right">{t('sales.count')}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((i) => {
              const pct = i.revenue > 0 ? Math.min(100, Math.round((i.collected / i.revenue) * 100)) : 0
              return (
                <tr key={i.itemType}>
                  <td className="font-semibold text-forest-900">
                    <div>{SALE_ITEM_TYPES.find((x) => x.id === i.itemType)?.label || i.itemType}</div>
                    <div className="ws-meter mt-1.5 max-w-[140px]">
                      <i style={{ width: `${pct}%`, background: '#0d9468' }} />
                    </div>
                  </td>
                  <td className="text-right tabular-nums">{bdt(i.revenue)}</td>
                  <td className="text-right font-semibold tabular-nums text-emerald-800">{bdt(i.collected)}</td>
                  <td className="text-right tabular-nums"><span className="ws-badge neutral">{i.count}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ProductionTab({ data, t }) {
  if (!data || data.types.length === 0) return <div className="ws-panel"><EmptyState icon={Package} title={t('reports.noData')} /></div>
  return (
    <div className="ws-table-card overflow-x-auto">
      <table className="ws-table">
        <thead>
          <tr>
            <th>{t('production.type')}</th>
            <th className="text-right">{t('production.quantity')}</th>
            <th className="text-right">{t('production.unit')}</th>
            <th className="text-right">{t('common.count')}</th>
          </tr>
        </thead>
        <tbody>
          {data.types.map((r) => {
            const cfg = PRODUCTION_TYPES.find((x) => x.id === r.type)
            return (
              <tr key={r.type}>
                <td>
                  <span className="inline-flex items-center gap-2 font-semibold text-forest-900">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: cfg?.color || '#0d9468' }} />
                    {cfg?.label || r.type}
                  </span>
                </td>
                <td className="text-right font-bold tabular-nums text-forest-900">{r.quantity}</td>
                <td className="text-right text-forest-700/75">{r.unit}</td>
                <td className="text-right tabular-nums"><span className="ws-badge neutral">{r.count}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function InventoryTab({ data, bdt, t }) {
  if (!data || data.categories.length === 0) return <div className="ws-panel"><EmptyState icon={Package} title={t('reports.noData')} /></div>
  return (
    <div className="space-y-4">
      <div className="ws-kpi-grid">
        <WorkspaceKpi icon={Boxes} label={t('reports.totalItems')} value={data.totalItems} tone="default" />
        <WorkspaceKpi icon={DollarSign} label={t('reports.inventoryValue')} value={bdt(data.totalValue)} tone="emerald" />
        <WorkspaceKpi icon={AlertTriangle} label={t('reports.lowStock')} value={data.lowStock} warning={data.lowStock > 0} tone="amber" />
        <WorkspaceKpi icon={Package} label={t('reports.expiring')} value={data.expiring + data.expired} warning={data.expiring + data.expired > 0} tone="amber" />
      </div>
      <div className="ws-table-card overflow-x-auto">
        <table className="ws-table">
          <thead>
            <tr>
              <th>{t('inventory.category')}</th>
              <th className="text-right">{t('reports.items')}</th>
              <th className="text-right">{t('reports.value')}</th>
            </tr>
          </thead>
          <tbody>
            {data.categories.map((c) => {
              const cat = INVENTORY_CATEGORIES.find((x) => x.id === c.category)
              const share = data.totalValue > 0 ? Math.round((c.value / data.totalValue) * 100) : 0
              return (
                <tr key={c.category}>
                  <td>
                    <div className="flex items-center gap-2 font-semibold text-forest-900">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat?.color || '#1c768e' }} />
                      <span>{cat?.label || c.category}</span>
                      <span className="ml-auto text-[11px] font-semibold text-forest-700/55 tabular-nums">{share}%</span>
                    </div>
                    <div className="ws-meter mt-1.5">
                      <i style={{ width: `${share}%`, background: cat?.color || '#1c768e' }} />
                    </div>
                  </td>
                  <td className="text-right tabular-nums"><span className="ws-badge neutral">{c.items}</span></td>
                  <td className="text-right font-bold tabular-nums text-forest-900">{bdt(c.value)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function WorkersTab({ data, bdt, t }) {
  if (!data) return null
  return (
    <div className="space-y-4">
      <div className="ws-kpi-grid">
        <WorkspaceKpi icon={Users} label={t('reports.totalWorkers')} value={data.totalWorkers} tone="default" />
        <WorkspaceKpi icon={Users} label={t('reports.activeWorkers')} value={data.activeWorkers} tone="emerald" />
        <WorkspaceKpi icon={Wallet} label={t('reports.monthlySalary')} value={bdt(data.monthlySalary)} tone="teal" />
        <WorkspaceKpi icon={DollarSign} label={t('reports.totalPaid')} value={bdt(data.totalPaid)} tone="earth" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="ws-panel">
          <h3 className="ws-panel-title mb-3"><Users className="h-4 w-4 text-emerald-700" />{t('reports.attendance')}</h3>
          <ul className="space-y-2 text-sm">
            {Object.entries(data.attendanceByStatus).map(([status, count]) => (
              <li key={status} className="flex items-center justify-between rounded-xl border border-forest-100/70 bg-[#f9fbf8] px-3.5 py-2.5">
                <span className="font-medium capitalize text-forest-800">{status.replace('_', ' ')}</span>
                <span className="ws-badge emerald tabular-nums">{count}</span>
              </li>
            ))}
            {Object.keys(data.attendanceByStatus).length === 0 && (
              <li className="py-4 text-center text-xs text-forest-700/60">{t('reports.noData')}</li>
            )}
          </ul>
        </div>
        <div className="ws-panel">
          <h3 className="ws-panel-title mb-3"><Wallet className="h-4 w-4 text-amber-700" />{t('reports.payments')}</h3>
          <ul className="space-y-2 text-sm">
            {Object.entries(data.paidByType).map(([type, amount]) => (
              <li key={type} className="flex items-center justify-between rounded-xl border border-forest-100/70 bg-[#f9fbf8] px-3.5 py-2.5">
                <span className="font-medium capitalize text-forest-800">{type}</span>
                <span className="font-bold tabular-nums text-forest-900">{bdt(amount)}</span>
              </li>
            ))}
            {Object.keys(data.paidByType).length === 0 && (
              <li className="py-4 text-center text-xs text-forest-700/60">{t('reports.noData')}</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  )
}
