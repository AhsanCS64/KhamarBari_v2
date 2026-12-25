import farmFields from '@/assets/farm-fields-1280.avif'
import { cn } from '@/lib/utils'
import '@/styles/workspace-pages.css'

export const wsTooltipStyle = {
  borderRadius: 12,
  border: '1px solid rgba(220, 240, 210, 0.2)',
  background: 'rgba(14, 48, 37, 0.96)',
  color: '#f8fcf5',
  fontSize: 12,
  padding: '10px 13px',
  boxShadow: '0 14px 32px rgba(8, 28, 20, 0.28)',
}

export const wsTooltipLabelStyle = {
  color: '#d7f0c7',
  fontWeight: 700,
  marginBottom: 4,
  fontSize: 11,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
}

export const wsTooltipItemStyle = {
  color: '#f3f9f0',
  paddingBlock: 2,
}

export function WorkspaceHero({ eyebrow, icon: Icon, title, description, actions, theme, photo = true }) {
  return (
    <header className="ws-hero" data-theme={theme}>
      {photo && <img className={photo === true ? 'ws-hero-bg' : 'ws-hero-bg ws-hero-art'} src={photo === true ? farmFields : photo} alt="" aria-hidden="true" />}
      <div className="ws-hero-copy">
        {eyebrow && (
          <p className="ws-hero-eyebrow">
            {Icon && <Icon size={13} aria-hidden="true" />}
            {eyebrow}
          </p>
        )}
        <h1>{title}</h1>
        {description && <p className="ws-hero-desc">{description}</p>}
      </div>
      {actions && <div className="ws-hero-actions">{actions}</div>}
    </header>
  )
}

export function WorkspaceKpi({ icon: Icon, label, value, sub, tone = 'default', warning = false, footer }) {
  return (
    <div className="ws-kpi" data-tone={warning ? 'danger' : tone} data-warning={warning || undefined}>
      {Icon && (
        <span className="ws-kpi-icon" aria-hidden="true">
          <Icon size={18} strokeWidth={1.85} />
        </span>
      )}
      <p className="ws-kpi-label">{label}</p>
      <p className="ws-kpi-value">{value}</p>
      {sub && <p className="ws-kpi-sub">{sub}</p>}
      {footer}
    </div>
  )
}

export function WorkspaceMiniKpi({ label, value, warning = false, footer }) {
  return (
    <div className="ws-mini-kpi" data-warning={warning || undefined}>
      <p className="ws-mini-kpi-label">{label}</p>
      <p className="ws-mini-kpi-value">{value}</p>
      {footer}
    </div>
  )
}

export function WorkspacePager({ page, totalPages, label, prevLabel, nextLabel, onPrev, onNext, className }) {
  if (totalPages <= 1) return null
  return (
    <div className={cn('ws-pager', className)}>
      <span className="ws-pager-chip">{label}</span>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={onPrev}
          className="inline-flex h-8 items-center rounded-lg border border-forest-200/80 bg-white px-3 text-xs font-semibold text-forest-800 transition hover:bg-sage/60 disabled:opacity-40"
        >
          {prevLabel}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={onNext}
          className="inline-flex h-8 items-center rounded-lg border border-forest-200/80 bg-white px-3 text-xs font-semibold text-forest-800 transition hover:bg-sage/60 disabled:opacity-40"
        >
          {nextLabel}
        </button>
      </div>
    </div>
  )
}
