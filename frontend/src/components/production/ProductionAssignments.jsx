import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Split } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { apiFetch, queryString } from '@/lib/api'
import { orderName } from '@/lib/orderOptions'
import { useAuthStore } from '@/store/authStore'

export default function ProductionAssignments({ record, fmt }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (!record.allocation) return '—'
  const { assignments, unassigned, unit } = record.allocation
  return <div className="min-w-48 space-y-1 text-xs">
    {assignments.map(a => <div key={a.orderId} className="flex justify-between gap-3">
      <span className="break-words">{a.buyer}<small className="block text-forest-700">{a.reference}</small></span>
      <strong className="whitespace-nowrap tabular-nums">{fmt(a.quantity, unit)}</strong>
    </div>)}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="rounded-md bg-sage px-2 py-1 font-medium text-forest-800">{t('ops.splitLeft', { amount: fmt(unassigned, unit) })}</span>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 font-semibold text-forest-700 hover:underline">
        <Split className="size-3.5" />{t('ops.editSplits')}
      </button>
    </div>
    {open && <AssignmentEditor record={record} fmt={fmt} close={() => setOpen(false)} />}
  </div>
}

function AssignmentEditor({ record, fmt, close }) {
  const { t } = useTranslation()
  const user = useAuthStore(s => s.user)
  const client = useQueryClient()
  const [input, setInput] = useState({})
  const { branchId, allocation } = record
  const { product, unit, assignments, unassigned } = allocation
  const tracker = useQuery({
    queryKey: ['order-tracker', user.id, branchId, false],
    queryFn: ({ signal }) => apiFetch('/orders/tracker' + queryString({ branchId, forecast: 'plans' }), { signal }),
  })
  const targets = (tracker.data?.orders || []).flatMap(order => {
    if (order.branchId !== branchId || !['confirmed', 'in_production'].includes(order.orderStatus)) return []
    const line = order.items.find(item => item.product === product && (product !== 'harvest' || item.cropKey === allocation.cropKey))
    if (!line) return []
    const previous = assignments.find(a => a.orderId === order.id)?.quantity || 0
    const max = Number((line.quantity - line.actual + previous).toFixed(9))
    return max > 0 ? [{ order, previous, max }] : []
  })
  const changes = targets.map(({ order, previous }) => ({
    orderId: order.id, previous, quantity: Number(input[order.id] ?? previous),
  })).filter(c => c.previous !== c.quantity)
  const left = changes.reduce((n, c) => n + c.previous - c.quantity, unassigned)
  const stale = Object.keys(input).some(id => !targets.some(({ order }) => order.id === id))
  const save = useMutation({
    mutationFn: () => apiFetch('/production/' + record.id + '/assignments', {
      method: 'PUT', body: JSON.stringify({ changes }),
    }),
    onSuccess: close,
    onSettled: () => {
      for (const key of ['production-records', 'order-tracker', 'buyer-orders', 'sale-stock', 'daily-brief']) {
        client.invalidateQueries({ queryKey: [key] })
      }
    },
  })
  return <Dialog open onOpenChange={value => { if (!value && !save.isPending) close() }}>
    <DialogContent className="max-h-[92vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{t('ops.editSplits')}</DialogTitle></DialogHeader>
      <form className="space-y-4 text-sm" onSubmit={e => { e.preventDefault(); save.mutate() }}>
        <div className="rounded-xl bg-sage p-3 font-semibold">
          {record.cropName || orderName(t, product)} · {fmt(allocation.quantity, unit)} · {record.date}
          <div className="text-xs font-normal">{record.cropFieldName || record.enclosureName} {record.animalName}</div>
        </div>
        {assignments.filter(a => !targets.some(({ order }) => order.id === a.orderId)).map(a =>
          <p key={a.orderId}>{a.buyer} · {a.reference} · {t('ops.order_' + a.status)} · {fmt(a.quantity, unit)}</p>)}
        {tracker.isLoading && <p>{t('common.loading')}</p>}
        {tracker.isSuccess && !targets.length && <p>{t('ops.noSplitOrders')}</p>}
        <div className="max-h-[42vh] divide-y divide-forest-100 overflow-auto">
          {targets.map(({ order, previous, max }) => <label key={order.id} className="flex items-center justify-between gap-3 py-3 pr-1">
            <span className="min-w-0 break-words"><strong>{order.buyer}</strong> · {order.reference}
              <small className="block text-forest-700">{t('ops.readyBy')} {order.readyBy} · {t('ops.splitMax', { amount: fmt(max, unit) })}</small>
            </span>
            <Input type="number" min="0" max={max} step={product === 'egg' ? 1 : 'any'} className="w-24 shrink-0 text-right"
              placeholder="0" value={input[order.id] ?? (previous || '')} disabled={save.isPending}
              onChange={event => setInput({ ...input, [order.id]: event.target.value })} />
          </label>)}
        </div>
        <p className="font-semibold text-forest-800">{t('ops.splitLeft', { amount: fmt(Math.max(0, left), unit) })}</p>
        <div role="alert" className="text-red-800">{stale ? t('ops.splitChanged') : left < -1e-9 ? t('ops.splitExceeded') : tracker.error?.message || save.error?.message}</div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={save.isPending} onClick={close}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={save.isPending || stale || !changes.length || left < -1e-9}>{t('ops.saveAssignment')}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}
