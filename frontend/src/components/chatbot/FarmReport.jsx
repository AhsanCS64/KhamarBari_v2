import { ArrowUpRight, CalendarDays, ChevronDown, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { destination } from './farmQuestions'

function Figures({ rows, bn }) {
  return <dl className="kb-figures">
    {rows.map(row => <div key={row.key}>
      <dt>{row.label}</dt>
      <dd>
        {row.before && <span>{row.before} → </span>}
        <strong>{row.value}</strong>
        {row.change && <span className="kb-change">{bn ? 'পার্থক্য ' : 'Change '}{row.change}</span>}
      </dd>
    </div>)}
  </dl>
}

export default function FarmReport({ answer, user, onClose }) {
  const { t } = useTranslation()
  const { blocks, date, comparison, today, allBranches } = answer.report
  const { summary, alerts } = answer.question
  const bn = answer.language === 'bn'
  const current = bn ? 'বর্তমান' : 'Current'
  const hasDated = blocks.some(block => block.dated)
  const scope = allBranches ? (bn ? 'সব শাখা' : 'All branches') : (bn ? 'নির্বাচিত শাখা' : 'Selected branch')
  const titles = {
    reviews: bn ? 'উৎপাদন যাচাই' : 'Production reviews',
    enclosures: bn ? 'এনক্লোজার' : 'Enclosures',
    sales: bn ? 'বিক্রি' : 'Sales',
  }
  return <div className="kb-report">
    <div className="kb-report-meta">
      <span><MapPin size={14} aria-hidden="true" />{scope}</span>
      <span><CalendarDays size={14} aria-hidden="true" />
        {comparison && <>{comparison} → </>}
        {hasDated ? date : current + ' · ' + today}
      </span>
    </div>
    {alerts && !blocks.length && <p>{bn ? 'আপনার দেখা তথ্যের মধ্যে কোনো সতর্কতা নেই।' : 'No alerts in the records you can access.'}</p>}
    {blocks.map(({ section, rows, dated }) => {
      const page = destination(user, section)
      const title = titles[section] || t('sidebar.' + section, { lng: answer.language })
      const body = <>
        <Figures rows={rows} bn={bn} />
        {page && <Link className="kb-open" to={'/dashboard/' + page} onClick={onClose}>
          {t('sidebar.' + page, { lng: answer.language })}<ArrowUpRight size={15} aria-hidden="true" />
        </Link>}
      </>
      if (summary) return <details key={section}>
        <summary>
          <span>{title}<small>{!dated && hasDated && current + ' · '}{rows[0].label}</small></span>
          <strong>{rows[0].value}</strong><ChevronDown size={16} aria-hidden="true" />
        </summary>
        {body}
      </details>
      return <div className="kb-block" key={section}>
        <h3>{title}{!dated && hasDated && ' · ' + current}</h3>
        {body}
      </div>
    })}
  </div>
}
