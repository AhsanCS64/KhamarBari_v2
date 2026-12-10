import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff } from 'lucide-react'

export default function AccountField({ name, label, error, action, full, type = 'text', registration, options, multiline, ...props }) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const attributes = {
    ...registration, ...props, id: name, className: 'account-control',
    'aria-invalid': Boolean(error), 'aria-describedby': error ? name + '-error' : undefined,
  }
  let control
  if (options) {
    control = <select {...attributes}><option value="">{t('publicSite.choose')}</option>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  } else if (multiline) {
    control = <textarea rows={2} {...attributes} />
  } else if (type === 'password') {
    control = <div className="password-wrap"><input type={visible ? 'text' : 'password'} {...attributes} />
      <button type="button" aria-label={t(visible ? 'authExtra.hidePassword' : 'authExtra.showPassword')} aria-controls={name} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button></div>
  } else {
    control = <input type={type} {...attributes} />
  }
  return (
    <div className={full ? 'full-row' : undefined}>
      <div className="field-label-row"><label htmlFor={name}>{label}</label>{action}</div>
      {control}
      {error && <p className="field-error" id={name + '-error'}>{error}</p>}
    </div>
  )
}
