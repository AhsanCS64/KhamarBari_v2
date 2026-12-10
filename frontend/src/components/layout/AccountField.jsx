import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Eye, EyeOff } from 'lucide-react'

export default function AccountField({ name, label, error, action, full, mobileFull, type = 'text', registration, options, multiline, icon: Icon, ...props }) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const attributes = {
    ...registration, ...props, id: name, className: 'account-control',
    'aria-invalid': Boolean(error), 'aria-describedby': error ? name + '-error' : undefined,
  }
  let control
  if (options) {
    control = <>
      <select {...attributes}><option value="">{t('publicSite.choose')}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <ChevronDown className="account-select-icon" size={17} aria-hidden="true" />
    </>
  } else if (multiline) {
    control = <textarea rows={2} {...attributes} />
  } else if (type === 'password') {
    control = <>
      <input type={visible ? 'text' : 'password'} {...attributes} />
      <button className="account-password-toggle" type="button"
        aria-label={t(visible ? 'authExtra.hidePassword' : 'authExtra.showPassword')}
        aria-controls={name} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </>
  } else {
    control = <input type={type} {...attributes} />
  }
  return (
    <div className={`account-field${full ? ' full-row' : ''}${mobileFull ? ' mobile-full-row' : ''}`}>
      <div className="field-label-row"><label htmlFor={name}>{label}</label>{action}</div>
      <div className={`account-input-wrap${Icon ? ' with-icon' : ''}${type === 'password' ? ' with-toggle' : ''}`}>
        {Icon && <Icon className="account-input-icon" size={19} aria-hidden="true" />}
        {control}
      </div>
      {error && <p className="field-error" id={name + '-error'}>{error}</p>}
    </div>
  )
}
