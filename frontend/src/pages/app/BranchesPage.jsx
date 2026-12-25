import banner from '@/assets/banner-branches.webp'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ArrowRight, CheckCircle2, GitBranch, MapPin, Pencil, Plus, Users, Warehouse } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import SproutLoader from '@/components/common/SproutLoader'
import CreateBranchDialog from '@/components/branch/CreateBranchDialog'
import { WorkspaceHero } from '@/components/common/WorkspaceUI'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { archiveBranch, listBranches, updateBranch } from '@/services/branchService'
import { listEnclosures } from '@/services/enclosuresService'
import { listWorkers } from '@/services/workersService'

export default function BranchesPage() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const setBranch = useAppStore((state) => state.setBranch)
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState({ open: false, branch: null, loading: false })

  const loadBranches = useCallback(async () => {
    setLoading(true)
    setError('')
    const result = await listBranches()
    if (result.error) {
      setError(result.error)
      setBranches([])
      setLoading(false)
      return
    }
    const rows = await Promise.all(result.data.map(async (branch) => {
      const [enclosures, workers] = await Promise.all([
        listEnclosures({ branchId: branch.id }),
        listWorkers({ branchId: branch.id }),
      ])
      return {
        ...branch,
        enclosures: enclosures.data,
        workers: workers.data,
        detailError: enclosures.error || workers.error,
      }
    }))
    setBranches(rows)
    setLoading(false)
  }, [])

  useEffect(() => { loadBranches() }, [loadBranches, revision])

  const saveBranch = async (event) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    const result = await updateBranch(editing.id, values)
    setSaving(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setEditing(null)
    setRevision((value) => value + 1)
  }

  const handleArchive = async () => {
    const branch = confirm.branch
    setConfirm((current) => ({ ...current, loading: true }))
    const result = await archiveBranch(branch.id)
    if (result.error) setError(result.error)
    if (selectedBranchId === branch.id) setBranch('all')
    setConfirm({ open: false, branch: null, loading: false })
    if (!result.error) setRevision((value) => value + 1)
  }

  if (!['owner', 'admin'].includes(user?.role)) {
    return <div className="ws-page"><p className="ws-notice info">Branch management is available to farm owners and administrators.</p></div>
  }

  return (
    <main className="ws-page">
      <WorkspaceHero
        photo={banner}
        theme="panorama"
        eyebrow="Farm structure"
        icon={GitBranch}
        title="Branches"
        description="Manage farm locations and review their server-backed enclosure and staff records."
        actions={
          <Button className="ws-btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New branch
          </Button>
        }
      />

      {error && <div role="alert" className="ws-notice error">{error}</div>}
      {loading ? (
        <div className="ws-panel py-12"><SproutLoader label="Loading branches…" /></div>
      ) : branches.length === 0 ? (
        <div className="ws-panel border-dashed py-14 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sage text-forest-700">
            <GitBranch className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-semibold text-forest-900">No active branches</h2>
          <p className="mt-1 text-sm text-forest-700/70">Create a branch to organize work by farm location.</p>
        </div>
      ) : (
        <section className="grid gap-4 xl:grid-cols-2">
          {branches.map((branch) => {
            const selected = selectedBranchId === branch.id
            const headcount = branch.enclosures.reduce((sum, enclosure) => sum + Number(enclosure.occupied || 0), 0)
            const capacity = branch.enclosures.reduce((sum, enclosure) => sum + Number(enclosure.capacity || 0), 0)
            const utilization = capacity > 0 ? Math.min(100, Math.round((headcount / capacity) * 100)) : 0
            return (
              <article
                key={branch.id}
                className="ws-item-card !p-0 overflow-hidden"
                data-accent={selected ? 'emerald' : undefined}
              >
                <div className={`flex items-start justify-between gap-3 border-b border-forest-100/70 px-5 py-4 ${selected ? 'bg-gradient-to-r from-[#eaf6ef] to-[#f7fcf9]' : 'bg-gradient-to-r from-[#f4f8f1] to-[#fcfdf9]'}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-lg font-bold text-forest-900">{branch.name}</h2>
                      {selected && (
                        <span className="ws-badge emerald">
                          <CheckCircle2 className="h-3 w-3" /> Selected
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-forest-700/80">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700" />{branch.location}
                    </p>
                    <p className="mt-1 text-xs font-medium text-forest-700/60">{branch.managerName} · {branch.managerContact}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEditing(branch)} aria-label={`Edit ${branch.name}`} className="ws-icon-btn"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => setConfirm({ open: true, branch, loading: false })} disabled={branches.length < 2} aria-label={`Archive ${branch.name}`} className="ws-icon-btn danger disabled:opacity-30"><Archive className="h-4 w-4" /></button>
                  </div>
                </div>
                {branch.detailError && <p role="alert" className="px-5 pt-3 text-xs text-amber-700">{branch.detailError}</p>}
                <div className="grid grid-cols-3 divide-x divide-forest-100/70 px-2 py-5">
                  <Metric icon={Warehouse} label="Enclosures" value={branch.enclosures.length} />
                  <Metric icon={Users} label="Staff" value={branch.workers.length} />
                  <Metric icon={Users} label="Occupied" value={headcount.toLocaleString()} />
                </div>
                {capacity > 0 && (
                  <div className="px-5 pb-4">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-forest-700/70">
                      <span>Capacity utilization</span>
                      <span className="tabular-nums text-forest-900">{utilization}%</span>
                    </div>
                    <div className="ws-meter">
                      <i style={{ width: `${utilization}%`, background: utilization > 90 ? '#d94661' : utilization > 75 ? '#dc8d1a' : '#0d9468' }} />
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-forest-100/70 bg-[#fafcf8] px-5 py-3">
                  <Button variant="outline" size="sm" className="rounded-xl bg-white" onClick={() => { setBranch(branch.id); navigate('/dashboard') }}>
                    {selected ? 'Open branch dashboard' : 'View branch'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </article>
            )
          })}
        </section>
      )}

      <CreateBranchDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => setRevision((value) => value + 1)} />
      <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit branch</DialogTitle></DialogHeader>
          {editing && (
            <form key={editing.id} onSubmit={saveBranch} className="space-y-4">
              <Field name="name" label="Branch name" value={editing.name} />
              <Field name="location" label="Location" value={editing.location} />
              <Field name="managerName" label="Manager name" value={editing.managerName} />
              <Field name="managerContact" label="Manager contact" value={editing.managerContact} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm.open}
        onOpenChange={(open) => setConfirm((current) => ({ ...current, open }))}
        title="Archive this branch?"
        description={`${confirm.branch?.name || 'This branch'} will be removed from active branch selection. Existing records remain stored.`}
        confirmLabel="Archive"
        destructive
        loading={confirm.loading}
        onConfirm={handleArchive}
      />
    </main>
  )
}

function Field({ name, label, value }) {
  return (
    <div>
      <Label htmlFor={`branch-${name}`}>{label}</Label>
      <Input id={`branch-${name}`} name={name} defaultValue={value || ''} required className="mt-1.5" />
    </div>
  )
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div className="flex flex-col items-center gap-1 px-2 text-center">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e6f6ef] text-emerald-700">
        <Icon className="h-4 w-4" />
      </span>
      <span className="mt-1 text-xl font-bold tabular-nums text-forest-900">{value}</span>
      <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700/60">{label}</span>
    </div>
  )
}
