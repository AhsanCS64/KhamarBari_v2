import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { SALE_ITEM_TYPES, PAYMENT_STATUSES, PAYMENT_METHODS_SALE } from '@/lib/saleOptions'
import { farmDate } from '@/lib/farmDates'
import AnimalSearch from '@/components/animals/AnimalSearch'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listBranches } from '@/services/branchService'
import { listEnclosures } from '@/services/enclosuresService'
import { createSale, updateSale, getProductionStock } from '@/services/salesService'
import { AlertTriangle, Info, PackageCheck, TrendingDown, Warehouse } from 'lucide-react'

export default function SaleDialog({ open, onOpenChange, editing, onSaved }) {
  const { t } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const user = useAuthStore((s) => s.user)
  const assignedBranch = user?.role === 'manager' ? user.branchId : null
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)
  const [branches, setBranches] = useState([])
  const [animal, setAnimal] = useState(null)
  const [selectedCropKey, setSelectedCropKey] = useState(undefined)
  const [enclosures, setEnclosures] = useState([])
  const [optionsError, setOptionsError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState('')
  const queryClient = useQueryClient()

  const schema = z.object({
    itemType: z.string().min(1, t('errors.required')),
    enclosureId: z.string().optional(),
    enclosureName: z.string().optional(),
    animalId: z.string().optional(),
    description: z.string().optional(),
    date: z.string().min(1, t('errors.required')),
    quantity: z.coerce.number().positive(t('errors.required')),
    unit: z.string().min(1, t('errors.required')),
    unitPrice: z.union([z.string().min(1, t('errors.required')), z.number()]).pipe(z.coerce.number().nonnegative()),
    paidAmount: z.coerce.number().nonnegative().optional(),
    buyer: z.string().min(2, t('errors.required')),
    buyerContact: z.string().optional(),
    paymentStatus: z.string().min(1, t('errors.required')),
    paymentMethod: z.string().min(1, t('errors.required')),
    branchId: z.string().optional(),
    notes: z.string().optional(),
  })

  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      itemType: 'animal',
      enclosureId: '',
      enclosureName: '',
      animalId: '',
      description: '',
      date: farmDate(),
      quantity: '',
      unit: 'head',
      unitPrice: '',
      paidAmount: '',
      buyer: '',
      buyerContact: '',
      paymentStatus: 'unpaid',
      paymentMethod: 'cash',
      branchId: '',
      notes: '',
    },
  })

  useEffect(() => {
    if (!open || !farm) return
    let active = true
    Promise.all([listBranches(farm.id), listEnclosures({ includeCounts: true })]).then(([branchResult, enclosureResult]) => {
      if (!active) return
      setBranches(branchResult.data)
      setEnclosures(enclosureResult.data)
      setOptionsError(branchResult.error || enclosureResult.error || '')
    })
    return () => { active = false }
  }, [open, farm])

  useEffect(() => {
    if (!open) return
    setServerError('')
    setOptionsError('')
    setAnimal(editing?.animalId ? { id: editing.animalId, tag: editing.animalName } : null)
    setSelectedCropKey(editing?.itemType === 'harvest' ? editing.cropKey ?? null : undefined)
    if (editing) {
      reset({
        itemType: editing.itemType,
        enclosureId: editing.enclosureId || '',
        enclosureName: editing.enclosureName || '',
        animalId: editing.animalId || '',
        description: editing.description || '',
        date: editing.date,
        quantity: editing.quantity,
        unit: editing.unit,
        unitPrice: editing.unitPrice,
        paidAmount: editing.paidAmount,
        buyer: editing.buyer || '',
        buyerContact: editing.buyerContact || '',
        paymentStatus: editing.paymentStatus,
        paymentMethod: editing.paymentMethod,
        branchId: editing.branchId || '',
        notes: editing.notes || '',
      })
    } else {
      reset({
        itemType: 'animal',
        enclosureId: '',
        enclosureName: '',
        animalId: '',
        description: '',
        date: farmDate(),
        quantity: '',
        unit: 'head',
        unitPrice: '',
        paidAmount: '',
        buyer: '',
        buyerContact: '',
        paymentStatus: 'unpaid',
        paymentMethod: 'cash',
        branchId: assignedBranch || (selectedBranchId !== 'all' ? selectedBranchId : ''),
        notes: '',
      })
    }
  }, [open, editing, assignedBranch, selectedBranchId, reset])

  const itemType = watch('itemType')
  const currentBranchId = watch('branchId')
  const selectedEnclosureId = watch('enclosureId')
  const quantity = watch('quantity')
  const unitPrice = watch('unitPrice')
  const paidAmount = watch('paidAmount')
  const computedTotal = Number(quantity || 0) * Number(unitPrice || 0)
  const quantityVal = Number(quantity || 0)
  const itemConfig = SALE_ITEM_TYPES.find(item => item.id === itemType)
  const standardUnit = editing?.itemType === itemType && quantityVal === editing.quantity ? editing.unit : itemConfig?.unit
  const stockQuery = useQuery({
    queryKey: ['sale-stock', farm?.id, user?.id, currentBranchId],
    queryFn: ({ signal }) => getProductionStock(currentBranchId, signal),
    enabled: open && Boolean(farm?.id),
  })
  const stock = stockQuery.data || {}
  const stockLoading = stockQuery.isFetching

  // Current stock entry for selected type
  const crops = stock.harvest?.crops || []
  const currentStock = itemType === 'harvest' ? crops.find(crop => crop.key === selectedCropKey) : stock[itemType]
  // For editing: add back what this record originally sold so we don't block self
  const editingBack = editing && editing.itemType === itemType && (editing.branchId || '') === currentBranchId &&
    (itemType !== 'harvest' || (editing.cropKey ?? null) === selectedCropKey)
    ? Number(editing.quantity || 0) : 0
  const effectiveAvailable = currentStock ? currentStock.available + editingBack : null

  // Filter enclosures by branch
  const filteredEnclosures = enclosures.filter((e) => {
    if (!currentBranchId || currentBranchId === 'none') return true
    return e.branchId === currentBranchId
  })

  // Selected enclosure object
  const selectedEnclosure = enclosures.find((e) => e.id === selectedEnclosureId)
  const linkSource = itemConfig?.fromProduction && itemType !== 'harvest'
  const sources = new Map((currentStock?.sources || []).map(source => [
    source.enclosureId, Math.min(effectiveAvailable, source.remaining + (editing?.enclosureId === source.enclosureId ? editingBack : 0)),
  ]))
  const sourceChoices = filteredEnclosures.filter(e => sources.get(e.id) > 0 || e.id === selectedEnclosureId)
  const sourceAvailable = linkSource && selectedEnclosureId ? sources.get(selectedEnclosureId) : undefined
  const available = sourceAvailable ?? effectiveAvailable

  const historicalSource = editing?.itemType === 'animal' && (editing.branchId || '') === currentBranchId &&
    (editing.enclosureId || '') === selectedEnclosureId && (editing.animalId || '') === (animal?.id || '')
  const sameHabitat = editing?.itemType === 'animal' && selectedEnclosureId && editing.enclosureId === selectedEnclosureId
  const availableHeadcount = (selectedEnclosure?.occupied || 0) + (sameHabitat ? editing.quantity : 0)
  const untagged = Math.max(0, availableHeadcount - (selectedEnclosure?.taggedCount || 0) - (sameHabitat && editing.animalId ? 1 : 0))

  function chooseAnimal(next) {
    setServerError('')
    setAnimal(next)
    setValue('animalId', next?.id || '')
    if (next) {
      setValue('enclosureId', next.enclosureId || '')
      setValue('branchId', next.branchId || '')
    }
    setValue('quantity', next ? 1 : '')
  }

  const onSubmit = async (values) => {
    setServerError('')

    // 1. Validation for Live Animals from Enclosure: cannot exceed occupied headcount!
    if (['animal', 'egg'].includes(values.itemType) && !Number.isInteger(Number(values.quantity))) {
      setServerError(t('animalPicker.wholeQuantity'))
      return
    }

    if (values.itemType === 'animal' && values.animalId && Number(values.quantity) !== 1) {
      setServerError('A sale linked to an individual animal must have quantity 1.')
      return
    }

    const unchanged = historicalSource && editing.quantity === Number(values.quantity)
    if (values.itemType === 'animal' && !unchanged) {
      if (!selectedEnclosureId && !animal) return setServerError(t('animalPicker.sourceRequired'))
      if (selectedEnclosure && !animal && Number(values.quantity) > untagged) {
        return setServerError(t('animalPicker.untaggedLimit', { count: untagged }))
      }
    }

    // 2. Validation for Production-backed Stock items (Beef, Mutton, Chicken, Fish, Milk, Eggs)
    const typeDef = SALE_ITEM_TYPES.find((t) => t.id === values.itemType)
    if (values.itemType === 'harvest' && selectedCropKey === undefined) {
      return setServerError(t('crops.chooseStock'))
    }
    if (typeDef?.fromProduction && effectiveAvailable !== null) {
      if (sourceAvailable != null && Number(values.quantity) - sourceAvailable > 1e-9) {
        return setServerError(t('sales.sourceLimit'))
      }
      if (Number(values.quantity) - effectiveAvailable > 1e-9 && editingBack !== Number(values.quantity)) {
        setServerError(
          `Only ${effectiveAvailable.toLocaleString()} ${currentStock?.unit || 'units'} of ${typeDef.label} available from production. Record more production or reduce quantity.`
        )
        return
      }
    }

    if (values.paymentStatus === 'partial' && (!(values.paidAmount > 0) || values.paidAmount >= computedTotal)) {
      return setServerError(t('animalPicker.partialPayment'))
    }
    setSubmitting(true)
    const payload = {
      ...values,
      farmId: farm.id,
      unit: values.itemType === 'other' ? values.unit : standardUnit,
      branchId: values.branchId || null,
      enclosureId: values.itemType === 'animal' || linkSource ? values.enclosureId || null : null,
      animalId: values.itemType === 'animal' ? animal?.id || null : null,
      cropKey: values.itemType === 'harvest' ? selectedCropKey : null,
    }

    if (payload.paymentStatus === 'paid') payload.paidAmount = computedTotal
    if (payload.paymentStatus === 'unpaid') payload.paidAmount = 0

    const { error } = editing
      ? await updateSale(editing.id, payload)
      : await createSale(payload)

    setSubmitting(false)
    if (error) { setServerError(error); return }
    queryClient.invalidateQueries({ queryKey: ['sale-stock', farm.id] })
    queryClient.invalidateQueries({ queryKey: ['livestock-habitats', farm.id] })
    queryClient.invalidateQueries({ queryKey: ['animal-search', farm.id] })
    queryClient.invalidateQueries({ queryKey: ['dashboard', farm.id] })
    window.dispatchEvent(new Event('khamar:enclosures-changed'))
    onOpenChange(false)
    onSaved?.()
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!submitting) onOpenChange(next) }}>
      <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? t('sales.edit') : t('sales.add')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {(serverError || optionsError || stockQuery.error) && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs px-3.5 py-2.5 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{serverError || optionsError || stockQuery.error?.message}</span>
            </div>
          )}

          {/* Type & Date */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>{t('sales.itemType')}</Label>
              <Select
                value={itemType}
                onValueChange={(v) => {
                  setValue('itemType', v, { shouldValidate: true })
                  setSelectedCropKey(undefined)
                  setValue('enclosureId', '')
                  chooseAnimal(null)
                  const found = SALE_ITEM_TYPES.find((s) => s.id === v)
                  setValue('unit', found?.unit || 'unit')
                }}
              >
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SALE_ITEM_TYPES.map((s) => {
                    const st = stock[s.id]
                    return (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="flex items-center gap-2 w-full">
                          <span>{s.label}</span>
                          {st && st.produced > 0 && s.fromProduction && (
                            <span className={`ml-auto text-[10px] font-mono rounded px-1.5 py-0.5 ${st.available > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                              {st.available > 0 ? `${st.available.toLocaleString()} ${st.unit}` : 'sold out'}
                            </span>
                          )}
                          {s.id === 'animal' && (
                            <span className="ml-auto text-[10px] font-mono rounded px-1.5 py-0.5 bg-emerald-100 text-emerald-800">
                              {filteredEnclosures.reduce((sum, e) => sum + Number(e.occupied || 0), 0)} live heads
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('sales.date')}</Label>
              <Input type="date" {...register('date')} className="mt-1.5" />
              {errors.date && <p className="mt-1 text-xs text-red-600">{errors.date.message}</p>}
            </div>
          </div>

          {/* Branch Picker */}
          <div>
            <Label>{t('sales.branch')}</Label>
            <Select value={currentBranchId || 'none'} disabled={Boolean(assignedBranch)} onValueChange={v => {
              setValue('branchId', v === 'none' ? '' : v)
              setSelectedCropKey(undefined)
              setValue('enclosureId', '')
              if (itemType === 'animal') chooseAnimal(null)
            }}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('sales.noBranch')}</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {linkSource && !editing?.buyerOrderId && (
            <div>
              <Label htmlFor="sale-source">{t('sales.source')}</Label>
              <select id="sale-source" className="mt-1.5 h-10 w-full rounded-xl border border-forest-100 bg-white px-3 text-sm"
                disabled={stockLoading} value={selectedEnclosureId || ''}
                onChange={event => setValue('enclosureId', event.target.value)}>
                <option value="">{t(stockLoading ? 'common.loading' : 'sales.pooled')}</option>
                {selectedEnclosureId && !selectedEnclosure && <option value={selectedEnclosureId}>{editing?.enclosureName || t('sales.source')}</option>}
                {sourceChoices.map(e => <option key={e.id} value={e.id}>
                  {e.name}{sources.has(e.id) ? ` · ${sources.get(e.id).toLocaleString()} ${standardUnit}` : ''}
                </option>)}
              </select>
              <p className="mt-1.5 text-xs text-forest-700">{t('sales.sourceHint')}</p>
            </div>
          )}

          {itemType === 'harvest' && (
            <Label className="block">{t('crops.cropStock')}
              <select className="mt-1.5 h-10 w-full rounded-xl border border-forest-100 bg-white px-3 text-sm"
                value={selectedCropKey === undefined ? '' : JSON.stringify(selectedCropKey)}
                onChange={event => setSelectedCropKey(event.target.value ? JSON.parse(event.target.value) : undefined)}>
                <option value="">{t(stockLoading ? 'common.loading' : 'crops.chooseStock')}</option>
                {selectedCropKey !== undefined && !currentStock && (
                  <option value={JSON.stringify(selectedCropKey)}>{editing?.cropName || t('crops.unnamedStock')}</option>
                )}
                {crops.map(crop => <option key={JSON.stringify(crop.key)} value={JSON.stringify(crop.key)}>
                  {crop.name || t('crops.unnamedStock')} · {crop.available.toLocaleString()} kg
                </option>)}
              </select>
              {!stockLoading && !crops.length && <span className="mt-1.5 block text-xs text-forest-700">{t('crops.noStock')}</span>}
            </Label>
          )}

          {/* 1. LIVE ANIMAL ENCLOSURE SELECTION & POPULATION REDUCTION */}
          {itemType === 'animal' && (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5 text-xs font-bold text-forest-900">
                  <Warehouse className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Enclosure / Habitat to Sell From</span>
                </Label>
                {selectedEnclosure && (
                  <span className="text-[11px] font-mono font-bold text-emerald-800">
                    Occupied: {selectedEnclosure.occupied} / {selectedEnclosure.capacity} heads
                  </span>
                )}
              </div>

              <Select
                value={selectedEnclosureId || 'none'}
                onValueChange={(v) => {
                  const id = v === 'none' ? '' : v
                  setValue('enclosureId', id)
                  chooseAnimal(null)
                  const found = enclosures.find((e) => e.id === id)
                  setValue('enclosureName', found ? found.name : '')
                  if (found) setValue('branchId', found.branchId || '')
                }}
              >
                <SelectTrigger className="bg-white"><SelectValue placeholder="Select Enclosure to Sell Animals From" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific enclosure</SelectItem>
                  {filteredEnclosures.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} ({e.speciesNote || e.speciesId} · {e.occupied} occupied)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Dynamic Enclosure Population Change Preview */}
              {selectedEnclosure && (
                <div className="mt-2 text-[11px] text-emerald-900 bg-white p-2.5 rounded-lg border border-emerald-200 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                  <div>
                    <strong>Enclosure Headcount Mapping:</strong> Selling{' '}
                    <span className="font-mono font-bold">{quantityVal || 0}</span> live head{quantityVal !== 1 ? 's' : ''} will deduct from{' '}
                    <strong>{selectedEnclosure.name}</strong>.
                    <div className="mt-0.5 text-emerald-800">
                      Remaining in enclosure after sale:{' '}
                      <span className="font-mono font-bold">
                        {Math.max(0, availableHeadcount - quantityVal).toLocaleString()}
                      </span>{' '}
                      heads.
                    </div>
                  </div>
                </div>
              )}

              <AnimalSearch key={`${currentBranchId}/${selectedEnclosureId}`}
                branchId={currentBranchId} enclosureId={selectedEnclosureId} selected={animal}
                onSelect={chooseAnimal} autoSelect={Boolean(selectedEnclosureId) && !animal && !historicalSource} />
              <p className="text-xs text-forest-800">{selectedEnclosure && !animal
                ? t('animalPicker.untagged', { count: untagged }) : t('animalPicker.removalHint')}</p>
            </div>
          )}

          {/* 2. Stock availability banner for production-backed types (Beef, Mutton, Chicken, Fish, Milk, Eggs) */}
          {(() => {
            const typeDef = SALE_ITEM_TYPES.find((t) => t.id === itemType)
            if (!typeDef?.fromProduction || !currentStock) return null
            const qtyVal = Number(quantity || 0)
            const isOver = available !== null && qtyVal - available > 1e-9
            return (
              <div className={`rounded-xl px-3.5 py-2.5 text-[11px] flex items-start gap-2 border ${
                isOver
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : available === 0
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                {isOver
                  ? <TrendingDown className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  : available === 0
                  ? <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  : <PackageCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                }
                <div>
                  <strong>{sourceAvailable != null ? selectedEnclosure?.name : t('sales.productionStock')}</strong>{' · '}
                  <span className="font-mono font-bold">{(available ?? 0).toLocaleString()} {currentStock.unit}</span> {t('sales.availableStock')}
                  {stockLoading && <span className="ml-1 opacity-60">(loading…)</span>}
                  <div className="mt-0.5 opacity-80">
                    {sourceAvailable == null && t('sales.stockSummary', { produced: currentStock.produced.toLocaleString(), sold: currentStock.sold.toLocaleString() })}
                    {sourceAvailable == null && currentStock.reserved > 0 && ' · ' + t('sales.reservedStock', { amount: currentStock.reserved.toLocaleString() })}
                    {sourceAvailable != null && isOver && t('sales.sourceLimit')}
                    {qtyVal > 0 && !isOver && (
                      <span>{sourceAvailable == null && ' · '}{t('sales.remainingStock')} <strong>{Math.max(0, available - qtyVal).toLocaleString()}</strong></span>
                    )}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Quantity, Unit, Unit Price */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label>{t('sales.quantity')}</Label>
              <Input type="number" step={['animal', 'egg'].includes(itemType) ? 1 : 'any'} min="0"
                readOnly={itemType === 'animal' && Boolean(animal)} {...register('quantity')} className="mt-1.5" />
              {errors.quantity && <p className="mt-1 text-xs text-red-600">{errors.quantity.message}</p>}
            </div>
            <div>
              <Label>{t('sales.unit')}</Label>
              {itemType === 'other' ? <Input {...register('unit')} className="mt-1.5" />
                : <Input value={standardUnit || ''} readOnly className="mt-1.5" />}
            </div>
            <div>
              <Label>{t('sales.unitPrice')} (৳)</Label>
              <Input type="number" step="0.01" {...register('unitPrice')} className="mt-1.5" />
              {errors.unitPrice && <p className="mt-1 text-xs text-red-600">{errors.unitPrice.message}</p>}
            </div>
          </div>

          <div className="rounded-xl bg-sage/40 px-3 py-2 text-sm">
            {t('sales.total')}: <b>৳{computedTotal.toLocaleString()}</b>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>{t('sales.paymentStatus')}</Label>
              <Select value={watch('paymentStatus')} onValueChange={(v) => setValue('paymentStatus', v)}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_STATUSES.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('sales.paymentMethod')}</Label>
              <Select value={watch('paymentMethod')} onValueChange={(v) => setValue('paymentMethod', v)}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS_SALE.map((p) => (
                    <SelectItem key={p} value={p}>{p.toUpperCase()}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {watch('paymentStatus') === 'partial' && (
            <div>
              <Label>{t('sales.paidAmount')} (৳)</Label>
              <Input type="number" step="0.01" {...register('paidAmount')} className="mt-1.5" />
              {paidAmount && (
                <p className="mt-1 text-xs text-forest-700/70">
                  {t('sales.outstanding')}: ৳{Math.max(0, computedTotal - Number(paidAmount)).toLocaleString()}
                </p>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>{t('sales.buyer')}</Label>
              <Input {...register('buyer')} className="mt-1.5" />
              {errors.buyer && <p className="mt-1 text-xs text-red-600">{errors.buyer.message}</p>}
            </div>
            <div>
              <Label>{t('sales.buyerContact')}</Label>
              <Input {...register('buyerContact')} className="mt-1.5" inputMode="tel" />
            </div>
          </div>

          <div>
            <Label>{t('sales.notes')}</Label>
            <Textarea rows={2} {...register('notes')} className="mt-1.5" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={submitting} className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold">
              {submitting ? t('common.loading') : editing ? t('common.save') : t('sales.add')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
