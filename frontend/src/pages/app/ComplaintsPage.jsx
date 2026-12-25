import banner from '@/assets/banner-complaints.webp'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Lock, MessageSquare, Paperclip, Plus } from 'lucide-react'
import OperationsPage, { Field, Notice, Pagination, panelClass, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { apiFetch, queryString } from '@/lib/api'
import { farmDate } from '@/lib/farmDates'
import { companyWide } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

const categories = ['safety', 'pay', 'workplace', 'supervisor', 'other']
const statusStyle = {
  submitted: { accent: 'amber', badge: 'amber' },
  forwarded: { accent: 'teal', badge: 'teal' },
  returned: { accent: 'coral', badge: 'coral' },
  resolved: { accent: 'emerald', badge: 'emerald' },
  declined: { accent: 'slate', badge: 'neutral' },
}

function actions(row, user) {
  if (row.submittedBy === user.id) return row.status === 'returned' ? ['resubmit'] : []
  if (row.status === 'submitted') {
    if (row.privateToOwner && user.role === 'owner') return ['return', 'resolve']
    if (!row.privateToOwner && user.role === 'supervisor') return ['forward', 'return', 'decline']
  }
  if (row.status === 'forwarded' && ['owner', 'manager'].includes(user.role)) return ['resolve']
  return []
}

function readImage(file, invalidMessage) {
  if (!file?.size) return Promise.resolve(undefined)
  if (file.size > 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) return Promise.reject(new Error(invalidMessage))
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error(invalidMessage))
    reader.readAsDataURL(file)
  })
}

