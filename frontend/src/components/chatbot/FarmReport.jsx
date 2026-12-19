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
        {/^[+−]/.test(row.change) && <span className="kb-change">{bn ? 'পার্থক্য ' : 'Change '}{row.change}</span>}
      </dd>
    </div>)}
  </dl>
}

export default function FarmReport({ answer, user, onClose, grouped }) {
  const { t } = useTranslation()
  const { blocks, date, comparison, today, allBranches, rankLabel } = answer.report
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
    {blocks.map(({ section, rows, dated, caption }) => {
      const page = !caption && destination(user, section)
      const title = caption || titles[section] || t('sidebar.' + section, { lng: answer.language })
      const headline = caption ? rows.at(-1) : rows[0]
      const single = blocks.length === 1
      const showDetails = caption || grouped || !single || rows.length > 1 || (comparison && !rankLabel)
      const pageTitle = page && t('sidebar.' + page, { lng: answer.language })
      const link = page && <Link className="kb-open" to={'/dashboard/' + page} onClick={onClose}>
        {bn ? pageTitle + ' খুলুন' : 'Open ' + pageTitle}<ArrowUpRight size={15} aria-hidden="true" />
      </Link>
      if (!showDetails && !link) return null
      return <div className="kb-block" key={section}>
        {showDetails ? <details>
          <summary>
            <span>{caption || rankLabel || (single && !grouped ? (bn ? 'বিস্তারিত হিসাব' : 'View breakdown') : title)}
              {(!single || caption) && <small>{!dated && hasDated && current + ' · '}{headline.label}</small>}
            </span>
            {(!single || caption) && <strong>{headline.value}</strong>}<ChevronDown size={16} aria-hidden="true" />
          </summary>
          {rows.length ? <Figures rows={rows} bn={bn} /> : <small>{bn ? 'মিল পাওয়া যায়নি' : 'No matching rows'}</small>}
          {link}
        </details> : link}
      </div>
    })}
  </div>
}
