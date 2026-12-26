import banner from '@/assets/banner-buyerorders.webp'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PackageCheck, CalendarDays, ClipboardList, MapPin, Phone, Plus, Trash2, Truck } from 'lucide-react'
import OperationsPage, { Field, Notice, Pagination, panelClass, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { apiFetch, queryString } from '@/lib/api'
import { farmDate } from '@/lib/farmDates'
import { companyWide } from '@/lib/access'
import { nextOrderAction, orderName, orderProducts, orderStates } from '@/lib/orderOptions'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

const orderTone = {
  draft: { accent: 'slate', badge: 'neutral' },
  confirmed: { accent: 'teal', badge: 'teal' },
  in_production: { accent: 'amber', badge: 'amber' },
  ready: { accent: 'emerald', badge: 'emerald' },
  fulfilled: { accent: 'emerald', badge: 'emerald' },
  cancelled: { accent: 'coral', badge: 'coral' },
}

function freshLine() {
  return { key: crypto.randomUUID(), product: 'harvest', cropName: '', quantity: '', unitPrice: '' }
}

function OrderEditor({ initial, defaultBranch, branches, allowBranch, busy, close, save }) {
  const { t } = useTranslation()
  const [branchId, setBranchId] = useState(initial?.branchId || defaultBranch)
  const [lines, setLines] = useState(() => initial?.items.map(item => ({ ...item, key: item.id })) ?? [freshLine()])
  const crops = useQuery({
    queryKey: ['order-catalog', branchId],
    queryFn: () => apiFetch('/orders/products' + queryString({ branchId })),
    enabled: Boolean(branchId),
  })
  function setLine(key, patch) {
    setLines(rows => rows.map(row => row.key === key ? { ...row, ...patch } : row))
  }

  function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    save({ ...data, branchId,
      items: lines.map(({ product, cropName, quantity, unitPrice }) => ({
        product, cropName, quantity: Number(quantity), unitPrice: Number(unitPrice),
      })),
    })
  }
  return (
    <form className={panelClass + ' space-y-5'} data-accent="amber" onSubmit={submit}>
      <h2 className="text-lg font-bold text-forest-900">{t(initial ? 'common.edit' : 'ops.newOrder')}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {allowBranch && <Field label={t('ops.branch')}><select className={selectClass} required value={branchId} onChange={e => setBranchId(e.target.value)}>
          <option value="">{t('ops.chooseBranch')}</option>
          {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </select></Field>}
        <Field label={t('ops.buyer')}><Input name="buyer" required maxLength={150} defaultValue={initial?.buyer} /></Field>
        <Field label={t('ops.buyerContact')}><Input name="buyerContact" maxLength={100} defaultValue={initial?.buyerContact} /></Field>
        <Field label={t('ops.deliveryLocation')}><Input name="deliveryLocation" maxLength={250} defaultValue={initial?.deliveryLocation} /></Field>
        <Field label={t('ops.orderDate')}><Input type="date" name="orderDate" required max={farmDate()} defaultValue={initial?.orderDate || farmDate()} /></Field>
        <Field label={t('ops.readyBy')}><Input type="date" name="readyBy" required defaultValue={initial?.readyBy} /></Field>
        <Field label={t('ops.deliveryDate')}><Input type="date" name="deliveryDate" required defaultValue={initial?.deliveryDate} /></Field>
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-forest-700/80">{t('ops.orderItems')}</legend>
        <datalist id="order-crops">{crops.data?.crops.map(name => <option key={name} value={name} />)}</datalist>
        {lines.map(line => (
          <div key={line.key} className="grid grid-cols-2 items-end gap-3 rounded-xl border border-forest-100/80 bg-[#f6faf3] p-3.5 md:grid-cols-[1fr_1.2fr_1fr_1fr_auto]">
            <Field label={t('ops.product')}><select className={selectClass} value={line.product} onChange={e => setLine(line.key, { product: e.target.value })}>
              {Object.keys(orderProducts).map(product => <option key={product} value={product}>{orderName(t, product)}</option>)}
            </select></Field>
            {line.product === 'harvest' ? <Field label={t('ops.cropName')}><Input list="order-crops" required maxLength={100}
              value={line.cropName} onChange={e => setLine(line.key, { cropName: e.target.value })} /></Field> : <span className="hidden md:block" />}
            <Field label={t('ops.quantityUnit', { unit: orderProducts[line.product] })}><Input type="number" required min={line.product === 'egg' ? 1 : 0.001}
              step={line.product === 'egg' ? 1 : 'any'} value={line.quantity} onChange={e => setLine(line.key, { quantity: e.target.value })} /></Field>
            <Field label={t('ops.unitPrice')}><Input type="number" required min="0" step=".01" value={line.unitPrice}
              onChange={e => setLine(line.key, { unitPrice: e.target.value })} /></Field>
            <Button type="button" variant="ghost" size="icon" aria-label={t('ops.removeLine')} disabled={lines.length === 1}
              onClick={() => setLines(rows => rows.filter(row => row.key !== line.key))}><Trash2 size={17} /></Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="rounded-xl bg-white" disabled={lines.length >= 30} onClick={() => setLines(rows => [...rows, freshLine()])}>
          <Plus size={17} />{t('ops.addLine')}
        </Button>
      </fieldset>
      <Field label={t('ops.orderNotes')}><Textarea name="notes" maxLength={2000} defaultValue={initial?.notes} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !branchId}>{t('common.save')}</Button>
        <Button type="button" variant="outline" onClick={close}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

export default function BuyerOrdersPage() {
  const { t, i18n } = useTranslation()
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const [editor, setEditor] = useState(null)
  const [selection, setSelection] = useState({ branchId, page: 1, status: '' })
  const page = selection.branchId === branchId ? selection.page : 1
  const client = useQueryClient()
  const prefix = ['buyer-orders', user.id]
  const branches = useQuery({ queryKey: ['order-branches', user.id], queryFn: () => apiFetch('/branches?status=active') })
  const records = useQuery({
    queryKey: [...prefix, branchId, page, selection.status],
    queryFn: () => apiFetch('/orders' + queryString({ branchId, page, status: selection.status })),
  })
  const mutation = useMutation({
    mutationFn: ({ id, action, body }) => apiFetch('/orders' + (id ? '/' + id : '') + (action ? '/actions' : ''), {
      method: id && !action ? 'PATCH' : 'POST', body: JSON.stringify(action ? { action } : body),
    }),
    onSuccess() {
      setEditor(null)
      client.invalidateQueries({ queryKey: prefix })
      client.invalidateQueries({ queryKey: ['production-records'] })
      client.invalidateQueries({ queryKey: ['order-tracker'] })
      client.invalidateQueries({ queryKey: ['daily-brief'] })
      client.invalidateQueries({ queryKey: ['sale-stock'] })
      client.invalidateQueries({ queryKey: ['sales'] })
    },
  })
  const money = new Intl.NumberFormat(i18n.language, { style: 'currency', currency: 'BDT' })

  return (
    <OperationsPage
      photo={banner}
      eyebrow={t('overview.finance')}
      icon={ClipboardList}
      title={t('sidebar.orders')}
      description={t('ops.ordersIntro')}
      theme="finance"
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="ws-btn-glass" asChild>
            <Link to="/dashboard/deliveries"><Truck size={16} />{t('sidebar.deliveries')}</Link>
          </Button>
          <Button variant="outline" className="ws-btn-glass" asChild>
            <Link to="/dashboard/tracker"><PackageCheck size={16} />{t('sidebar.tracker')}</Link>
          </Button>
          <Button className="ws-btn-primary" disabled={!branches.data?.branches.length} onClick={() => setEditor({})}>
            <Plus size={17} />{t('ops.newOrder')}
          </Button>
        </div>
      }
    >
      <Notice error={records.error?.message || branches.error?.message || mutation.error?.message} />
      {branches.isSuccess && !branches.data.branches.length && <Notice>{t('ops.branchRequired')}</Notice>}
      {editor && (
        <OrderEditor key={editor.id || 'new'} initial={editor.id ? editor : null}
          allowBranch={companyWide(user) && (!editor.id || editor.status === 'draft')} branches={branches.data?.branches || []}
          defaultBranch={user.branchId || (branchId === 'all' ? '' : branchId)} busy={mutation.isPending}
          close={() => setEditor(null)} save={body => mutation.mutate({ id: editor.id, body })} />
      )}
      <div className="ws-toolbar max-w-sm">
        <Field label={t('ops.status')}>
          <select value={selection.status} className={selectClass}
            onChange={e => setSelection({ branchId, page: 1, status: e.target.value })}>
            <option value="">{t('ops.allStatuses')}</option>
            {orderStates.map(status => <option key={status} value={status}>{t('ops.order_' + status)}</option>)}
          </select>
        </Field>
      </div>
      {records.isPending && <Notice>{t('common.loading')}</Notice>}
      {records.isSuccess && !records.data.orders.length && <Notice>{t('ops.noOrders')}</Notice>}
      <div className="grid gap-4">
        {records.data?.orders.map(row => {
          const action = nextOrderAction[row.status]
          const needsStock = action === 'ready' && row.items.some(item => item.assigned !== item.quantity)
          const tone = orderTone[row.status] || { accent: 'slate', badge: 'neutral' }
          const orderTotal = row.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
          return (
            <article className={panelClass + ' space-y-4'} data-accent={tone.accent} key={row.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700/70">
                    <span className="font-mono">{row.reference}</span> · {branches.data?.branches.find(branch => branch.id === row.branchId)?.name || t('ops.inactiveBranch')}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-forest-900">{row.buyer}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold tabular-nums text-forest-900">{money.format(orderTotal)}</span>
                  <span className={`ws-badge ${tone.badge}`}>{t('ops.order_' + row.status)}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-forest-700/80">
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} className="text-emerald-700" />{t('ops.readyBy')} {row.readyBy} · {t('ops.deliveryDate')} {row.deliveryDate}</span>
                {row.deliveryLocation && <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-emerald-700" />{row.deliveryLocation}</span>}
                {row.buyerContact && <span className="inline-flex items-center gap-1.5"><Phone size={13} className="text-emerald-700" />{row.buyerContact}</span>}
              </div>
              <ul className="divide-y divide-forest-100/70 rounded-xl border border-forest-100/80 bg-[#f7faf4] px-4 text-sm">
                {row.items.map(item => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-x-4 py-2.5">
                    <span><strong className="text-forest-900">{orderName(t, item.product, item.cropName)}</strong> <span className="text-forest-700/75">· {item.quantity} {item.unit}</span></span>
                    <span className="font-semibold tabular-nums text-forest-900">{money.format(item.quantity * item.unitPrice)}</span>
                  </li>
                ))}
              </ul>
              {row.notes && <p className="whitespace-pre-wrap break-words rounded-lg border-l-2 border-emerald-300 bg-[#fafcf8] px-3 py-2 text-sm text-forest-800">{row.notes}</p>}
              {action && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {['draft', 'confirmed', 'in_production'].includes(row.status) && (
                    <Button variant="outline" size="sm" className="rounded-xl bg-white" onClick={() => setEditor(row)}>{t('common.edit')}</Button>
                  )}
                  {row.status === 'ready' && <Button size="sm" asChild>
                    <Link to={'/dashboard/deliveries?order=' + row.id}><Truck size={16} />
                      {t(row.delivery?.arrivedAt ? 'delivery.arrived' : row.delivery?.dispatchedAt ? 'delivery.road' : 'delivery.plan')}
                    </Link>
                  </Button>}
                  {!row.delivery?.dispatchedAt && <>
                    {needsStock ? <Button size="sm" className="rounded-xl" asChild>
                      <Link to={'/dashboard/tracker?order=' + row.id}><PackageCheck size={16} />{t('ops.assignStock')}</Link>
                    </Button> : <Button size="sm" className="rounded-xl" disabled={mutation.isPending} onClick={() => {
                      if (action !== 'fulfill' || window.confirm(t('ops.confirmFulfillment'))) mutation.mutate({ id: row.id, action })
                    }}>{t('ops.action_' + action)}</Button>}
                    <Button variant="outline" size="sm" className="rounded-xl border-rose-200 bg-white text-rose-700 hover:bg-rose-50" disabled={mutation.isPending}
                      onClick={() => window.confirm(t('ops.confirmCancelOrder')) && mutation.mutate({ id: row.id, action: 'cancel' })}>{t('ops.cancelOrder')}</Button>
                  </>}
                </div>
              )}
            </article>
          )
        })}
      </div>
      <Pagination page={page} total={records.data?.total || 0} setPage={page => setSelection({ ...selection, branchId, page })} />
    </OperationsPage>
  )
}
