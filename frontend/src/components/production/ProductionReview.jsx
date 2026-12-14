import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Field, Notice, panelClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { apiFetch, queryString } from '@/lib/api'
import { PRODUCTION_TYPES } from '@/lib/productionTypes'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

export default function ProductionReview({ submissionId }) {
  const { t, i18n } = useTranslation()
  const user = useAuthStore(state => state.user)
  const branchId = useAppStore(state => state.selectedBranchId)
  const [returning, setReturning] = useState(null)
  const client = useQueryClient()
  const prefix = ['production-submissions', user.id]
  const source = useQuery({
    queryKey: [...prefix, branchId, submissionId],
    queryFn: () => apiFetch('/production/submissions' + queryString({ branchId, submissionId })),
  })
  const review = useMutation({
    mutationFn: ({ id, action, note }) => apiFetch('/production/submissions/' + id, {
      method: 'PATCH', body: JSON.stringify({ action, note }),
    }),
    onSuccess() {
      setReturning(null)
      for (const key of [prefix, ['production-records'], ['order-tracker'], ['dashboard'], ['sale-stock'], ['livestock-habitats']]) {
        client.invalidateQueries({ queryKey: key })
      }
    },
  })
  const supervisor = user.role === 'supervisor'
  function productionLabel(type) {
    const entry = PRODUCTION_TYPES.find(item => item.id === type)
    return (i18n.language === 'bn' ? entry?.labelBn : entry?.label) || type
  }
  if (!submissionId && !source.data?.submissions.length && !source.error) return null

  return <section className={panelClass + ' my-5 space-y-3'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{t(supervisor ? 'ops.mySubmissions' : 'ops.productionReview')}</h2>
      {submissionId && <Button size="sm" variant="outline" asChild>
        <Link to="/dashboard/production">{t('dailyBrief.allReviews')}</Link>
      </Button>}
    </div>
    <Notice error={source.error?.message || review.error?.message} />
    {submissionId && source.isPending && <Notice>{t('common.loading')}</Notice>}
    {submissionId && source.isSuccess && !source.data.submissions.length && <Notice>{t('dailyBrief.submissionUnavailable')}</Notice>}
    <div className="divide-y divide-forest-100">
      {source.data?.submissions.map(item => <article key={item.id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><strong>{productionLabel(item.payload.type)} · {item.payload.quantity} {item.payload.unit}</strong>
            <p className="text-sm text-forest-700">{item.payload.date} · {item.submitterName}</p></div>
          <div className="flex gap-2">
            {supervisor ? <span className="rounded-full bg-sage px-3 py-1 text-sm">{t('ops.production_' + item.status)}</span> : <>
              <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: item.id, action: 'approve' })}>{t('ops.approveProduction')}</Button>
              <Button size="sm" variant="outline" onClick={() => setReturning(item.id)}>{t('ops.returnProduction')}</Button>
            </>}
          </div>
        </div>
        {item.payload.notes && <p className="text-sm">{item.payload.notes}</p>}
        {item.reviewNote && <p className="rounded-lg bg-cream p-2 text-sm">{item.reviewNote}</p>}
        {returning === item.id && <form className="space-y-2" onSubmit={event => {
          event.preventDefault()
          review.mutate({ id: item.id, action: 'return', note: new FormData(event.currentTarget).get('note') })
        }}>
          <Field label={t('ops.note')}><Textarea name="note" required maxLength={1500} /></Field>
          <div className="flex gap-2"><Button disabled={review.isPending}>{t('ops.returnProduction')}</Button>
            <Button variant="outline" type="button" onClick={() => setReturning(null)}>{t('common.cancel')}</Button></div>
        </form>}
      </article>)}
    </div>
  </section>
}
