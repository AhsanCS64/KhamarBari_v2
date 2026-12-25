import banner from '@/assets/banner-staffaccounts.webp'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Copy, KeyRound, Plus, ShieldCheck } from 'lucide-react'
import OperationsPage, { Field, Notice, panelClass, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiFetch } from '@/lib/api'
import { staffRoles } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'

const statusAccent = { active: 'emerald', pending: 'amber', inactive: 'slate' }
const statusBadge = { active: 'emerald', pending: 'amber', inactive: 'neutral' }

export default function StaffAccountsPage() {
  const { t } = useTranslation()
  const userId = useAuthStore(state => state.user.id)
  const client = useQueryClient()
  const key = ['staff-accounts', userId]
  const staff = useQuery({ queryKey: key, queryFn: () => apiFetch('/staff') })
  const branches = useQuery({ queryKey: ['staff-branches', userId], queryFn: () => apiFetch('/branches?status=active') })
  const [creating, setCreating] = useState(false)
  const [link, setLink] = useState('')
  const [notice, setNotice] = useState('')
  const action = useMutation({
    mutationFn: ({ id, body }) => apiFetch('/staff' + (id ? '/' + id : ''), {
      method: id ? 'PATCH' : 'POST', body: JSON.stringify(body),
    }),
    onSuccess(data) {
      setNotice('')
      const url = new URL('/staff-setup', window.location.origin)
      if (data.setupToken) url.hash = data.setupToken
      setLink(data.setupToken ? url.href : '')
      setCreating(false)
      client.invalidateQueries({ queryKey: key })
    },
  })
  function submit(event) {
    event.preventDefault()
    action.mutate({ body: Object.fromEntries(new FormData(event.currentTarget)) })
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setNotice(t('ops.copied'))
    } catch { setNotice(t('ops.copyManually')) }
  }

  return (
    <OperationsPage
      photo={banner}
      eyebrow={t('overview.operations')}
      icon={ShieldCheck}
      title={t('sidebar.staff')}
      description={t('ops.staffIntro')}
      theme="teal"
      action={
        <Button className="ws-btn-primary" onClick={() => setCreating(!creating)} disabled={!branches.data?.branches.length}>
          <Plus size={17} />{t('ops.addAccount')}
        </Button>
      }
    >
      <Notice error={staff.error?.message || branches.error?.message || action.error?.message} />
      {branches.isSuccess && !branches.data.branches.length && <Notice>{t('ops.branchRequired')}</Notice>}
      {link && (
        <section className={panelClass + ' space-y-3'} data-accent="emerald">
          <div className="flex items-center gap-2 text-emerald-800">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e6f6ef]"><KeyRound size={16} /></span>
            <h2 className="font-bold text-forest-900">{t('ops.setupLink')}</h2>
          </div>
          <p className="text-sm text-forest-700">{t('ops.setupShare')}</p>
          <div className="flex flex-wrap gap-2">
            <Input aria-label={t('ops.setupLink')} value={link} readOnly onFocus={event => event.currentTarget.select()} className="flex-1 min-w-44 font-mono text-xs" />
            <Button onClick={copy}><Copy size={15} />{t('ops.copy')}</Button>
            <Button variant="outline" onClick={() => { setLink(''); setNotice('') }}>{t('ops.dismiss')}</Button>
          </div>
          <Notice>{notice}</Notice>
        </section>
      )}
      {creating && (
        <form className={panelClass + ' grid gap-4 sm:grid-cols-2'} data-accent="teal" onSubmit={submit}>
          <Field label={t('ops.name')}><Input name="name" minLength={2} maxLength={100} required /></Field>
          <Field label={t('ops.phone')}><Input name="contact" type="tel" pattern="01[3-9][0-9]{8}" required /></Field>
          <Field label={t('ops.role')}><select name="role" className={selectClass} required>
            {staffRoles.map(role => <option key={role} value={role}>{t('overview.roles.' + role)}</option>)}
          </select></Field>
          <Field label={t('ops.branch')}><select name="branchId" className={selectClass} required>
            <option value="">{t('ops.chooseBranch')}</option>
            {branches.data?.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select></Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2 pt-1">
            <Button type="submit" disabled={action.isPending}>{t('ops.createAccount')}</Button>
            <Button type="button" variant="outline" onClick={() => setCreating(false)}>{t('common.cancel')}</Button>
          </div>
        </form>
      )}
      {staff.isPending && <Notice>{t('common.loading')}</Notice>}
      {staff.isSuccess && !staff.data.staff.length && <Notice>{t('ops.noAccounts')}</Notice>}
      <ul className="grid gap-3.5">
        {staff.data?.staff.map(row => (
          <li key={row.id} className={panelClass + ' flex flex-wrap items-center justify-between gap-4'} data-accent={statusAccent[row.status] || 'slate'}>
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="ws-avatar mt-0.5">{row.name?.trim().charAt(0).toUpperCase() || '?'}</span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-base text-forest-900">{row.name}</strong>
                  <span className={`ws-badge ${statusBadge[row.status] || 'neutral'}`}>{t('ops.' + row.status)}</span>
                </div>
                <p className="mt-1 text-sm text-forest-700/80">
                  {t('overview.roles.' + row.role)} · {branches.data?.branches.find(branch => branch.id === row.branchId)?.name || t('ops.inactiveBranch')} · <span className="font-mono text-xs">{row.contact}</span>
                </p>
                {row.accessHistory?.length > 0 && (
                  <details className="mt-2.5 text-sm text-forest-700">
                    <summary className="cursor-pointer font-semibold text-emerald-800 hover:underline">{t('ops.history')}</summary>
                    <ul className="mt-2 space-y-1.5 border-l-2 border-emerald-200 pl-3 text-xs">
                      {row.accessHistory.map((entry, index) => (
                        <li key={index} className="text-forest-700/85">
                          <strong className="text-forest-900">{t('ops.access_' + entry.action)}</strong> · {new Date(entry.at).toLocaleDateString()}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {branches.data?.branches.some(branch => branch.id === row.branchId) && (
                <Button variant="outline" size="sm" className="rounded-xl bg-white" disabled={action.isPending}
                  onClick={() => {
                    if (row.status === 'active' && !window.confirm(t('ops.confirmReset', { name: row.name }))) return
                    action.mutate({ id: row.id, body: { action: 'issue_setup' } })
                  }}>
                  <KeyRound size={14} />{t('ops.issueLink')}
                </Button>
              )}
              {row.status !== 'inactive' && (
                <Button variant="outline" size="sm" className="rounded-xl border-rose-200 bg-white text-rose-700 hover:bg-rose-50" disabled={action.isPending}
                  onClick={() => window.confirm(t('ops.confirmSuspend', { name: row.name })) &&
                    action.mutate({ id: row.id, body: { action: 'suspend' } })}>
                  {t('ops.suspend')}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </OperationsPage>
  )
}
