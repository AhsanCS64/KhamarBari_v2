import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, ClipboardList,
  MapPin, Plus, Search, Shovel, Sprout, Wheat,
} from 'lucide-react'
import CropEditor from '@/components/crops/CropEditor'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import SproutLoader from '@/components/common/SproutLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CROP_STATUSES, cropDueStatus } from '@/lib/cropOptions'
import { farmDate } from '@/lib/farmDates'
import { getCropCycle, getCropSummary, listCropEntries, listCropRecords, removeCropEntry, saveCropRecord } from '@/services/cropService'
import { listBranches } from '@/services/branchService'
import { useAppStore } from '@/store/appStore'
import { companyWide } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'
import farmPhoto from '@/assets/farm-fields-1280.avif'
import './CropsPage.css'

const PAGE_SIZE = 12

function useCropContext() {
  const farmId = useAuthStore(state => state.farm?.id)
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const client = useQueryClient()
  function refresh() {
    for (const name of ['crops', 'production-records', 'sale-stock', 'dashboard']) {
      client.invalidateQueries({ queryKey: [name, farmId] })
    }
  }
  return {
    scope: ['crops', farmId, user?.id], branchId,
    canEdit: ['owner', 'admin', 'manager', 'crop_manager'].includes(user?.role),
    canDelete: ['owner', 'admin'].includes(user?.role),
    assignedBranch: companyWide(user) ? null : user?.branchId,
    refresh,
  }
}

function useCropFormats() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-BD'
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 })
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  return {
    number: value => numbers.format(value),
    date: value => value ? dates.format(new Date(value + 'T00:00:00Z')) : '—',
    kg: value => t('crops.kgValue', { value: numbers.format(value) }),
    acres: value => t('crops.acresValue', { value: numbers.format(value) }),
  }
}

export default function CropsPage() {
  const { cycleId } = useParams()
  return cycleId ? <CropDetail key={cycleId} id={cycleId} /> : <CropWorkspace />
}

