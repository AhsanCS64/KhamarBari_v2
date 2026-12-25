import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { WorkspaceHero } from '@/components/common/WorkspaceUI'

export default function OperationsPage({ title, description, action, eyebrow, icon, theme, photo, children }) {
  return (
    <div className="ops-page ws-page max-w-[1360px]">
      <WorkspaceHero
        photo={photo}
        eyebrow={eyebrow}
        icon={icon}
        title={title}
        description={description}
        actions={action}
        theme={theme}
      />
      {children}
    </div>
  )
}

export function Field({ label, children }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-semibold uppercase tracking-wide text-forest-800/80">{label}{children}</label>
}

export function Notice({ error, children }) {
  if (!error && !children) return null
  return (
    <p role={error ? 'alert' : 'status'} className={error ? 'ws-notice error' : 'ws-notice info'}>
      {error || children}
    </p>
  )
}

export function Pagination({ page, total, setPage }) {
  const { t } = useTranslation()
  const pages = Math.ceil(total / 20)
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-end gap-3 pt-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-xl bg-white">
        {t('ops.previous')}
      </Button>
      <span className="ws-pager-chip">{t('ops.page', { page, pages })}</span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-xl bg-white">
        {t('ops.next')}
      </Button>
    </div>
  )
}

export const panelClass = 'ws-item-card'
export const selectClass = 'min-h-10 h-10 w-full min-w-0 rounded-[10px] border border-forest-200/80 bg-[#fbfcfa] px-3 py-2 text-sm font-medium text-forest-900 transition focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/15'
