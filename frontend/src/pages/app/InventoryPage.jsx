import banner from '@/assets/banner-inventory.webp'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Plus, Search, Pencil, Trash2, Package, AlertTriangle, Download,
  TrendingUp, Clock, ArrowRightLeft, History, Boxes,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { WorkspaceHero, WorkspaceKpi, WorkspacePager } from '@/components/common/WorkspaceUI'
import ItemDialog from '@/components/inventory/ItemDialog'
import MovementDialog from '@/components/inventory/MovementDialog'
import MovementHistoryDialog from '@/components/inventory/MovementHistoryDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listItems, deleteItem, getInventoryTotals } from '@/services/inventoryService'
import { INVENTORY_CATEGORIES, STOCK_FILTERS } from '@/lib/inventoryOptions'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 10

export default function InventoryPage() {
  const { t, i18n } = useTranslation()
  const [params] = useSearchParams()
  const itemId = params.get('item')
  const farm = useAuthStore((s) => s.farm)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState({ totalItems: 0, totalValue: 0, lowStock: 0, expiring: 0, expired: 0 })

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [itemDialog, setItemDialog] = useState({ open: false, editing: null })
  const [movementDialog, setMovementDialog] = useState({ open: false, item: null })
  const [historyDialog, setHistoryDialog] = useState({ open: false, item: null })
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })
  const latestLoad = useRef(0)

  const refresh = useCallback(async () => {
    const load = ++latestLoad.current
    setLoading(true)
    setError('')
    const scope = { farmId: farm.id, branchId: selectedBranchId }
    const { data, error } = await listItems({
      ...scope, ...(itemId ? { itemId } : { search, category, stockStatus: stockFilter }),
    })
    if (load !== latestLoad.current) return
    if (error) { setError(error); setLoading(false); return }
    setRows(data)
    const tot = await getInventoryTotals(scope)
    if (load !== latestLoad.current) return
    setTotals(tot.data)
    setLoading(false)
  }, [farm.id, selectedBranchId, search, category, stockFilter, itemId])

  useEffect(() => {
    refresh()
    return () => { latestLoad.current += 1 }
  }, [refresh])

  useEffect(() => { setPage(1) }, [search, category, stockFilter, selectedBranchId, itemId])

  const pageRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const bdt = (n) => `৳${Number(n || 0).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}`

  const daysToExpiry = (date) => {
    if (!date) return null
    return Math.floor((new Date(date) - new Date()) / (1000 * 60 * 60 * 24))
  }

  const onDelete = async () => {
    setConfirm((c) => ({ ...c, loading: true }))
    await deleteItem(confirm.row.id)
    setConfirm({ open: false, row: null, loading: false })
    refresh()
  }

  const exportCsv = () => {
    const header = ['Name', 'SKU', 'Category', 'Unit', 'Quantity', 'Min', 'Unit Price', 'Value', 'Supplier', 'Expiry']
    const lines = [header.join(',')]
    rows.forEach((r) => {
      lines.push([
        `"${r.name}"`, r.sku, r.category, r.unit, r.quantity, r.minimumThreshold, r.unitPrice,
        r.quantity * r.unitPrice, `"${r.supplier || ''}"`, r.expiryDate || '',
      ].join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={banner}
        eyebrow={t('overview.operations')}
        icon={Boxes}
        title={t('sidebar.inventory')}
        description={t('inventory.subtitle')}
        theme="teal"
        actions={
          <>
            <Button variant="outline" className="ws-btn-glass" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" /> {t('common.export')}
            </Button>
            <Button className="ws-btn-primary" onClick={() => setItemDialog({ open: true, editing: null })}>
              <Plus className="h-4 w-4" /> {t('inventory.addItem')}
            </Button>
          </>
        }
      />

      <div className="ws-kpi-grid">
        <WorkspaceKpi label={t('inventory.totalItems')} value={totals.totalItems} tone="teal" icon={Package} />
        <WorkspaceKpi label={t('inventory.totalValue')} value={bdt(totals.totalValue)} tone="emerald" icon={TrendingUp} />
        <WorkspaceKpi label={t('inventory.lowStock')} value={totals.lowStock} tone="earth" warning={totals.lowStock > 0} icon={AlertTriangle} />
        <WorkspaceKpi label={t('inventory.expiring')} value={totals.expiring + totals.expired} tone="warning" warning={totals.expiring + totals.expired > 0} icon={Clock} />
      </div>

      {itemId ? (
        <div>
          <Button variant="outline" asChild><Link to="/dashboard/inventory">{t('dailyBrief.allInventory')}</Link></Button>
        </div>
      ) : (
        <div className="ws-toolbar">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-forest-700/50" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('inventory.searchPlaceholder')} className="pl-9" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">{t('inventory.allCategories')}</option>
            {INVENTORY_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
            {STOCK_FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </div>
      )}

      <div className="ws-table-card">
        {loading ? (
          <SproutLoader label={t('common.loading')} />
        ) : error ? (
          <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={error} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t(itemId ? 'dailyBrief.itemUnavailable' : 'inventory.emptyTitle')}
            description={itemId ? undefined : t('inventory.emptyDesc')}
            action={!itemId &&
              <Button onClick={() => setItemDialog({ open: true, editing: null })}>
                <Plus className="h-4 w-4" /> {t('inventory.addItem')}
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>{t('inventory.name')}</th>
                    <th>{t('inventory.category')}</th>
                    <th className="text-right">{t('inventory.quantity')}</th>
                    <th>{t('inventory.expiry')}</th>
                    <th className="text-right">{t('inventory.value')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const cat = INVENTORY_CATEGORIES.find((c) => c.id === r.category)
                    const days = daysToExpiry(r.expiryDate)
                    const qty = Number(r.quantity) || 0
                    const min = Number(r.minimumThreshold) || 0
                    const isEmpty = qty <= 0
                    const isLow = qty <= min && qty > 0
                    const ratio = min > 0 ? Math.min(100, Math.round((qty / (min * 2)) * 100)) : 100
                    return (
                      <tr key={r.id}>
                        <td>
                          <div className="font-semibold text-forest-900">{r.name}</div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-forest-700/60">
                            {r.sku && <span className="font-mono">SKU: {r.sku}</span>}
                            {r.supplier && <span>{r.supplier}</span>}
                          </div>
                        </td>
                        <td>
                          <span className="ws-badge neutral">
                            <span className="h-2 w-2 rounded-full" style={{ background: cat?.color || '#1c768e' }} />
                            {cat?.label || r.category}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="inline-flex flex-col items-end gap-1 min-w-[100px]">
                            <div className={cn('font-bold tabular-nums', isEmpty || isLow ? 'text-rose-600' : 'text-forest-900')}>
                              {r.quantity} {r.unit}
                            </div>
                            <div className="ws-meter w-24">
                              <i style={{ width: `${ratio}%`, background: isEmpty || isLow ? '#d94661' : '#0d9468' }} />
                            </div>
                            <div className="flex items-center gap-1.5 text-[10.5px] text-forest-700/60">
                              {(isEmpty || isLow) && (
                                <span className="ws-badge coral !py-0 !px-1.5 !text-[10px]">{t('inventory.lowBadge')}</span>
                              )}
                              <span>{t('inventory.min')}: {r.minimumThreshold}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {r.expiryDate ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="text-xs font-medium text-forest-800">{r.expiryDate}</span>
                              {days !== null && (
                                <span className={cn('ws-badge !py-0 !text-[10px]', days < 0 ? 'coral' : days <= 30 ? 'amber' : 'neutral')}>
                                  {days < 0 ? t('inventory.expired') : t('inventory.daysLeft', { days })}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-forest-700/40">—</span>
                          )}
                        </td>
                        <td className="text-right font-bold tabular-nums text-forest-900">
                          {bdt(r.quantity * r.unitPrice)}
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button
                              onClick={() => setMovementDialog({ open: true, item: r })}
                              className="ws-icon-btn"
                              title={t('inventory.recordMovement')}
                              aria-label={t('inventory.recordMovement')}
                            >
                              <ArrowRightLeft className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setHistoryDialog({ open: true, item: r })}
                              className="ws-icon-btn"
                              title={t('inventory.movementHistory')}
                              aria-label={t('inventory.movementHistory')}
                            >
                              <History className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setItemDialog({ open: true, editing: r })}
                              className="ws-icon-btn"
                              title={t('common.edit')}
                              aria-label={t('common.edit')}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setConfirm({ open: true, row: r, loading: false })}
                              className="ws-icon-btn danger"
                              title={t('common.delete')}
                              aria-label={t('common.delete')}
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

      <ItemDialog
        open={itemDialog.open}
        onOpenChange={(o) => setItemDialog({ open: o, editing: o ? itemDialog.editing : null })}
        editing={itemDialog.editing}
        onSaved={refresh}
      />

      <MovementDialog
        open={movementDialog.open}
        onOpenChange={(o) => setMovementDialog({ open: o, item: o ? movementDialog.item : null })}
        item={movementDialog.item}
        onSaved={refresh}
      />

      <MovementHistoryDialog
        open={historyDialog.open}
        onOpenChange={(o) => setHistoryDialog({ open: o, item: o ? historyDialog.item : null })}
        item={historyDialog.item}
      />

      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(o) => setConfirm((c) => ({ ...c, open: o }))}
        title={t('inventory.deleteTitle')}
        description={t('inventory.deleteDesc')}
        confirmLabel={t('common.delete')}
        destructive
        loading={confirm.loading}
        onConfirm={onDelete}
      />
    </div>
  )
}
