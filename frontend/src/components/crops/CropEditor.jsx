import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CROP_WORK_TYPES } from '@/lib/cropOptions'
import { farmDate } from '@/lib/farmDates'
import { saveCropEntry, saveCropRecord } from '@/services/cropService'

const selectClass = 'h-10 w-full rounded-xl border border-forest-100 bg-white px-3 text-sm'

export default function CropEditor({ mode, editing, field, cycle, branches = [], initialBranch, assignedBranch, onClose, onSaved }) {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const today = farmDate()
  const latest = cycle?.closedOn || today
  const branchId = editing ? editing.branchId : assignedBranch || initialBranch
  const title = {
    field: editing ? 'editField' : 'addField',
    cycle: editing ? 'editCycle' : 'planCycle',
    start: 'startCycle',
    harvests: editing ? 'editHarvest' : 'addHarvest',
    work: editing ? 'editWork' : 'addWork',
  }[mode]

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setSaving(true)
    try {
      let result
      if (mode === 'field') {
        result = await saveCropRecord('fields', editing?.id, {
          ...values, areaAcres: Number(values.areaAcres), branchId: assignedBranch || values.branchId || null,
        })
      } else if (mode === 'cycle') {
        result = await saveCropRecord('cycles', editing?.id, {
          ...values, ...(field && { fieldId: field.id }),
          ...(Object.hasOwn(values, 'plannedPlantingOn') && { plannedPlantingOn: values.plannedPlantingOn || null }),
          expectedHarvestOn: values.expectedHarvestOn || null,
          targetKg: values.targetKg ? Number(values.targetKg) : null,
        })
      } else if (mode === 'start') {
        result = await saveCropRecord('cycles', cycle.id, { action: 'start', plantedOn: values.plantedOn })
      } else {
        result = await saveCropEntry(cycle.id, mode, editing?.id,
          mode === 'harvests' ? { ...values, quantity: Number(values.quantity) } : values)
      }
      onSaved(result)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}>
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{t('crops.' + title)}</DialogTitle>
        {(cycle || field) && <DialogDescription>{cycle ? `${cycle.cropName} · ${cycle.fieldName}` : field.name}</DialogDescription>}
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="crop-error">{error}</p>}
        {mode === 'field' && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('crops.fieldName')} name="name" required maxLength={100} defaultValue={editing?.name} />
            <Field label={t('crops.area')} name="areaAcres" type="number" step="any" min="0.0001" max="1000000" required defaultValue={editing?.areaAcres} />
            <label className="crop-form-field">{t('production.branch')}
              <select name="branchId" defaultValue={branchId || ''} disabled={Boolean(assignedBranch)} className={selectClass}>
                <option value="">{t('crops.unassigned')}</option>
                {branchId && !branches.some(branch => branch.id === branchId) && <option value={branchId}>{t('production.branch')}</option>}
                {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
            <Field label={t('crops.location')} name="location" maxLength={160} defaultValue={editing?.location} />
          </div>
        </>}
        {mode === 'cycle' && <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('crops.cropName')} name="cropName" required maxLength={100} readOnly={editing && editing.status !== 'planned'}
            defaultValue={editing?.cropName} placeholder={t('crops.cropExample')} />
          <Field label={t('crops.variety')} name="variety" maxLength={100} defaultValue={editing?.variety} />
          {editing?.plantedOn ? <Field label={t('crops.actualPlanting')} name="plantedOn" type="date" max={editing.closedOn || today} required defaultValue={editing.plantedOn} />
            : <Field label={t('crops.plannedPlanting')} name="plannedPlantingOn" type="date" defaultValue={editing?.plannedPlantingOn || ''} />}
          <Field label={t('crops.expectedHarvest')} name="expectedHarvestOn" type="date" defaultValue={editing?.expectedHarvestOn || ''} />
          <Field label={t('crops.targetYield')} name="targetKg" type="number" step="any" min="0.001" defaultValue={editing?.targetKg ?? ''} />
        </div>}
        {mode === 'start' && <Field label={t('crops.actualPlanting')} name="plantedOn" type="date" max={today} required defaultValue={today} />}
        {mode === 'harvests' && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('production.date')} name="date" type="date" min={cycle.plantedOn} max={latest} required defaultValue={editing?.date || latest} />
            <Field label={t('crops.harvestKg')} name="quantity" type="number" step="any" min="0.001" required defaultValue={editing?.quantity} />
          </div>
          <Field label={t('production.recorder')} name="recorder" maxLength={100} defaultValue={editing?.recorder} />
        </>}
        {mode === 'work' && <div className="grid gap-3 sm:grid-cols-2">
          <label className="crop-form-field">{t('crops.workType')}
            <select name="type" required defaultValue={editing?.type || ''} className={selectClass}>
              <option value="">{t('publicSite.choose')}</option>
              {CROP_WORK_TYPES.map(type => <option key={type} value={type}>{t('crops.workTypes.' + type)}</option>)}
            </select>
          </label>
          <Field label={t('production.date')} name="date" type="date" min={cycle.plantedOn} max={latest} required defaultValue={editing?.date || latest} />
        </div>}
        {mode !== 'start' && <label className="crop-form-field">{t('production.notes')}
          <Textarea name="notes" rows={3} maxLength={2000} defaultValue={editing?.notes} />
        </label>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={saving}>{t(saving ? 'common.loading' : mode === 'start' ? 'crops.startCycle' : 'common.save')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

function Field({ label, defaultValue, ...props }) {
  return <label className="crop-form-field">{label}<Input defaultValue={defaultValue ?? ''} {...props} /></label>
}
