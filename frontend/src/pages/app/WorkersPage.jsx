import banner from '@/assets/banner-workers.webp'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Plus, Search, Pencil, Trash2, Users, AlertTriangle, Download,
  Wallet, UserCheck, Calendar, Banknote,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import SproutLoader from '@/components/common/SproutLoader'
import EmptyState from '@/components/common/EmptyState'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { WorkspaceHero, WorkspaceKpi, WorkspacePager } from '@/components/common/WorkspaceUI'
import WorkerDialog from '@/components/workers/WorkerDialog'
import AttendanceDialog from '@/components/workers/AttendanceDialog'
import PaymentDialog from '@/components/workers/PaymentDialog'
import WorkerDetailsDialog from '@/components/workers/WorkerDetailsDialog'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listWorkers, deleteWorker, getWorkersTotals } from '@/services/workersService'
import { WORKER_ROLES, WORKER_STATUSES } from '@/lib/workerOptions'

const PAGE_SIZE = 10

export default function WorkersPage() {
  const { t, i18n } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState({
    total: 0, active: 0, onLeave: 0, totalSalary: 0, paidThisMonth: 0, salaryDue: 0, advances: 0,
  })

  const [search, setSearch] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  const [workerDialog, setWorkerDialog] = useState({ open: false, editing: null })
  const [attendanceDialog, setAttendanceDialog] = useState({ open: false, worker: null })
  const [paymentDialog, setPaymentDialog] = useState({ open: false, worker: null })
  const [detailsDialog, setDetailsDialog] = useState({ open: false, worker: null })
  const [confirm, setConfirm] = useState({ open: false, row: null, loading: false })

  const refresh = async () => {
    setLoading(true); setError('')
    const { data, error } = await listWorkers({
      farmId: farm.id, branchId: selectedBranchId, search, role, status,
    })
    if (error) { setError(error); setLoading(false); return }
    setRows(data)
    const tot = await getWorkersTotals({ farmId: farm.id, branchId: selectedBranchId })
    setTotals(tot.data)
    setLoading(false)
  }

  useEffect(() => {
    refresh()
  }, [farm.id, selectedBranchId, search, role, status])

  useEffect(() => { setPage(1) }, [search, role, status, selectedBranchId])

  const pageRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const bdt = (n) => `৳${Number(n || 0).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}`

  const onDelete = async () => {
    setConfirm((c) => ({ ...c, loading: true }))
    await deleteWorker(confirm.row.id)
    setConfirm({ open: false, row: null, loading: false })
    refresh()
  }

  const exportCsv = () => {
    const header = ['Name', 'Contact', 'NID', 'Role', 'Joining Date', 'Salary', 'Status', 'Address']
    const lines = [header.join(',')]
    rows.forEach((r) => {
      lines.push([
        `"${r.name}"`, r.contact, r.nid, r.role, r.joiningDate, r.salary, r.status,
        `"${(r.address || '').replace(/"/g, '""')}"`,
      ].join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `workers-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="ws-page">
      <WorkspaceHero
        photo={banner}
        eyebrow={t('overview.operations')}
        icon={Users}
        title={t('sidebar.workers')}
        description={t('workers.subtitle')}
        actions={
          <>
            <Button variant="outline" className="ws-btn-glass" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-4 w-4" /> {t('common.export')}
            </Button>
            <Button className="ws-btn-primary" onClick={() => setWorkerDialog({ open: true, editing: null })}>
              <Plus className="h-4 w-4" /> {t('workers.addWorker')}
            </Button>
          </>
        }
      />

      <div className="ws-kpi-grid">
        <WorkspaceKpi label={t('workers.totalWorkers')} value={totals.total} tone="default" icon={Users} />
        <WorkspaceKpi label={t('workers.active')} value={`${totals.active} / ${totals.onLeave}`} sub={t('workers.activeOnLeave')} tone="emerald" icon={UserCheck} />
        <WorkspaceKpi label={t('workers.salaryDue')} value={bdt(totals.salaryDue)} tone="earth" warning={totals.salaryDue > 0} icon={Banknote} />
        <WorkspaceKpi label={t('workers.advances')} value={bdt(totals.advances)} tone="amber" icon={Wallet} />
      </div>

      <div className="ws-toolbar">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-forest-700/50" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('workers.searchPlaceholder')} className="pl-9" />
        </div>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">{t('workers.allRoles')}</option>
          {WORKER_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{t('workers.allStatuses')}</option>
          {WORKER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      <div className="ws-table-card">
        {loading ? (
          <SproutLoader label={t('common.loading')} />
        ) : error ? (
          <EmptyState icon={AlertTriangle} title={t('errors.generic')} description={error} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title={t('workers.emptyTitle')}
            description={t('workers.emptyDesc')}
            action={<Button onClick={() => setWorkerDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> {t('workers.addWorker')}</Button>}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>{t('workers.name')}</th>
                    <th>{t('workers.role')}</th>
                    <th>{t('workers.contact')}</th>
                    <th className="text-right">{t('workers.salary')}</th>
                    <th>{t('workers.status')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const roleCfg = WORKER_ROLES.find((rr) => rr.id === r.role)
                    const statusCfg = WORKER_STATUSES.find((s) => s.id === r.status)
                    const initial = r.name?.trim().charAt(0).toUpperCase() || '?'
                    return (
                      <tr key={r.id}>
                        <td>
                          <button onClick={() => setDetailsDialog({ open: true, worker: r })} className="flex items-center gap-3 text-left group">
                            <span className="ws-avatar">{initial}</span>
                            <div>
                              <div className="font-semibold text-forest-900 group-hover:text-emerald-800 group-hover:underline">{r.name}</div>
                              {r.joiningDate && <div className="text-xs text-forest-700/60">{t('workers.joined')}: {r.joiningDate}</div>}
                            </div>
                          </button>
                        </td>
                        <td>
                          <span className="ws-badge neutral">
                            <span className="h-2 w-2 rounded-full" style={{ background: roleCfg?.color || '#2f6e3e' }} />
                            {roleCfg?.label || r.role}
                          </span>
                        </td>
                        <td className="text-xs font-medium text-forest-800">{r.contact}</td>
                        <td className="text-right font-bold tabular-nums text-forest-900">{bdt(r.salary)}</td>
                        <td>
                          <span
                            className="ws-badge"
                            style={{ color: statusCfg?.color, background: `${statusCfg?.color}1A`, borderColor: `${statusCfg?.color}30` }}
                          >
                            {statusCfg?.label || r.status}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => setAttendanceDialog({ open: true, worker: r })} className="ws-icon-btn" title={t('workers.markAttendance')} aria-label={t('workers.markAttendance')}>
                              <Calendar className="h-4 w-4" />
                            </button>
                            <button onClick={() => setPaymentDialog({ open: true, worker: r })} className="ws-icon-btn" title={t('workers.recordPayment')} aria-label={t('workers.recordPayment')}>
                              <Banknote className="h-4 w-4" />
                            </button>
                            <button onClick={() => setWorkerDialog({ open: true, editing: r })} className="ws-icon-btn" title={t('common.edit')} aria-label={t('common.edit')}>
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

      <WorkerDialog
        open={workerDialog.open}
        onOpenChange={(o) => setWorkerDialog({ open: o, editing: o ? workerDialog.editing : null })}
        editing={workerDialog.editing}
        onSaved={refresh}
      />

      <AttendanceDialog
        open={attendanceDialog.open}
        onOpenChange={(o) => setAttendanceDialog({ open: o, worker: o ? attendanceDialog.worker : null })}
        worker={attendanceDialog.worker}
        onSaved={refresh}
      />

      <PaymentDialog
        open={paymentDialog.open}
        onOpenChange={(o) => setPaymentDialog({ open: o, worker: o ? paymentDialog.worker : null })}
        worker={paymentDialog.worker}
        onSaved={refresh}
      />

      <WorkerDetailsDialog
        open={detailsDialog.open}
        onOpenChange={(o) => setDetailsDialog({ open: o, worker: o ? detailsDialog.worker : null })}
        worker={detailsDialog.worker}
      />

      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(o) => setConfirm((c) => ({ ...c, open: o }))}
        title={t('workers.deleteTitle')}
        description={t('workers.deleteDesc')}
        confirmLabel={t('common.delete')}
        destructive
        loading={confirm.loading}
        onConfirm={onDelete}
      />
    </div>
  )
}
