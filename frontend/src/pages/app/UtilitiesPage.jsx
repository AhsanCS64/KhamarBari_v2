import banner from '@/assets/banner-utilities.webp'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Plus, Search, Pencil, Trash2, Zap, AlertTriangle, Download,
  Wallet, Clock, TrendingUp,
} from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import {
  WorkspaceHero, WorkspaceKpi, WorkspacePager,
  wsTooltipStyle, wsTooltipLabelStyle, wsTooltipItemStyle,
} from '@/components/common/WorkspaceUI'
import UtilityDialog from '@/components/utilities/UtilityDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listUtilities, deleteUtility, getUtilitiesTotals } from '@/services/utilitiesService'
import { UTILITY_TYPES, BILL_STATUSES } from '@/lib/utilityOptions'

const PAGE_SIZE = 10

export default function UtilitiesPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState({ totalBills: 0, totalAmount: 0, unpaidCount: 0, unpaidAmount: 0, byType: {} })

  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [month, setMonth] = useState('')
  const [page, setPage] = useState(1)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })

  const refresh = async () => {
    setLoading(true); setError('')
    const { data, error } = await listUtilities({
      farmId: farm.id, branchId: selectedBranchId, search, type, status, month,
    })
    if (error) { setError(error); setLoading(false); return }
    setRows(data)
    const tot = await getUtilitiesTotals({ farmId: farm.id, branchId: selectedBranchId })
    setTotals(tot.data)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [farm.id, selectedBranchId, search, type, status, month])

  useEffect(() => { setPage(1) }, [search, type, status, month, selectedBranchId])

  const pageRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const monthlyData = useMemo(() => {
    const byMonth = {}
    rows.forEach((r) => {
      const m = r.billingPeriod?.slice(0, 7) || 'unknown'
      if (!byMonth[m]) byMonth[m] = { month: m, amount: 0, unpaid: 0 }
      byMonth[m].amount += r.amount
      if (r.status !== 'paid') byMonth[m].unpaid += r.amount
    })
    return Object.values(byMonth).sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-6)
  }, [rows])

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-US'
  const bdt = (n) => `৳${Number(n || 0).toLocaleString(locale)}`
  const compact = (n) => `৳${new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0)}`

  const onDelete = async () => {
    setConfirm((c) => ({ ...c, loading: true }))
    await deleteUtility(confirm.row.id)
    setConfirm({ open: false, row: null, loading: false })
    refresh()
  }

  const exportCsv = () => {
    const header = ['Period', 'Type', 'Provider', 'Meter', 'Prev', 'Current', 'Consumption', 'Amount', 'Due', 'Paid', 'Status']
    const lines = [header.join(',')]
    rows.forEach((r) => {
      lines.push([
        r.billingPeriod, r.type, `"${r.provider || ''}"`, r.meterNo || '',
        r.prevReading, r.currentReading, r.consumption, r.amount,
        r.dueDate || '', r.paidDate || '', r.status,
      ].join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `utilities-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={banner}
        eyebrow={t('overview.finance')}
        icon={Zap}
        title={t('sidebar.utilities')}
        description={t('utilities.subtitle')}
        theme="amber"
        actions={
          <>
            <Button variant="outline" className="ws-btn-glass" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" /> {t('common.export')}
            </Button>
            <Button className="ws-btn-primary" onClick={() => { setEditing(null); setDialogOpen(true) }}>
              <Plus className="h-4 w-4" /> {t('utilities.add')}
            </Button>
          </>
        }
      />

      <div className="ws-kpi-grid">
        <WorkspaceKpi label={t('utilities.totalBills')} value={totals.totalBills} tone="teal" icon={Zap} />
        <WorkspaceKpi label={t('utilities.totalAmount')} value={bdt(totals.totalAmount)} tone="emerald" icon={TrendingUp} />
        <WorkspaceKpi label={t('utilities.unpaidCount')} value={totals.unpaidCount} tone="warning" warning={totals.unpaidCount > 0} icon={Clock} />
        <WorkspaceKpi label={t('utilities.unpaidAmount')} value={bdt(totals.unpaidAmount)} tone="earth" warning={totals.unpaidAmount > 0} icon={Wallet} />
      </div>

      {monthlyData.length > 0 && (
        <div className="ws-panel">
          <h3 className="ws-panel-title mb-4"><Zap className="h-4 w-4 text-amber-600" />{t('utilities.monthlyTrend')}</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlyData} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} barGap={5}>
              <defs>
                <linearGradient id="utilTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#268764" />
                  <stop offset="100%" stopColor="#0f3e2c" />
                </linearGradient>
                <linearGradient id="utilUnpaid" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef6e84" />
                  <stop offset="100%" stopColor="#c43149" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 4" stroke="rgba(15,58,44,0.10)" vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#4c6558', fontSize: 12, fontWeight: 500 }} />
              <YAxis width={60} tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fill: '#5d7066', fontSize: 11 }} />
              <Tooltip formatter={(v) => bdt(v)} contentStyle={wsTooltipStyle} labelStyle={wsTooltipLabelStyle} itemStyle={wsTooltipItemStyle} cursor={{ fill: 'rgba(13,148,104,0.06)' }} />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} iconType="circle" />
              <Bar dataKey="amount" name={t('utilities.totalAmount')} fill="url(#utilTotal)" radius={[6, 6, 0, 0]} maxBarSize={42} />
              <Bar dataKey="unpaid" name={t('utilities.unpaidAmount')} fill="url(#utilUnpaid)" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="ws-toolbar">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-forest-700/50" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('utilities.searchPlaceholder')} className="pl-9" />
        </div>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">{t('utilities.allTypes')}</option>
          {UTILITY_TYPES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t('utilities.allStatuses')}</option>
          {BILL_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3" />
      </div>

      <div className="ws-table-card">
        {loading ? (
          <SproutLoader label={t('common.loading')} />
        ) : error ? (
          <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={error} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Zap}
            title={t('utilities.emptyTitle')}
            description={t('utilities.emptyDesc')}
            action={<Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4" /> {t('utilities.add')}</Button>}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>{t('utilities.billingPeriod')}</th>
                    <th>{t('utilities.type')}</th>
                    <th>{t('utilities.consumption')}</th>
                    <th className="text-right">{t('utilities.amount')}</th>
                    <th>{t('utilities.dueDate')}</th>
                    <th>{t('utilities.status')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const cfg = UTILITY_TYPES.find((u) => u.id === r.type)
                    const st = BILL_STATUSES.find((s) => s.id === r.status)
                    return (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap">
                          <span className="rounded-md bg-[#eef4eb] px-2 py-0.5 font-mono text-xs font-semibold text-forest-800">
                            {r.billingPeriod}
                          </span>
                        </td>
                        <td>
                          <div className="font-semibold text-forest-900">{cfg?.label || r.type}</div>
                          {r.provider && <div className="text-xs text-forest-700/60">{r.provider}</div>}
                        </td>
                        <td className="text-xs font-medium tabular-nums text-forest-800">
                          {r.consumption} {r.unit}
                        </td>
                        <td className="text-right font-bold tabular-nums text-forest-900">{bdt(r.amount)}</td>
                        <td className="text-xs text-forest-700/80">{r.dueDate || '—'}</td>
                        <td>
                          <span
                            className="ws-badge"
                            style={{ color: st?.color, background: `${st?.color}1A`, borderColor: `${st?.color}30` }}
                          >
                            {st?.label || r.status}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => { setEditing(r); setDialogOpen(true) }} className="ws-icon-btn" title={t('common.edit')} aria-label={t('common.edit')}>
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button onClick={() => setConfirm({ open: true, row: r, loading: false })} className="ws-icon-btn danger" title={t('common.delete')} aria-label={t('common.delete')}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <WorkspacePager
              page={page}
              totalPages={totalPages}
              label={`${t('common.page')} ${page} / ${totalPages}`}
              prevLabel={t('common.prev')}
              nextLabel={t('common.next')}
              onPrev={() => setPage((p) => p - 1)}
              onNext={() => setPage((p) => p + 1)}
            />
          </>
        )}
      </div>

      <UtilityDialog
        open={dialogOpen}
        onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditing(null) }}
        editing={editing}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(o) => setConfirm((c) => ({ ...c, open: o }))}
        title={t('utilities.deleteTitle')}
        description={t('utilities.deleteDesc')}
        confirmLabel={t('common.delete')}
        destructive
        loading={confirm.loading}
        onConfirm={onDelete}
      />
    </div>
  )
}
