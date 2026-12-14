import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import AnimalSearch from '@/components/animals/AnimalSearch'
import { PRODUCTION_TYPES, SESSIONS, QUALITY_GRADES } from '@/lib/productionTypes'
import { SALE_ITEM_TYPES } from '@/lib/saleOptions'
import { farmDate } from '@/lib/farmDates'
import { companyWide } from '@/lib/access'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listBranches } from '@/services/branchService'
import { listEnclosures } from '@/services/enclosuresService'
import { createProduction, updateProduction } from '@/services/productionService'

const reducesHead = type => type === 'death' || type === 'slaughter'
const headDelta = record => record.type === 'birth' ? record.quantity
  : reducesHead(record.type) ? -record.quantity : -(record.harvestedHeads || 0)
const selectClass = 'mt-1.5 h-10 w-full rounded-xl border border-forest-100 bg-white px-3 text-sm disabled:bg-sage/30'

export default function ProductionDialog({ open, onOpenChange, editing, onSaved, defaultType = 'milk', defaultEnclosure }) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  return (
    <Dialog open={open} onOpenChange={next => { if (!saving) onOpenChange(next) }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? t('production.edit') : t('production.add')}</DialogTitle></DialogHeader>
        {open && <ProductionForm key={editing?.id || defaultEnclosure?.id || 'new'}
          editing={editing} defaultType={defaultType} defaultEnclosure={defaultEnclosure} onSaving={setSaving}
          onCancel={() => onOpenChange(false)} onSaved={() => { onOpenChange(false); onSaved?.() }} />}
      </DialogContent>
    </Dialog>
  )
}