export default function ComplaintsPage() {
  const { t, i18n } = useTranslation()
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const [creating, setCreating] = useState(false)
  const [review, setReview] = useState(null)
  const [attachment, setAttachment] = useState(null)
  const [pagination, setPagination] = useState({ branchId, page: 1 })
  const page = pagination.branchId === branchId ? pagination.page : 1
  const client = useQueryClient()
  const prefix = ['complaints', user.id]
  const records = useQuery({
    queryKey: [...prefix, branchId, page],
    queryFn: () => apiFetch('/complaints' + queryString({ branchId, page })),
  })
  const save = useMutation({
    async mutationFn({ id, body, file }) {
      const image = await readImage(file, t('ops.imageLimit'))
      return apiFetch('/complaints' + (id ? '/' + id : ''), {
        method: id ? 'PATCH' : 'POST', body: JSON.stringify({ ...body, attachment: image }),
      })
    },
    onSuccess() {
      setReview(null)
      setCreating(false)
      client.invalidateQueries({ queryKey: prefix })
    },
  })
  const image = useMutation({
    mutationFn: id => apiFetch('/complaints/' + id + '/attachment'),
    onSuccess(data, id) { setAttachment({ id, image: data.attachment }) },
  })
  function submit(event) {
    event.preventDefault()
    const { image: file, ...body } = Object.fromEntries(new FormData(event.currentTarget))
    save.mutate({ body, file })
  }

  return (
    <OperationsPage
      photo={banner}
      eyebrow={t('overview.operations')}
      icon={MessageSquare}
      title={t('sidebar.complaints')}
      description={t('ops.complaintIntro')}
      theme="plum"
      action={!companyWide(user) && (
        <Button className="ws-btn-primary" onClick={() => setCreating(!creating)}>
          <Plus size={17} />{t('ops.newComplaint')}
        </Button>
      )}
    >
      <Notice error={records.error?.message || save.error?.message || image.error?.message} />
      {creating && (
        <form onSubmit={submit} className={panelClass + ' grid gap-4 sm:grid-cols-2'} data-accent="plum">
          <Field label={t('ops.category')}><select className={selectClass} name="category" required>
            {categories.map(category => <option key={category} value={category}>{t('ops.category_' + category)}</option>)}
          </select></Field>
          <Field label={t('ops.incidentDate')}><Input type="date" name="incidentDate" defaultValue={farmDate()} max={farmDate()} required /></Field>
          <div className="sm:col-span-2"><Field label={t('ops.description')}><Textarea name="description" required minLength={10} maxLength={4000} /></Field></div>
          <Field label={t('ops.attachment')}><Input type="file" name="image" accept="image/png,image/jpeg" /></Field>
          <p className="self-end text-sm text-forest-700/80">{t('ops.privateComplaint')}</p>
          <div className="flex gap-2 sm:col-span-2 pt-1">
            <Button disabled={save.isPending}>{t('ops.submit')}</Button>
            <Button type="button" variant="outline" onClick={() => setCreating(false)}>{t('common.cancel')}</Button>
          </div>
        </form>
      )}
      {records.isPending && <Notice>{t('common.loading')}</Notice>}
      {records.isSuccess && !records.data.complaints.length && <Notice>{t('ops.noComplaints')}</Notice>}
      <div className="grid gap-4">
        {records.data?.complaints.map(row => {
          const st = statusStyle[row.status] || { accent: 'slate', badge: 'neutral' }
          return (
            <article key={row.id} className={panelClass + ' space-y-3.5'} data-accent={st.accent}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-forest-900">{t('ops.category_' + row.category)}</h2>
                  <p className="mt-0.5 text-xs font-medium text-forest-700/70">{row.submitterName} · {row.incidentDate}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`ws-badge ${st.badge}`}>{t('ops.complaint_' + row.status)}</span>
                  {row.privateToOwner && (
                    <span className="ws-badge plum"><Lock size={11} />{t('ops.private')}</span>
                  )}
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words rounded-xl border border-forest-100/70 bg-[#f9fbf8] p-3.5 text-sm leading-relaxed text-forest-900">
                {row.description}
              </p>
              {row.hasAttachment && (
                <Button variant="outline" size="sm" className="rounded-xl bg-white" onClick={() => attachment?.id === row.id ? setAttachment(null) : image.mutate(row.id)}>
                  <Paperclip size={14} />
                  {t(attachment?.id === row.id ? 'ops.hideAttachment' : 'ops.showAttachment')}
                </Button>
              )}
              {attachment?.id === row.id && (
                <img className="max-h-72 max-w-full rounded-xl border border-forest-100 object-contain shadow-sm" src={attachment.image} alt={t('ops.attachment')} />
              )}
              <details className="text-sm text-forest-800">
                <summary className="cursor-pointer font-semibold text-emerald-800 hover:underline">{t('ops.history')}</summary>
                <ol className="mt-2.5 space-y-2.5 border-l-2 border-emerald-200 pl-3.5 text-xs">
                  {row.history.map((entry, index) => (
                    <li key={index}>
                      <strong className="text-forest-900">{t('ops.event_' + entry.action)}</strong> · {entry.actorName} · {new Date(entry.at).toLocaleDateString(i18n.language)}
                      {entry.note && <p className="mt-0.5 whitespace-pre-wrap break-words text-forest-700/85">{entry.note}</p>}
                    </li>
                  ))}
                </ol>
              </details>
              {actions(row, user).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {actions(row, user).map(action => (
                    <Button key={action} variant="outline" size="sm" className="rounded-xl bg-white"
                      onClick={() => setReview({ id: row.id, action })}>{t('ops.action_' + action)}</Button>
                  ))}
                </div>
              )}
              {review?.id === row.id && (
                <form className="space-y-3 rounded-xl border border-forest-100 bg-[#f4f8f1] p-4" onSubmit={event => {
                  event.preventDefault()
                  save.mutate({ id: row.id, body: { action: review.action, note: new FormData(event.currentTarget).get('note') } })
                }}>
                  <Field label={t('ops.note')}><Textarea name="note" required={review.action !== 'forward'} maxLength={4000} /></Field>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={save.isPending}>{t('ops.action_' + review.action)}</Button>
                    <Button type="button" variant="outline" onClick={() => setReview(null)}>{t('common.cancel')}</Button>
                  </div>
                </form>
              )}
            </article>
          )
        })}
      </div>
      <Pagination page={page} total={records.data?.total || 0} setPage={page => setPagination({ branchId, page })} />
    </OperationsPage>
  )
}
