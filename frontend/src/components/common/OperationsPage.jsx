import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export default function OperationsPage({ title, description, action, children }) {
  return (
    <div className="ops-page mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-forest-100 bg-white px-5 py-6 shadow-sm sm:px-8 sm:py-8">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-forest-900 sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-forest-700">{description}</p>
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}

export function Field({ label, children }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium text-forest-800">{label}{children}</label>
}

export function Notice({ error, children }) {
  if (!error && !children) return null
  return <p role={error ? 'alert' : 'status'} className={error ? 'rounded-xl bg-red-50 p-3 text-sm text-red-800' : 'rounded-xl bg-sage p-3 text-sm text-forest-800'}>
    {error || children}
  </p>
}

export function Pagination({ page, total, setPage }) {
  const { t } = useTranslation()
  const pages = Math.ceil(total / 20)
  if (pages <= 1) return null
  return <div className="flex items-center justify-end gap-3">
    <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('ops.previous')}</Button>
    <span className="text-sm text-forest-700">{t('ops.page', { page, pages })}</span>
    <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('ops.next')}</Button>
  </div>
}

export const panelClass = 'rounded-2xl border border-forest-100 bg-white p-5 shadow-sm'
export const selectClass = 'min-h-10 w-full min-w-0 rounded-lg border border-forest-200 bg-white px-3 py-2 text-sm text-forest-900'
