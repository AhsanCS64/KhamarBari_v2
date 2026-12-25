import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Plus, Search, Pencil, Trash2, Milk, Egg, Weight, Heart, Baby, Skull,
  Wheat, AlertTriangle, Download, Activity, Ham,
} from 'lucide-react'
import ProductionTrendChart from '@/components/charts/ProductionTrendChart'
import { rangeStart } from '@/lib/productionSeries'
import './ProductionPage.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import ProductionReview from '@/components/production/ProductionReview'
import ProductionAssignments from '@/components/production/ProductionAssignments'
import ProductionDialog from '@/components/production/ProductionDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { productionPage, deleteProduction, getProductionTotals, getProductionTrend } from '@/services/productionService'
import { farmDate } from '@/lib/farmDates'
import { PRODUCTION_TYPES, SESSIONS } from '@/lib/productionTypes'

const PAGE_SIZE = 12
const ICON_MAP = { Milk, Egg, Weight, Heart, Baby, Skull, Wheat, Ham }

export default function ProductionPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const user = useAuthStore(s => s.user)
  const role = user?.role
  const canEdit = ['owner', 'admin', 'manager', 'production_manager'].includes(role)
  const canCreate = canEdit || role === 'supervisor'
  const canDelete = ['owner', 'admin'].includes(role)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const initialType = PRODUCTION_TYPES.some(row => row.id === params.get('type')) ? params.get('type') : 'all'
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : ''

  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [type, setType] = useState(initialType)
  const [dateFrom, setDateFrom] = useState(initialDate)
  const [dateTo, setDateTo] = useState(initialDate)
  const [page, setPage] = useState(1)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(search.trim()); setPage(1) }, 220)
    return () => window.clearTimeout(timer)
  }, [search])
  useEffect(() => { setPage(1) }, [selectedBranchId, type, dateFrom, dateTo])
  const scope = ['production-records', farm?.id, user?.id]
  const totalsFilters = { branchId: selectedBranchId, dateFrom, dateTo, search: term }
  const filters = { ...totalsFilters, type }
  const invalidDates = dateFrom && dateTo && dateFrom > dateTo
  const records = useQuery({
    queryKey: [...scope, 'page', filters, page],
    queryFn: ({ signal }) => productionPage({ ...filters, page, limit: PAGE_SIZE }, signal),
    enabled: !invalidDates,
  })
  const totals = useQuery({
    queryKey: [...scope, 'totals', totalsFilters],
    queryFn: ({ signal }) => getProductionTotals(totalsFilters, signal),
    enabled: !invalidDates,
  })
  const mostRecorded = Object.values(totals.data || {}).sort((a, b) => b.count - a.count)[0]
  const trendType = type === 'all' ? mostRecorded?.id : type
  const trendFilters = { ...totalsFilters, type: trendType }
  const trend = useQuery({
    enabled: !invalidDates && Boolean(trendType),
    queryKey: [...scope, 'trend', trendFilters],
    queryFn: ({ signal }) => getProductionTrend(trendFilters, signal),
  })
  const totalPages = Math.max(1, Math.ceil((records.data?.total || 0) / PAGE_SIZE))
  useEffect(() => {
    if (records.data && page > totalPages) setPage(totalPages)
  }, [records.data, page, totalPages])

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['order-tracker'] })
    for (const key of ['production-records', 'dashboard', 'animal-search', 'livestock-habitats', 'sale-stock']) {
      queryClient.invalidateQueries({ queryKey: [key, farm.id] })
    }
  }

  const fmt = (n, unit) =>
    `${Number(n || 0).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')} ${unit || ''}`

  const onDelete = async () => {
    setConfirm(c => ({ ...c, loading: true, error: '' }))
    const result = await deleteProduction(confirm.row.id)
    if (result.error) {
      setConfirm(current => ({ ...current, loading: false, error: result.error }))
      return
    }
    setConfirm({ open: false, row: null, loading: false })
    window.dispatchEvent(new CustomEvent('khamar:enclosures-changed'))
    refresh()
  }

  const exportCsv = async () => {
    setExporting(true)
    setExportError('')
    try {
      const { production: rows } = await productionPage(filters)
      const columns = {
        date: 'Date', type: 'Type', enclosureName: 'Enclosure', animalName: 'Animal', cropFieldName: 'Crop field', cropName: 'Crop', session: 'Session',
        quantity: 'Quantity', unit: 'Unit', meatYieldKg: 'Meat Yield (kg)', harvestedHeads: 'Harvested Headcount',
        quality: 'Quality', recorder: 'Recorder', notes: 'Notes',
      }
      const cell = value => {
        const text = String(value ?? '')
        return `"${(/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`
      }
      const lines = [Object.values(columns).join(','), ...rows.map(row => Object.keys(columns).map(key => cell(row[key])).join(','))]
      const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `production-${farmDate()}.csv`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setExportError(error.message)
    } finally {
      setExporting(false)
    }
  }

  const today = farmDate()
  const a = key => t('production.' + key)
  const label = item => i18n.language === 'bn' ? item.labelBn : item.label
  const filtered = type !== 'all' || dateFrom || dateTo || term
  function reset() {
    setSearch('')
    setTerm('')
    setDateFrom('')
    setDateTo('')
    setType('all')
  }
  const trendTypeCfg = PRODUCTION_TYPES.find((p) => p.id === trendType)

  return (
    <div className="prod-page">
      <div className="prod-hero prod-row">
        <div>
          <h1 className="text-2xl font-bold text-forest-900">{t('sidebar.production')}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={exporting || !records.data?.total || Boolean(invalidDates)}>
            <Download className="h-4 w-4" /> {t('common.export')}
          </Button>
          {canCreate && <Button onClick={() => { setEditing(null); setDialogOpen(true) }}>
            <Plus className="h-4 w-4" /> {t('production.add')}
          </Button>}
        </div>
      </div>

      <ProductionReview key={params.get('submission')} submissionId={params.get('submission')} />
      <section className="prod-panel prod-filters">
        <div className="prod-row">
          <div className="relative min-w-0 flex-auto">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" />
            <Input aria-label={a('searchPlaceholder')} value={search} onChange={e => setSearch(e.target.value)}
              placeholder={a('searchPlaceholder')} className="pl-9" />
          </div>
          <select aria-label={a('type')} value={type} onChange={e => setType(e.target.value)}>
            <option value="all">{a('allTypes')}</option>
            {PRODUCTION_TYPES.map(p => <option key={p.id} value={p.id}>{label(p)}</option>)}
          </select>
          <button onClick={reset}>{a('reset')}</button>
        </div>
        <div className="prod-row">
          <div className="prod-toggle">
            {[7, 14, 30, 90, 0].map(days => <button key={days}
              aria-pressed={days ? dateFrom === rangeStart(today, days) && dateTo === today : !dateFrom && !dateTo}
              onClick={() => { setDateFrom(days ? rangeStart(today, days) : ''); setDateTo(days ? today : '') }}>
              {days ? t('production.lastDays', { n: days.toLocaleString(i18n.language) }) : a('allTime')}
            </button>)}
          </div>
          <div className="prod-dates">
            <label>{t('animalPicker.dateFrom')}<input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label>
            <label>{t('animalPicker.dateTo')}<input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} /></label>
          </div>
        </div>
      </section>
      {!invalidDates && <>
        <div className="prod-types">
          {PRODUCTION_TYPES.map(p => {
            const Icon = ICON_MAP[p.icon] || Activity
            const stat = totals.data?.[p.id]
            return <button key={p.id} aria-pressed={type === p.id} onClick={() => setType(type === p.id ? 'all' : p.id)}>
              <span style={{ background: p.color + '14', color: p.color }}><Icon size={19} /></span>
              <div>{p.id === 'weight' ? t('animalPicker.averageWeight') : label(p)}
                <strong>{stat ? fmt(stat.quantity, stat.unit) : totals.isPending ? '…' : '—'}</strong>
              </div>
            </button>
          })}
        </div>
        <ProductionTrendChart query={trend} config={trendTypeCfg} label={trendTypeCfg && label(trendTypeCfg)}
          dateFrom={dateFrom} dateTo={dateTo} fmt={fmt} />
      </>}
      {(exportError || totals.error) && <p role="alert" className="text-sm text-red-800">{exportError || totals.error.message}</p>}

      <div className="prod-panel prod-ledger">
        <h2>{a('ledger')}{records.data && ' · ' + fmt(records.data.total)}</h2>
        {invalidDates ? (
          <EmptyState icon={AlertTriangle} title={t('animalPicker.invalidDates')} />
        ) : records.isPending ? (
          <SproutLoader label={t('common.loading')} />
        ) : records.error ? (
          <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={records.error.message} />
        ) : records.data.production.length === 0 ? (
          <EmptyState
            icon={Milk}
            title={filtered ? a('noMatches') : a('emptyTitle')}
            description={filtered ? undefined : a('emptyDesc')}
            action={filtered ? <Button onClick={reset}>{a('reset')}</Button> : canCreate && <Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4" /> {t('production.add')}</Button>}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-sage/40 text-[11px] uppercase tracking-wider text-forest-700/70">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t('production.date')}</th>
                    <th className="px-4 py-3 font-semibold">{t('production.type')}</th>
                    <th className="px-4 py-3 font-semibold">{t('crops.source')}</th>
                    <th className="px-4 py-3 text-right font-semibold">{t('production.quantity')}</th>
                    <th className="px-4 py-3 text-right font-semibold">{a('meatYield')}</th>
                    {canEdit && <th className="px-4 py-3 font-semibold">{t('ops.recordSplits')}</th>}
                    <th className="px-4 py-3 font-semibold">{t('production.session')}</th>
                    <th className="px-4 py-3 font-semibold">{t('production.recorder')}</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {records.data.production.map((r) => {
                    const p = PRODUCTION_TYPES.find((x) => x.id === r.type)
                    const Icon = ICON_MAP[p?.icon] || Activity
                    const sess = SESSIONS.find((s) => s.id === r.session)
                    return (
                      <tr key={r.id} className="border-t border-forest-50 hover:bg-sage/20">
                        <td data-label={a('date')} className="px-4 py-3 text-forest-700/80 whitespace-nowrap">
                          {r.date}
                          {r.allocation && <small className="block text-forest-700">#{r.id.slice(-6).toUpperCase()}</small>}
                        </td>
                        <td data-label={a('type')} className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span className="h-6 w-6 rounded-lg flex items-center justify-center" style={{ background: `${p?.color}15` }}>
                              <Icon className="h-3.5 w-3.5" style={{ color: p?.color }} />
                            </span>
                            {p ? label(p) : r.type}
                          </span>
                        </td>
                        <td data-label={t('crops.source')} className="px-4 py-3 text-forest-700/80">
                          {r.cropCycleId ? <Link to={'/dashboard/crops/' + r.cropCycleId} className="font-medium text-forest-800 hover:underline">
                            {r.cropName}<small className="block">{r.cropFieldName}</small>
                          </Link> : <div className="font-medium text-forest-950">{r.enclosureName || r.animalName || '—'}</div>}
                          {!r.cropCycleId && r.enclosureName && r.animalName && (
                            <div className="text-[11px] text-forest-500 font-normal">{r.animalName}</div>
                          )}
                        </td>
                        <td data-label={a('quantity')} className="px-4 py-3 text-right font-semibold tabular-nums">
                          {fmt(r.quantity, r.unit)}
                          {r.harvestedHeads > 0 && <div className="text-xs font-normal text-forest-700">{fmt(r.harvestedHeads, 'head')}</div>}
                        </td>
                        <td data-label={a('meatYield')} className="px-4 py-3 text-right tabular-nums text-xs">
                          {r.meatYieldKg ? (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold capitalize">
                              <Ham className="h-3 w-3" />
                              {r.meatType ? `${r.meatType.replace('_', ' ')} · ` : ''}{fmt(r.meatYieldKg, 'kg')}
                            </span>
                          ) : <span className="text-forest-700/40">—</span>}
                        </td>
                        {canEdit && <td data-label={t('ops.recordSplits')} className="col-span-2 px-4 py-3">
                          <ProductionAssignments record={r} fmt={fmt} />
                        </td>}
                        <td data-label={a('session')} className="px-4 py-3 text-xs text-forest-700/60">{sess ? label(sess) : '—'}</td>
                        <td data-label={a('recorder')} className="px-4 py-3 text-xs text-forest-700/60">{r.recorder || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          {r.cropCycleId ? <Link className="text-xs font-semibold text-forest-700 hover:underline"
                            to={'/dashboard/crops/' + r.cropCycleId}>{t('crops.manageHarvest')}</Link> : <div className="flex justify-end gap-1">
                            {canEdit && <button onClick={() => { setEditing(r); setDialogOpen(true) }} className="rounded-lg p-1.5 hover:bg-sage text-forest-700" aria-label={t('common.edit')}>
                              <Pencil className="h-4 w-4" />
                            </button>}
                            {canDelete && <button onClick={() => setConfirm({ open: true, row: r, loading: false })} className="rounded-lg p-1.5 hover:bg-red-50 text-red-600" aria-label={t('common.delete')}>
                              <Trash2 className="h-4 w-4" />
                            </button>}
                          </div>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-forest-50 text-sm">
                <span className="text-forest-700/60">{t('common.page')} {page} / {totalPages}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                    {t('common.prev')}
                  </Button>
                  <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
                    {t('common.next')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ProductionDialog
        open={dialogOpen}
        onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditing(null) }}
        editing={editing}
        defaultType={type === 'all' ? 'milk' : type}
        onSaved={() => {
          window.dispatchEvent(new CustomEvent('khamar:enclosures-changed'))
        }}
      />

      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(o) => setConfirm((c) => ({ ...c, open: o }))}
        title={t('production.deleteTitle')}
        description={t('production.deleteDesc')}
        confirmLabel={t('common.delete')}
        destructive
        loading={confirm.loading}
        error={confirm.error}
        onConfirm={onDelete}
      />
    </div>
  )
}
