import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import OperationsPage, { Field, Notice, panelClass, selectClass } from '@/components/common/OperationsPage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiFetch } from '@/lib/api'
import { staffRoles } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'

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

  return <OperationsPage title={t('sidebar.staff')} description={t('ops.staffIntro')}
    action={<Button onClick={() => setCreating(!creating)} disabled={!branches.data?.branches.length}><Plus size={18} />{t('ops.addAccount')}</Button>}>
    <Notice error={staff.error?.message || branches.error?.message || action.error?.message} />
    {branches.isSuccess && !branches.data.branches.length && <Notice>{t('ops.branchRequired')}</Notice>}
    {link && <section className={panelClass + ' space-y-3'}>
      <h2 className="font-semibold">{t('ops.setupLink')}</h2>
      <p className="text-sm text-forest-700">{t('ops.setupShare')}</p>
      <div className="flex flex-wrap gap-2">
        <Input aria-label={t('ops.setupLink')} value={link} readOnly onFocus={event => event.currentTarget.select()} className="flex-1 min-w-44" />
        <Button onClick={copy}>{t('ops.copy')}</Button>
        <Button variant="outline" onClick={() => { setLink(''); setNotice('') }}>{t('ops.dismiss')}</Button>
      </div>
      <Notice>{notice}</Notice>
    </section>}
    {creating && <form className={panelClass + ' grid gap-4 sm:grid-cols-2'} onSubmit={submit}>
      <Field label={t('ops.name')}><Input name="name" minLength={2} maxLength={100} required /></Field>
      <Field label={t('ops.phone')}><Input name="contact" type="tel" pattern="01[3-9][0-9]{8}" required /></Field>
      <Field label={t('ops.role')}><select name="role" className={selectClass} required>
        {staffRoles.map(role => <option key={role} value={role}>{t('overview.roles.' + role)}</option>)}
      </select></Field>
      <Field label={t('ops.branch')}><select name="branchId" className={selectClass} required>
        <option value="">{t('ops.chooseBranch')}</option>
        {branches.data?.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
      </select></Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" disabled={action.isPending}>{t('ops.createAccount')}</Button>
        <Button type="button" variant="outline" onClick={() => setCreating(false)}>{t('common.cancel')}</Button>
      </div>
    </form>}
    {staff.isPending && <Notice>{t('common.loading')}</Notice>}
    {staff.isSuccess && !staff.data.staff.length && <Notice>{t('ops.noAccounts')}</Notice>}
    <ul className="grid gap-3">
      {staff.data?.staff.map(row => <li key={row.id} className={panelClass + ' flex flex-wrap items-center justify-between gap-4'}>
        <div>
          <strong>{row.name}</strong><span className="ml-2 rounded-full bg-sage px-2 py-1 text-xs">{t('ops.' + row.status)}</span>
          <p className="mt-1 text-sm text-forest-700">
            {t('overview.roles.' + row.role)} · {branches.data?.branches.find(branch => branch.id === row.branchId)?.name || t('ops.inactiveBranch')} · {row.contact}
          </p>
          {row.accessHistory?.length > 0 && <details className="mt-2 text-sm text-forest-700">
            <summary className="cursor-pointer">{t('ops.history')}</summary>
            <ul className="space-y-1 pl-2 pt-1">{row.accessHistory.map((entry, index) => <li key={index}>
              {t('ops.access_' + entry.action)} · {new Date(entry.at).toLocaleDateString()}
            </li>)}</ul>
          </details>}
        </div>
        <div className="flex flex-wrap gap-2">
          {branches.data?.branches.some(branch => branch.id === row.branchId) && <Button variant="outline" disabled={action.isPending}
            onClick={() => {
              if (row.status === 'active' && !window.confirm(t('ops.confirmReset', { name: row.name }))) return
              action.mutate({ id: row.id, body: { action: 'issue_setup' } })
            }}>{t('ops.issueLink')}</Button>}
          {row.status !== 'inactive' && <Button variant="outline" disabled={action.isPending}
            onClick={() => window.confirm(t('ops.confirmSuspend', { name: row.name })) &&
              action.mutate({ id: row.id, body: { action: 'suspend' } })}>{t('ops.suspend')}</Button>}
        </div>
      </li>)}
    </ul>
  </OperationsPage>
}
