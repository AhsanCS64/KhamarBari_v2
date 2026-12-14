import { useTranslation } from 'react-i18next'
import { Calendar, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { reportPeriod } from '@/lib/reportFinance'

export default function ReportFilters({ dateFrom, dateTo, onDateFromChange, onDateToChange, onExport, canExport }) {
  const { t } = useTranslation()
  function applyPeriod(preset) {
    const { from, to } = reportPeriod(preset)
    onDateFromChange(from)
    onDateToChange(to)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-forest-50 bg-white p-3 shadow-card">
      <div className="flex items-center gap-2">
        <Calendar className="h-4 w-4 text-forest-700/60" />
        <span className="text-xs font-semibold text-forest-700/70">{t('reports.from')}</span>
        <Input type="date" value={dateFrom} onChange={(e) => onDateFromChange(e.target.value)} className="h-9 w-auto" />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-forest-700/70">{t('reports.to')}</span>
        <Input type="date" value={dateTo} onChange={(e) => onDateToChange(e.target.value)} className="h-9 w-auto" />
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => applyPeriod('thisMonth')}
      >
        {t('reports.thisMonth')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => applyPeriod('last30')}
      >
        {t('reports.last30')}
      </Button>
      <div className="ml-auto">
        <Button variant="outline" size="sm" onClick={onExport} disabled={!canExport}>
          <Download className="h-4 w-4" /> {t('common.export')}
        </Button>
      </div>
    </div>
  )
}
