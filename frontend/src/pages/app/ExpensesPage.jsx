import banner from '@/assets/banner-expenses.webp'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Download, Filter, Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import EmptyState from '@/components/common/EmptyState'
import SproutLoader from '@/components/common/SproutLoader'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import {
  WorkspaceHero, WorkspaceKpi, WorkspacePager,
  wsTooltipStyle, wsTooltipItemStyle,
} from '@/components/common/WorkspaceUI'
import ExpenseDialog from '@/components/expenses/ExpenseDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { deleteExpense, getExpenseTotals, listExpenses } from '@/services/expensesService'
import { EXPENSE_CATEGORIES } from '@/lib/expenseCategories'

const PAGE_SIZE = 10

export default function ExpensesPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((state) => state.farm)
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState({ total: 0, count: 0, byCategory: {} })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })

  const requestId = useRef(0)
  const refresh = async () => {
    const request = ++requestId.current
    setLoading(true)
    setError('')
    const filters = { farmId: farm?.id, branchId: selectedBranchId, search, category, dateFrom, dateTo }
    const result = await listExpenses(filters)
    if (request !== requestId.current) return
    if (result.error) {
      setError(result.error)
      setLoading(false)
      return
    }
    setRows(result.data || [])
    const summary = await getExpenseTotals({ farmId: farm?.id, branchId: selectedBranchId, dateFrom, dateTo })
    if (request !== requestId.current) return
    setTotals(summary.data || { total: 0, count: 0, byCategory: {} })
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [farm?.id, selectedBranchId, search, category, dateFrom, dateTo])
  useEffect(() => { setPage(1) }, [search, category, dateFrom, dateTo, selectedBranchId])

  const chartData = useMemo(() => Object.entries(totals.byCategory)
    .map(([id, value]) => {
      const item = EXPENSE_CATEGORIES.find((entry) => entry.id === id)
      return { name: item?.label || id, value, color: item?.color || '#6b8371' }
    })
    .sort((a, b) => b.value - a.value), [totals.byCategory])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const money = (value) => `৳${Number(value || 0).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}`

  const exportCsv = () => {
    const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
    const csvRows = [
      ['Date', 'Title', 'Category', 'Amount', 'Payment method', 'Paid by', 'Supplier'].join(','),
      ...rows.map((row) => [row.date, quote(row.title), row.category, row.amount, row.paymentMethod, quote(row.paidBy), quote(row.supplier)].join(',')),
    ]
    const url = URL.createObjectURL(new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `expenses-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleDelete = async () => {
    setConfirm((current) => ({ ...current, loading: true }))
    const result = await deleteExpense(confirm.row.id)
    if (result.error) {
      setError(result.error)
      setConfirm({ open: false, row: null, loading: false })
      return
    }
    setConfirm({ open: false, row: null, loading: false })
    await refresh()
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={banner}
        eyebrow={t('overview.finance')}
        icon={Wallet}
        title={t('sidebar.expenses')}
        description={t('expenses.subtitle')}
        theme="amber"
        actions={
          <>
            <Button variant="outline" className="ws-btn-glass" onClick={exportCsv} disabled={!rows.length}>
              <Download className="h-4 w-4" />{t('common.export')}
            </Button>
            <Button className="ws-btn-primary" onClick={() => { setEditing(null); setDialogOpen(true) }}>
              <Plus className="h-4 w-4" />{t('expenses.add')}
            </Button>
          </>
        }
      />

      <section className="ws-kpi-grid cols-3">
        <WorkspaceKpi icon={Wallet} label={t('expenses.total')} value={money(totals.total)} tone="earth" />
        <WorkspaceKpi icon={Filter} label={t('expenses.count')} value={totals.count} tone="teal" />
        <WorkspaceKpi icon={AlertTriangle} label={t('expenses.topCategory')} value={chartData[0]?.name || '—'} tone="amber" />
      </section>

      <section className="ws-toolbar">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-700/50" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('expenses.searchPlaceholder')} className="pl-9" />
        </div>
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">{t('expenses.allCategories')}</option>
          {EXPENSE_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <label className="sr-only" htmlFor="expense-date-from">Date from</label>
        <Input id="expense-date-from" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="w-auto" />
        <label className="sr-only" htmlFor="expense-date-to">Date to</label>
        <Input id="expense-date-to" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="w-auto" />
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(280px,0.82fr)_minmax(0,1.78fr)]">
        <div className="ws-panel">
          <h2 className="ws-panel-title mb-3"><Wallet className="h-4 w-4 text-amber-700" />{t('expenses.byCategory')}</h2>
          {chartData.length ? (
            <div className="relative">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={3} stroke="#fff" strokeWidth={2}>
                    {chartData.map((item) => <Cell key={item.name} fill={item.color} />)}
                  </Pie>
                  <Tooltip formatter={(value) => money(value)} contentStyle={wsTooltipStyle} itemStyle={wsTooltipItemStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 top-[39%] flex flex-col items-center text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700/60">{t('expenses.total')}</span>
                <strong className="text-sm font-bold text-forest-900 tabular-nums">{money(totals.total)}</strong>
              </div>
            </div>
          ) : (
            <div className="flex h-[240px] items-center justify-center text-sm text-forest-700/60">{t('empty.noExpenses')}</div>
          )}
        </div>

        <div className="ws-table-card">
          {loading ? (
            <SproutLoader label={t('common.loading')} />
          ) : error ? (
            <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={error} />
          ) : !rows.length ? (
            <EmptyState icon={Wallet} title={t('expenses.emptyTitle')} description={t('expenses.emptyDesc')} action={<Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4" />{t('expenses.add')}</Button>} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="ws-table">
                  <thead>
                    <tr>
                      <th>{t('expenses.date')}</th>
                      <th>{t('expenses.title')}</th>
                      <th>{t('expenses.category')}</th>
                      <th className="text-right">{t('expenses.amount')}</th>
                      <th>{t('expenses.paymentMethod')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => {
                      const item = EXPENSE_CATEGORIES.find((entry) => entry.id === row.category)
                      return (
                        <tr key={row.id}>
                          <td className="whitespace-nowrap text-forest-700/85">{row.date}</td>
                          <td>
                            <div className="font-semibold text-forest-900">{row.title}</div>
                            {row.supplier && <span className="mt-0.5 block text-xs text-forest-700/60">{row.supplier}</span>}
                          </td>
                          <td>
                            <span className="ws-badge neutral">
                              <span className="h-2 w-2 rounded-full" style={{ background: item?.color || '#6b8371' }} />
                              {item?.label || row.category}
                            </span>
                          </td>
                          <td className="text-right font-bold tabular-nums text-forest-900">{money(row.amount)}</td>
                          <td>
                            <span className="rounded-md bg-[#eef4eb] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-forest-800">
                              {row.paymentMethod}
                            </span>
                          </td>
                          <td className="text-right">
                            <div className="flex justify-end gap-1">
                              <button onClick={() => { setEditing(row); setDialogOpen(true) }} className="ws-icon-btn" aria-label="Edit expense"><Pencil className="h-4 w-4" /></button>
                              <button onClick={() => setConfirm({ open: true, row, loading: false })} className="ws-icon-btn danger" aria-label="Delete expense"><Trash2 className="h-4 w-4" /></button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={3} className="text-xs font-bold uppercase tracking-wider text-forest-700/75">{t('expenses.pageTotal')}</td>
                      <td className="text-right text-base font-bold tabular-nums text-forest-900">{money(pageRows.reduce((sum, row) => sum + row.amount, 0))}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <WorkspacePager
                page={currentPage}
                totalPages={totalPages}
                label={`${t('common.page')} ${currentPage} / ${totalPages}`}
                prevLabel={t('common.prev')}
                nextLabel={t('common.next')}
                onPrev={() => setPage(currentPage - 1)}
                onNext={() => setPage(currentPage + 1)}
              />
            </>
          )}
        </div>
      </section>

      <ExpenseDialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditing(null) }} editing={editing} onSaved={refresh} />
      <ConfirmDialog open={confirm.open} onOpenChange={(open) => setConfirm((current) => ({ ...current, open }))} title={t('expenses.deleteTitle')} description={t('expenses.deleteDesc')} confirmLabel={t('common.delete')} destructive loading={confirm.loading} onConfirm={handleDelete} />
    </div>
  )
}
