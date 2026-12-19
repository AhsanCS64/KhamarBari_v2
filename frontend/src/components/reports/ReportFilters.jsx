import { useTranslation } from 'react-i18next'
import { Calendar, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { reportPeriod } from '@/lib/reportFinance'

export default function ReportFilters({ dateFrom, dateTo, onDateFromChange, onDateToChange, onExport, canExport }) {
  const { t } = useTranslation()
  const thisMonth = reportPeriod('thisMonth')
  const last30 = reportPeriod('last30')
  const isThisMonth = dateFrom === thisMonth.from && dateTo === thisMonth.to
  const isLast30 = dateFrom === last30.from && dateTo === last30.to

  function applyPeriod(preset) {
    const { from, to } = reportPeriod(preset)
    onDateFromChange(from)
    onDateToChange(to)
  }

  return (
    <div className="ws-toolbar print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sage/70 text-forest-700" aria-hidden="true">
          <Calendar className="h-4 w-4" />
        </span>
        <span className="text-[11px] font-bold uppercase tracking-wider text-forest-700/70">{t('reports.from')}</span>
        <Input type="date" value={dateFrom} onChange={(e) => onDateFromChange(e.target.value)} className="h-10 w-auto" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-forest-700/70">{t('reports.to')}</span>
        <Input type="date" value={dateTo} onChange={(e) => onDateToChange(e.target.value)} className="h-10 w-auto" />
      </div>
      <div className="flex items-center gap-1 rounded-xl border border-forest-100/80 bg-[#f1f5ee] p-1">
        <button
          type="button"
          onClick={() => applyPeriod('thisMonth')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            isThisMonth ? 'bg-forest-800 text-white shadow-sm' : 'text-forest-700 hover:bg-white/70'
          }`}
        >
          {t('reports.thisMonth')}
        </button>
        <button
          type="button"
          onClick={() => applyPeriod('last30')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            isLast30 ? 'bg-forest-800 text-white shadow-sm' : 'text-forest-700 hover:bg-white/70'
          }`}
        >
          {t('reports.last30')}
        </button>
      </div>
      <div className="ml-auto">
        <Button variant="outline" size="sm" onClick={onExport} disabled={!canExport} className="h-9 rounded-xl border-forest-200/80 bg-white font-semibold">
          <Download className="h-4 w-4" /> {t('common.export')}
        </Button>
      </div>
    </div>
  )
}