function CropWorkspace() {
  const { t } = useTranslation()
  const { scope, branchId, canEdit, assignedBranch, refresh } = useCropContext()
  const fmt = useCropFormats()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const mode = params.get('tab') === 'fields' ? 'fields' : 'cycles'
  const [filter, setFilter] = useState('')
  const [archived, setArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const [editor, setEditor] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const summary = useQuery({
    queryKey: [...scope, 'summary', branchId],
    queryFn: ({ signal }) => getCropSummary(branchId, signal),
  })
  const branches = useQuery({
    queryKey: [...scope, 'branches'],
    queryFn: async () => {
      const { data, error } = await listBranches(scope[1])
      if (error) throw new Error(error)
      return data
    },
  })
  const filters = {
    branchId, page, limit: PAGE_SIZE, search: term,
    ...(mode === 'fields' ? { archived } : filter === 'due' ? { due: true } : { status: filter }),
  }
  const records = useQuery({
    queryKey: [...scope, mode, filters],
    queryFn: ({ signal }) => listCropRecords(mode, filters, signal),
  })
  useEffect(() => {
    const timer = setTimeout(() => { setTerm(search.trim()); setPage(1) }, 230)
    return () => clearTimeout(timer)
  }, [search])
  useEffect(() => { setPage(1) }, [branchId, mode, filter, archived])
  useEffect(() => {
    if (records.data && page > lastPage(records.data.total)) setPage(lastPage(records.data.total))
  }, [page, records.data])

  function selectTab(tab) {
    setSearch('')
    setTerm('')
    setParams(tab === 'fields' ? { tab } : {})
  }
  function saved(result) {
    setEditor(null)
    refresh()
    if (result.cycle) navigate('/dashboard/crops/' + result.cycle.id)
    else if (result.field) {
      selectTab('fields')
      setArchived(result.field.archived)
    }
  }
  const stats = summary.data ? [
    [MapPin, t('crops.fields'), fmt.number(summary.data.fields)],
    [Sprout, t('crops.plantedArea'), fmt.acres(summary.data.areaAcres), t('crops.growingCount', { count: summary.data.growing })],
    [CalendarDays, t('crops.dueSoon'), fmt.number(summary.data.due)],
    [Wheat, t('crops.monthHarvest'), fmt.kg(summary.data.monthKg)],
  ] : []

  return <div className="crop-page">
    <header className="crop-hero">
      <img src={farmPhoto} alt="" />
      <div>
        <h1>{t('sidebar.crops')}</h1>
        <p>{t('crops.subtitle')}</p>
        {canEdit && <Button className="crop-hero-action" onClick={() => setEditor({ mode: 'field' })}>
          <Plus size={17} />{t('crops.addField')}
        </Button>}
      </div>
    </header>
    {summary.error && <p role="alert" className="crop-error">{summary.error.message}</p>}
    {stats.length > 0 && <div className="crop-metrics">
      {stats.map(([Icon, label, value, detail]) => <div key={label}><Icon size={19} aria-hidden="true" /><div>
        <span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}
      </div></div>)}
    </div>}
    <section className="crop-panel" aria-label={t('sidebar.crops')}>
      <div className="crop-toolbar">
        <div className="crop-tabs" aria-label={t('sidebar.crops')}>
          <button type="button" aria-pressed={mode === 'cycles'} onClick={() => selectTab('cycles')}><Sprout size={16} />{t('crops.cycles')}</button>
          <button type="button" aria-pressed={mode === 'fields'} onClick={() => selectTab('fields')}><MapPin size={16} />{t('crops.fields')}</button>
        </div>
        <div className="crop-filters">
          <div className="relative min-w-0">
            <Search size={16} className="pointer-events-none absolute left-3 top-3 text-forest-600" aria-hidden="true" />
            <Input type="search" maxLength={120} aria-label={t(mode === 'fields' ? 'crops.searchFields' : 'crops.searchCycles')}
              placeholder={t(mode === 'fields' ? 'crops.searchFields' : 'crops.searchCycles')}
              className="pl-9" value={search} onChange={event => setSearch(event.target.value)} />
          </div>
          {mode === 'fields' ? <select aria-label={t('crops.fieldStatus')} value={String(archived)} onChange={event => setArchived(event.target.value === 'true')}>
            <option value="false">{t('crops.activeFields')}</option>
            <option value="true">{t('crops.archivedFields')}</option>
          </select> : <select aria-label={t('crops.cycleStatus')} value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">{t('crops.allStatuses')}</option>
            <option value="due">{t('crops.dueSoon')}</option>
            {CROP_STATUSES.map(status => <option key={status} value={status}>{t('crops.status.' + status)}</option>)}
          </select>}
        </div>
      </div>
      <QueryState query={records} empty={t(mode === 'fields' ? 'crops.noFields' : 'crops.noCycles')}
        action={mode === 'cycles' ? <Button variant="outline" onClick={() => selectTab('fields')}>{t('crops.viewFields')}<ArrowRight size={15} /></Button>
          : canEdit && !archived && !search ? <Button onClick={() => setEditor({ mode: 'field' })}><Plus size={16} />{t('crops.addField')}</Button> : null}>
        <ul className="crop-list">
          {records.data?.rows.map(row => mode === 'fields' ? (
            <li className="crop-row" key={row.id}>
              <div className="crop-list-icon"><MapPin size={20} aria-hidden="true" /></div>
              <div className="crop-row-identity">
                <strong>{row.name}</strong>
                <span>{[row.location, row.branchId ? branches.data?.find(branch => branch.id === row.branchId)?.name : t('crops.unassigned'), fmt.acres(row.areaAcres)].filter(Boolean).join(' · ')}</span>
                {row.growing && <Link to={'/dashboard/crops/' + row.growing.id} className="crop-inline-link"><Sprout size={14} />{row.growing.cropName}</Link>}
              </div>
              {canEdit && <div className="crop-row-actions">
                {!row.archived && <Button size="sm" onClick={() => setEditor({ mode: 'cycle', field: row })}><Plus size={15} />{t('crops.planCycle')}</Button>}
                <Button size="sm" variant="outline" onClick={() => setEditor({ mode: 'field', editing: row })}>{t('common.edit')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm({ row })}>{t(row.archived ? 'crops.restoreField' : 'crops.archiveField')}</Button>
              </div>}
            </li>
          ) : (
            <li key={row.id}>
              <Link className="crop-row crop-row-link" to={'/dashboard/crops/' + row.id}>
                <div className="crop-list-icon"><Sprout size={20} aria-hidden="true" /></div>
                <div className="crop-row-identity"><strong>{row.cropName}</strong>
                  <span>{[row.variety, row.fieldName, fmt.acres(row.areaAcres)].filter(Boolean).join(' · ')}</span>
                </div>
                <div className="crop-row-date"><span>{t('crops.expectedHarvest')}</span><strong>{fmt.date(row.expectedHarvestOn)}</strong></div>
                <CropStatus cycle={row} />
                <ChevronRight className="crop-row-arrow" size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <Pagination page={page} setPage={setPage} total={records.data?.total} />
      </QueryState>
    </section>
    {editor && <CropEditor {...editor} branches={branches.data} assignedBranch={assignedBranch}
      initialBranch={branchId === 'all' ? '' : branchId} onClose={() => setEditor(null)} onSaved={saved} />}
    {confirm && <CropConfirm title={t(confirm.row.archived ? 'crops.restoreField' : 'crops.archiveField')}
      description={confirm.row.name} onClose={() => setConfirm(null)}
      action={async () => saved(await saveCropRecord('fields', confirm.row.id, { archived: !confirm.row.archived }))} />}
  </div>
}

function CropDetail({ id }) {
  const { t } = useTranslation()
  const fmt = useCropFormats()
  const { scope, canEdit, canDelete, refresh } = useCropContext()
  const [kind, setKind] = useState('harvests')
  const [page, setPage] = useState(1)
  const [editor, setEditor] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const detail = useQuery({
    queryKey: [...scope, 'cycle', id],
    queryFn: ({ signal }) => getCropCycle(id, signal),
  })
  const entries = useQuery({
    queryKey: [...scope, 'entries', id, kind, page],
    queryFn: ({ signal }) => listCropEntries(id, { kind, page, limit: PAGE_SIZE }, signal),
    enabled: Boolean(detail.data),
  })
  useEffect(() => {
    if (entries.data && page > lastPage(entries.data.total)) setPage(lastPage(entries.data.total))
  }, [entries.data, page])
  if (!detail.data) return <div className="crop-page">
    <Link to="/dashboard/crops" className="crop-inline-link"><ArrowLeft size={16} />{t('crops.back')}</Link>
    <QueryState query={detail} />
  </div>

  const { cycle, harvestedKg, fieldArchived } = detail.data
  const status = cycle.status
  const canHarvest = status === 'growing' || status === 'completed'
  const canLogWork = Boolean(cycle.plantedOn)
  const actions = status === 'growing' ? ['finish', ...(harvestedKg > 0 ? [] : ['cancel'])]
    : status === 'planned' ? ['cancel'] : status === 'completed' && !fieldArchived ? ['reopen'] : []
  const actionLabel = action => t('crops.actions.' + action)
  function saved() { setEditor(null); setConfirm(null); refresh() }

  return <div className="crop-page">
    <Link to="/dashboard/crops" className="crop-inline-link"><ArrowLeft size={16} />{t('crops.back')}</Link>
    <header className="crop-detail-header">
      <div>
        <p><MapPin size={16} aria-hidden="true" />{cycle.fieldName} · {fmt.acres(cycle.areaAcres)}</p>
        <h1>{cycle.cropName}{cycle.variety && <small>{cycle.variety}</small>}</h1>
        <CropStatus cycle={cycle} />
      </div>
      {canEdit && <div className="crop-row-actions">
        {status === 'planned' && !fieldArchived && <Button onClick={() => setEditor({ mode: 'start' })}>{t('crops.startCycle')}</Button>}
        <Button variant="outline" onClick={() => setEditor({ mode: 'cycle', editing: cycle })}>{t('common.edit')}</Button>
        {actions.map(action => <Button key={action} variant="outline" onClick={() => setConfirm({ action })}>{actionLabel(action)}</Button>)}
      </div>}
    </header>
    <dl className="crop-detail-metrics">
      <div><dt>{t(cycle.plantedOn ? 'crops.actualPlanting' : 'crops.plannedPlanting')}</dt><dd>{fmt.date(cycle.plantedOn || cycle.plannedPlantingOn)}</dd></div>
      <div><dt>{t('crops.expectedHarvest')}</dt><dd>{fmt.date(cycle.expectedHarvestOn)}</dd></div>
      <div><dt>{t('crops.harvested')}</dt><dd>{fmt.kg(harvestedKg)} {cycle.targetKg > 0 && <small>{t('crops.targetValue', { target: fmt.kg(cycle.targetKg) })}</small>}</dd></div>
      {cycle.closedOn ? <div><dt>{t('crops.closedOn')}</dt><dd>{fmt.date(cycle.closedOn)}</dd></div>
        : <div><dt>{t('crops.yieldPerAcre')}</dt><dd>{fmt.kg(cycle.areaAcres > 0 ? harvestedKg / cycle.areaAcres : 0)}</dd></div>}
    </dl>
    {cycle.notes && <p className="crop-detail-notes">{cycle.notes}</p>}
    <section className="crop-panel" aria-label={t('crops.cycleHistory')}>
      <div className="crop-toolbar">
        <div className="crop-tabs" aria-label={t('crops.cycleHistory')}>
          <button type="button" aria-pressed={kind === 'harvests'} onClick={() => { setKind('harvests'); setPage(1) }}><Wheat size={16} />{t('crops.harvests')}</button>
          <button type="button" aria-pressed={kind === 'work'} onClick={() => { setKind('work'); setPage(1) }}><ClipboardList size={16} />{t('crops.workLog')}</button>
        </div>
        {canEdit && (kind === 'harvests' ? canHarvest : canLogWork) &&
          <Button onClick={() => setEditor({ mode: kind })}><Plus size={16} />{t(kind === 'harvests' ? 'crops.addHarvest' : 'crops.addWork')}</Button>}
      </div>
      <QueryState query={entries} empty={t(kind === 'harvests' ? 'crops.noHarvests' : 'crops.noWork')}>
        <ul className="crop-list">
          {entries.data?.rows.map(entry => <li key={entry.id} className="crop-row">
            <div className="crop-list-icon">{kind === 'harvests' ? <Wheat size={20} /> : <Shovel size={20} />}</div>
            <div className="crop-row-identity">
              <strong>{kind === 'harvests' ? fmt.kg(entry.quantity) : t('crops.workTypes.' + entry.type)}</strong>
              <span>{[fmt.date(entry.date), entry.recorder].filter(Boolean).join(' · ')}</span>
              {entry.notes && <span className="crop-entry-notes">{entry.notes}</span>}
            </div>
            {(canEdit || canDelete) && <div className="crop-row-actions">
              {canEdit && <Button size="sm" variant="outline" onClick={() => setEditor({ mode: kind, editing: entry })}>{t('common.edit')}</Button>}
              {canDelete && <Button size="sm" variant="ghost" onClick={() => setConfirm({ entry, kind })}>{t('common.delete')}</Button>}
            </div>}
          </li>)}
        </ul>
        <Pagination page={page} setPage={setPage} total={entries.data?.total} />
      </QueryState>
    </section>
    {editor && <CropEditor {...editor} cycle={cycle} onClose={() => setEditor(null)} onSaved={saved} />}
    {confirm && <CropConfirm title={confirm.entry ? t('crops.deleteEntry') : actionLabel(confirm.action)}
      description={confirm.entry ? t('crops.deleteEntryDescription') : t('crops.actionDescriptions.' + confirm.action)}
      destructive={Boolean(confirm.entry)} onClose={() => setConfirm(null)}
      action={async () => {
        if (confirm.entry) await removeCropEntry(cycle.id, confirm.kind, confirm.entry.id)
        else await saveCropRecord('cycles', cycle.id, { action: confirm.action })
        saved()
      }} />}
  </div>
}

function CropStatus({ cycle }) {
  const { t } = useTranslation()
  const due = cropDueStatus(cycle, farmDate())
  return <span className={'crop-status ' + (due || cycle.status)}>{due ? t('crops.' + due) : t('crops.status.' + cycle.status)}</span>
}

function QueryState({ query, empty, action, children }) {
  const { t } = useTranslation()
  if (query.isPending) return <SproutLoader label={t('common.loading')} />
  if (query.error) return <div className="crop-empty">
    <p role="alert">{query.error.message}</p><Button variant="outline" onClick={() => query.refetch()}>{t('overview.retry')}</Button>
  </div>
  if (query.data?.rows?.length === 0) return <div className="crop-empty"><Sprout size={27} aria-hidden="true" /><p>{empty}</p>{action}</div>
  return children
}

function lastPage(total) { return Math.max(1, Math.ceil((total || 0) / PAGE_SIZE)) }

function Pagination({ page, setPage, total }) {
  const { t } = useTranslation()
  const pages = lastPage(total)
  if (pages < 2) return null
  return <div className="crop-pagination">
    <span>{t('common.page')} {page} / {pages}</span>
    <div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} />{t('common.prev')}</Button>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('common.next')}<ChevronRight size={15} /></Button>
    </div>
  </div>
}

function CropConfirm({ title, description, action, onClose, destructive }) {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  return <ConfirmDialog open title={title} description={description} loading={loading} error={error}
    destructive={destructive} confirmLabel={destructive ? t('common.delete') : t('crops.confirm')}
    cancelLabel={t('common.cancel')} onOpenChange={open => { if (!open) onClose() }}
    onConfirm={async () => {
      setError('')
      setLoading(true)
      try { await action() } catch (failure) { setError(failure.message) } finally { setLoading(false) }
    }} />
}
