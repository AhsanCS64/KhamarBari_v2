import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { apiFetch } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, Notice } from '@/components/common/OperationsPage'

export default function StaffSetupPage() {
  const { t } = useTranslation()
  const [token] = useState(() => window.location.hash.slice(1))
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token)

  async function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (data.get('password') !== data.get('confirmation')) {
      setError(t('ops.passwordMismatch'))
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiFetch('/auth/staff-setup', { method: 'POST', body: JSON.stringify({ token, password: data.get('password') }) })
      window.history.replaceState(null, '', window.location.pathname)
      setDone(true)
    } catch (problem) { setError(problem.message) }
    finally { setSaving(false) }
  }

  return <main className="grid min-h-dvh place-items-center bg-cream p-4">
    <section className="grid w-full max-w-md gap-5 rounded-3xl border border-forest-100 bg-white p-7 shadow-soft">
      <h1 className="text-2xl font-bold text-forest-900">{t('ops.setPassword')}</h1>
      <Notice error={error || (!valid ? t('ops.invalidSetup') : '')}>{done && t('ops.setupDone')}</Notice>
      {valid && !done && <form className="grid gap-4" onSubmit={submit}>
        <Field label={t('ops.newPassword')}><Input type="password" name="password" autoComplete="new-password" minLength={10} maxLength={72} required /></Field>
        <Field label={t('ops.confirmPassword')}><Input type="password" name="confirmation" autoComplete="new-password" minLength={10} maxLength={72} required /></Field>
        <Button disabled={saving}>{t('ops.setPassword')}</Button>
      </form>}
      <Link to="/login" className="text-sm font-semibold text-forest-800 underline">{t('ops.signIn')}</Link>
    </section>
  </main>
}