function ProductionForm({ editing, defaultType, defaultEnclosure, onSaving, onCancel, onSaved }) {
  const { t, i18n } = useTranslation()
  const farmId = useAuthStore(s => s.farm?.id)
  const user = useAuthStore(s => s.user)
  const assignedBranch = companyWide(user) ? null : user?.branchId
  const submissionOnly = user?.role === 'supervisor'
  const dashboardBranch = useAppStore(s => s.selectedBranchId)
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState('')
  const [animal, setAnimal] = useState(() => editing?.animalId ? {
    id: editing.animalId, tag: editing.animalName, meatType: editing.meatType,
  } : null)
  const { register, handleSubmit, setValue, watch, formState: { isSubmitting } } = useForm({
    defaultValues: {
      type: editing?.type || defaultType,
      branchId: editing ? editing.branchId || '' : assignedBranch || defaultEnclosure?.branchId || (dashboardBranch !== 'all' ? dashboardBranch : ''),
      enclosureId: editing?.enclosureId || defaultEnclosure?.id || '',
      date: editing?.date || farmDate(),
      session: editing?.session || 'morning',
      quantity: editing?.quantity ?? '',
      quality: editing?.quality || '',
      recorder: editing?.recorder || '',
      notes: editing?.notes || '',
      meatYieldKg: editing?.meatYieldKg ?? '',
      harvestedHeads: editing?.harvestedHeads ?? '',
    },
  })
  const { type, branchId, enclosureId, quantity } = watch()
  const config = PRODUCTION_TYPES.find(row => row.id === type)
  const unit = editing?.type === type && Number(quantity) === editing.quantity ? editing.unit : config?.unit
  const branches = useQuery({
    queryKey: ['production-branches', farmId, user?.id],
    queryFn: async () => {
      const { data, error } = await listBranches(farmId)
      if (error) throw new Error(error)
      return data
    },
  })
  const habitats = useQuery({
    queryKey: ['livestock-habitats', farmId, user?.id],
    queryFn: async () => {
      const { data, error } = await listEnclosures({ includeCounts: true })
      if (error) throw new Error(error)
      return data
    },
  })
  const enclosures = habitats.data || []
  const habitat = enclosures.find(row => row.id === enclosureId)
  const compatible = enclosures.filter(row => (!branchId || row.branchId === branchId) && row.productionTypes?.includes(type))
  const historicalSource = editing && editing.type === type && (editing.animalId || '') === (animal?.id || '') &&
    (editing.enclosureId || '') === enclosureId && (editing.branchId || '') === branchId
  const previousHabitat = editing?.enclosureId && editing.enclosureId === enclosureId
  const base = (habitat?.occupied ?? 0) - (previousHabitat ? headDelta(editing) : 0)
  const tagged = (habitat?.taggedCount ?? 0) + (previousHabitat && editing.retiredAnimal ? 1 : 0)
  const untagged = Math.max(0, base - tagged)
  const whole = config?.unit === 'head' || type === 'egg'
  const category = (historicalSource && editing.meatType) || animal?.meatType || habitat?.meatType
  const stockLabel = SALE_ITEM_TYPES.find(item => item.id === category)?.label
  const aquaticHarvest = type === 'harvest' && Boolean(enclosureId || animal)
  const legacyHarvest = editing?.type === 'harvest' && !editing.enclosureId && !editing.animalId

  function chooseAnimal(next) {
    setServerError('')
    setAnimal(next)
    if (next) {
      setValue('enclosureId', next.enclosureId || '')
      setValue('branchId', next.branchId || '')
    }
    if (reducesHead(type)) setValue('quantity', next ? 1 : '')
    if (type === 'harvest') setValue('harvestedHeads', next ? 1 : '')
  }

  async function submit(values) {
    setServerError('')
    const amount = Number(values.quantity)
    const yieldKg = Number(values.meatYieldKg)
    const harvestedHeads = aquaticHarvest ? Number(values.harvestedHeads) : 0
    const unchanged = historicalSource && amount === editing.quantity && harvestedHeads === (editing.harvestedHeads || 0)
    if (type === 'harvest' && !aquaticHarvest && !legacyHarvest) return setServerError(t('crops.fieldHarvestLink'))
    if (type !== 'harvest' && !enclosureId && !animal && !unchanged) return setServerError(t('animalPicker.sourceRequired'))
    if (!Number.isFinite(amount) || amount <= 0 || (whole && !Number.isInteger(amount))) {
      return setServerError(t(whole ? 'animalPicker.wholeQuantity' : 'animalPicker.positiveQuantity'))
    }
    const removed = reducesHead(type) ? amount : harvestedHeads
    if (!unchanged && habitat && !animal && removed > untagged) {
      return setServerError(t('animalPicker.untaggedLimit', { count: untagged }))
    }
    if (!unchanged && habitat && type === 'birth' && base + amount > habitat.capacity) return setServerError(t('animalPicker.capacityLimit'))

    const payload = {
      ...values, quantity: amount, unit, enclosureId: enclosureId || null, branchId: branchId || null,
      animalId: animal?.id || null, session: config?.hasSession ? values.session : null,
      quality: config?.hasSession ? values.quality : '',
      meatYieldKg: type === 'slaughter' && yieldKg > 0 ? yieldKg : null,
      harvestedHeads: harvestedHeads || null,
    }
    if (editing && Number(editing.quantity) === amount) delete payload.quantity
    onSaving(true)
    try {
      const result = submissionOnly
        ? await apiFetch('/production/submissions', { method: 'POST', body: JSON.stringify(payload) }).then(() => ({ error: null }))
        : editing ? await updateProduction(editing.id, payload) : await createProduction(payload)
      if (result.error) return setServerError(result.error)
      queryClient.invalidateQueries({ queryKey: ['production-records', farmId] })
      queryClient.invalidateQueries({ queryKey: ['order-tracker'] })
      queryClient.invalidateQueries({ queryKey: ['animal-search', farmId] })
      queryClient.invalidateQueries({ queryKey: ['livestock-habitats', farmId] })
      queryClient.invalidateQueries({ queryKey: ['sale-stock', farmId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard', farmId] })
      queryClient.invalidateQueries({ queryKey: ['production-submissions', user?.id] })
      onSaved()
    } catch (error) {
      setServerError(error.message)
    } finally {
      onSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4">
      {serverError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{serverError}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Label>{t('production.type')}
          <select className={selectClass} value={type} onChange={event => {
            const next = event.target.value
            setServerError('')
            setAnimal(null)
            setValue('type', next)
            setValue('quantity', '')
            setValue('meatYieldKg', '')
            setValue('harvestedHeads', '')
            if (!habitat?.productionTypes?.includes(next)) setValue('enclosureId', '')
          }}>
            {PRODUCTION_TYPES.map(row => <option key={row.id} value={row.id}>{i18n.language === 'bn' ? row.labelBn : row.label}</option>)}
          </select>
        </Label>
        <Label>{t('production.date')}<Input className="mt-1.5" type="date" max={farmDate()} required {...register('date')} /></Label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Label>{t('production.branch')}
          <select className={selectClass} value={branchId} disabled={Boolean(assignedBranch)} onChange={event => {
            setValue('branchId', event.target.value)
            setValue('enclosureId', '')
            chooseAnimal(null)
          }}>
            <option value="">{t('production.noBranch')}</option>
            {branchId && !branches.data?.some(row => row.id === branchId) && <option value={branchId}>{t('production.branch')}</option>}
            {branches.data?.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </Label>
        <Label>{t('animalPicker.enclosure')}
          <select className={selectClass} value={enclosureId} onChange={event => {
            const next = enclosures.find(row => row.id === event.target.value)
            setValue('enclosureId', event.target.value)
            if (next) setValue('branchId', next.branchId || '')
            chooseAnimal(null)
          }}>
            <option value="">{t('animalPicker.noEnclosure')}</option>
            {enclosureId && !compatible.some(row => row.id === enclosureId) && (
              <option value={enclosureId}>{editing?.enclosureName || habitat?.name || defaultEnclosure?.name || t('animalPicker.enclosure')}</option>
            )}
            {compatible.map(row => <option key={row.id} value={row.id}>{row.name} · {row.speciesId}</option>)}
          </select>
        </Label>
      </div>
      {type === 'harvest' && !aquaticHarvest && <Link to="/dashboard/crops" onClick={onCancel}
        className="block w-fit rounded-lg bg-sage/60 px-3 py-2 text-sm font-semibold text-forest-800 hover:underline">
        {t('crops.fieldHarvestLink')}
      </Link>}
      {(habitats.error || branches.error) && <p role="alert" className="text-sm text-red-800">{(habitats.error || branches.error).message}</p>}
      {habitat && <p className="text-sm text-forest-800">
        {t('animalPicker.occupancy', { count: habitat.occupied, capacity: habitat.capacity, species: habitat.speciesId })}
        {(reducesHead(type) || aquaticHarvest) && !animal && ` · ${t('animalPicker.untagged', { count: untagged })}`}
      </p>}
      <section className="space-y-2 rounded-xl border border-forest-100 p-3">
        <AnimalSearch key={`${type}/${branchId}/${enclosureId}`} branchId={branchId} enclosureId={enclosureId}
          activity={type} selected={animal} onSelect={chooseAnimal} autoSelect={Boolean(enclosureId) && !animal && !historicalSource} />
        <p className="text-xs text-forest-700">{t(reducesHead(type) ? 'animalPicker.removalHint' : 'animalPicker.groupHint')}</p>
      </section>
      <div className="grid gap-4 sm:grid-cols-3">
        <Label>{t('production.quantity')}
          <Input className="mt-1.5" type="number" min={whole ? 1 : 0} step={whole ? 1 : 'any'}
            readOnly={Boolean(animal) && reducesHead(type)} required {...register('quantity')} />
        </Label>
        <Label>{t('production.unit')}<Input className="mt-1.5" value={unit || ''} readOnly /></Label>
        {config?.hasSession && <Label>{t('production.session')}
          <select className={selectClass} {...register('session')}>
            {SESSIONS.map(session => <option key={session.id} value={session.id}>{i18n.language === 'bn' ? session.labelBn : session.label}</option>)}
          </select>
        </Label>}
      </div>
      {aquaticHarvest && <Label className="block">{t('animalPicker.harvestedHeads')}
        <Input className="mt-1.5" type="number" min="1" step="1" readOnly={Boolean(animal)} {...register('harvestedHeads')} />
      </Label>}
      {type === 'slaughter' && <div className="rounded-xl border border-forest-100 p-3">
        <Label>{t('animalPicker.meatYield')}<Input className="mt-1.5" type="number" min="0" step="any" {...register('meatYieldKg')} /></Label>
        {stockLabel && <p className="mt-2 text-xs text-forest-700">{t('animalPicker.stockCategory', { category: stockLabel })}</p>}
      </div>}
      {config?.hasSession && <Label>{t('production.quality')}
        <select className={selectClass} {...register('quality')}>
          <option value="">{t('production.noQuality')}</option>
          {QUALITY_GRADES.map(grade => <option key={grade} value={grade}>{grade.toUpperCase()}</option>)}
        </select>
      </Label>}
      <Label className="block">{t('production.recorder')}<Input className="mt-1.5" {...register('recorder')} /></Label>
      <Label className="block">{t('production.notes')}<Textarea className="mt-1.5" rows={2} {...register('notes')} /></Label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? t('common.loading') : editing ? t('common.save') : t('production.add')}</Button>
      </div>
    </form>
  )
}
