import banner from '@/assets/banner-sales.webp'
import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Plus, Search, Pencil, Trash2, ShoppingCart, AlertTriangle, Download,
  TrendingUp, Wallet, Receipt, ShoppingBasket,
} from 'lucide-react'
import SalesChart from '@/components/sales/SalesChart'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { WorkspaceHero, WorkspaceKpi, WorkspacePager } from '@/components/common/WorkspaceUI'
import SaleDialog from '@/components/sales/SaleDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listSales, deleteSale, getSalesTotals } from '@/services/salesService'
import { SALE_ITEM_TYPES, PAYMENT_STATUSES } from '@/lib/saleOptions'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 10

export default function SalesPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)
  const queryClient = useQueryClient()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState({ revenue: 0, collected: 0, outstanding: 0, count: 0 })

  const [search, setSearch] = useState('')
  const [itemType, setItemType] = useState('all')
  const [paymentStatus, setPaymentStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })

  const refresh = async () => {
    setLoading(true)
    setError('')
    const { data, error } = await listSales({
      farmId: farm.id,
      branchId: selectedBranchId,
      search,
      itemType,
      paymentStatus,
      dateFrom,
      dateTo,
    })
    if (error) {
      setError(error)
      setLoading(false)
      return
    }
    setRows(data)
    const tot = await getSalesTotals({
      farmId: farm.id,
      branchId: selectedBranchId,
      dateFrom,
      dateTo,
    })
    setTotals(tot.data)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [farm.id, selectedBranchId, search, itemType, paymentStatus, dateFrom, dateTo])

  useEffect(() => {
    setPage(1)
  }, [search, itemType, paymentStatus, dateFrom, dateTo, selectedBranchId])

  const pageRows = useMemo(
    () => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [rows, page]
  )
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const bdt = (n) =>
    `৳${Number(n || 0).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}`

  const onDelete = async () => {
    setConfirm(c => ({ ...c, loading: true, error: '' }))
    const { error } = await deleteSale(confirm.row.id)
    if (error) {
      setConfirm(c => ({ ...c, loading: false, error }))
      return
    }
    setConfirm({ open: false, row: null, loading: false })
    for (const key of ['dashboard', 'animal-search', 'livestock-habitats', 'sale-stock']) {
      queryClient.invalidateQueries({ queryKey: [key, farm.id] })
    }
    window.dispatchEvent(new Event('khamar:enclosures-changed'))
    refresh()
  }

  const exportCsv = () => {
    const header = [
      'Date', 'Invoice', 'Item', 'Crop', 'Enclosure', 'Quantity', 'Unit', 'Unit Price',
      'Total', 'Paid', 'Outstanding', 'Buyer', 'Payment Status',
    ]
    const lines = [header.join(',')]
    rows.forEach((r) => {
      lines.push(
        [
          r.date,
          r.invoiceNo,
          r.itemType,
          `"${(r.cropName || '').replace(/"/g, '""')}"`,
          `"${(r.enclosureName || '').replace(/"/g, '""')}"`,
          r.quantity,
          r.unit,
          r.unitPrice,
          r.total,
          r.paidAmount,
          r.outstanding,
          `"${(r.buyer || '').replace(/"/g, '""')}"`,
          r.paymentStatus,
        ].join(',')
      )
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sales-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={banner}
        eyebrow={t('overview.finance')}
        icon={ShoppingBasket}
        title={t('sidebar.sales')}
        description={t('sales.subtitle')}
        theme="panorama"
        actions={
          <>
            <Button variant="outline" className="ws-btn-glass" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" /> {t('common.export')}
            </Button>
            <Button
              className="ws-btn-primary"
              onClick={() => {
                setEditing(null)
                setDialogOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> {t('sales.add')}
            </Button>
          </>
        }
      />

      <div className="ws-kpi-grid">
        <WorkspaceKpi label={t('sales.revenue')} value={bdt(totals.revenue)} tone="emerald" icon={TrendingUp} />
        <WorkspaceKpi label={t('sales.collected')} value={bdt(totals.collected)} tone="teal" icon={Wallet} />
        <WorkspaceKpi label={t('sales.outstanding')} value={bdt(totals.outstanding)} tone="earth" warning={totals.outstanding > 0} icon={Receipt} />
        <WorkspaceKpi label={t('sales.count')} value={totals.count} tone="plum" icon={ShoppingCart} />
      </div>

      {rows.length > 0 && !error && <SalesChart rows={rows} bdt={bdt} />}

      <div className="ws-toolbar">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-forest-700/50" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('sales.searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
          <option value="all">{t('sales.allItems')}</option>
          {SALE_ITEM_TYPES.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
        <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
          <option value="all">{t('sales.allStatuses')}</option>
          {PAYMENT_STATUSES.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-3" />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-3" />
      </div>

      <div className="ws-table-card">
        {loading ? (
          <SproutLoader label={t('common.loading')} />
        ) : error ? (
          <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={error} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title={t('sales.emptyTitle')}
            description={t('sales.emptyDesc')}
            action={
              <Button onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" /> {t('sales.add')}
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>{t('sales.date')}</th>
                    <th>{t('sales.invoice')}</th>
                    <th>{t('sales.item')}</th>
                    <th>{t('sales.buyer')}</th>
                    <th className="text-right">{t('sales.total')}</th>
                    <th className="text-right">{t('sales.outstanding')}</th>
                    <th>{t('sales.status')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const item = SALE_ITEM_TYPES.find((s) => s.id === r.itemType)
                    const status = PAYMENT_STATUSES.find((p) => p.id === r.paymentStatus)
                    return (
                      <tr key={r.id}>
                        <td className="text-forest-700/85 whitespace-nowrap">{r.date}</td>
                        <td>
                          <span className="rounded-md bg-[#eef4eb] px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
                            {r.invoiceNo}
                          </span>
                        </td>
                        <td>
                          <div className="font-semibold text-forest-900">{r.cropName || item?.label || r.itemType}</div>
                          <div className="text-xs text-forest-700/65">
                            {r.quantity} {r.unit} × {bdt(r.unitPrice)}
                          </div>
                          {r.enclosureName && (
                            <span className="ws-badge emerald mt-1 !py-0 !px-2 !text-[10px]">
                              Habitat: {r.enclosureName}
                            </span>
                          )}
                        </td>
                        <td className="text-forest-800">
                          <div className="font-medium">{r.buyer}</div>
                          {r.buyerContact && (
                            <div className="text-xs text-forest-700/60">{r.buyerContact}</div>
                          )}
                        </td>
                        <td className="text-right font-bold tabular-nums text-forest-900">{bdt(r.total)}</td>
                        <td className={cn('text-right font-bold tabular-nums', r.outstanding > 0 ? 'text-rose-600' : 'text-forest-700/50')}>
                          {bdt(r.outstanding)}
                        </td>
                        <td>
                          <span
                            className="ws-badge"
                            style={{ color: status?.color, background: `${status?.color}1A`, borderColor: `${status?.color}30` }}
                          >
                            {status?.label || r.paymentStatus}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => {
                                setEditing(r)
                                setDialogOpen(true)
                              }}
                              className="ws-icon-btn"
                              aria-label="Edit"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setConfirm({ open: true, row: r, loading: false })}
                              className="ws-icon-btn danger"
                              aria-label="Delete"
                            >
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

      <SaleDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o)
          if (!o) setEditing(null)
        }}
        editing={editing}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(o) => setConfirm((c) => ({ ...c, open: o }))}
        title={t('sales.deleteTitle')}
        description={t('sales.deleteDesc')}
        confirmLabel={t('common.delete')}
        destructive
        loading={confirm.loading}
        error={confirm.error}
        onConfirm={onDelete}
      />
    </div>
  )
}
