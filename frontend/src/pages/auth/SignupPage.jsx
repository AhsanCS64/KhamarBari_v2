import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, Check, CircleAlert, ImagePlus, Upload, X } from 'lucide-react'
import AuthLayout from '@/components/layout/AuthLayout'
import AccountField from '@/components/layout/AccountField'
import { buildSignupSchema } from '@/lib/validators/authSchemas'
import { DIVISIONS, getDistricts, getUpazilas } from '@/lib/bd-geo'
import { useAuthStore } from '@/store/authStore'

const farmFields = ['farmName', 'license', 'division', 'district', 'zilla', 'upazila', 'address']
const defaults = {
  farmName: '', license: '', division: '', district: '', zilla: '', upazila: '', address: '',
  ownerName: '', nid: '', email: '', contact: '', password: '', confirm: '', terms: false,
}

export default function SignupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const registerFarm = useAuthStore((s) => s.register)
  const schema = useMemo(() => buildSignupSchema(t), [t])
  const {
    register, handleSubmit, trigger, setValue, watch, setFocus, formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: defaults, mode: 'onBlur' })

  const [step, setStep] = useState(1)
  const [logo, setLogo] = useState(null)
  const [logoError, setLogoError] = useState('')
  const [serverError, setServerError] = useState('')
  const fileRef = useRef(null)
  const readerRef = useRef(null)
  const lastStep = useRef(step)
  const division = watch('division')
  const district = watch('district')

  useEffect(() => {
    if (step !== lastStep.current) {
      setFocus(step === 1 ? 'farmName' : 'ownerName')
      lastStep.current = step
    }
  }, [step, setFocus])
  useEffect(() => () => readerRef.current?.abort(), [])

  function selectLogo(event) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    readerRef.current?.abort()
    setLogoError('')
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setLogoError(t('publicSite.logoFormat'))
    if (file.size > 1024 * 1024) return setLogoError(t('authExtra.logoTooLarge'))
    const reader = new FileReader()
    readerRef.current = reader
    reader.onload = () => setLogo({ src: reader.result, name: file.name })
    reader.onerror = () => setLogoError(t('publicSite.logoRead'))
    reader.readAsDataURL(file)
  }

  async function nextStep(event) {
    event.preventDefault()
    if (await trigger(farmFields, { shouldFocus: true })) setStep(2)
  }

  async function onSubmit(values) {
    setServerError('')
    const { error } = await registerFarm({ ...values, logo: logo?.src ?? null })
    if (error) return setServerError(error)
    navigate('/login?registered=1')
  }

  function field(name, props = {}, registerOptions) {
    return <AccountField name={name} label={t('auth.signup.' + name)} error={errors[name]?.message}
      registration={register(name, registerOptions)} {...props} />
  }

  return (
    <AuthLayout wide photo="signup" title={t('auth.signup.title')} subtitle={t('publicSite.signupIntro')}>
      <ol className="signup-steps" aria-label={t('authExtra.registrationProgress')}>
        <li aria-current={step === 1 ? 'step' : undefined} className={step === 2 ? 'done' : undefined}>
          <span className="signup-step-number">
            {step === 2 ? <Check size={17} aria-label={t('authExtra.stepComplete')} /> : t('publicSite.one')}
          </span>
          <span>{t('publicSite.farmDetails')}</span>
        </li>
        <li aria-current={step === 2 ? 'step' : undefined}>
          <span className="signup-step-number">{t('publicSite.two')}</span><span>{t('publicSite.ownerDetails')}</span>
        </li>
      </ol>
      <form className="account-fields" onSubmit={step === 1 ? nextStep : handleSubmit(onSubmit)} noValidate>
        {serverError && <p role="alert" className="account-notice">
          <CircleAlert size={19} aria-hidden="true" />
          {serverError === 'This contact number is already registered' ? t('authExtra.alreadyRegistered') : serverError}
        </p>}
        {step === 1 ? <>
          <div className="account-grid account-farm-fields" key="farm">
            {field('farmName', { autoComplete: 'organization', mobileFull: true })}
            {field('license', { mobileFull: true })}
            {field('division', { options: DIVISIONS }, { onChange: () => {
              setValue('district', ''); setValue('zilla', ''); setValue('upazila', '')
            } })}
            {field('district', { options: getDistricts(division), disabled: !division }, { onChange: (event) => {
              setValue('zilla', event.target.value); setValue('upazila', '')
            } })}
            {field('zilla')}
            {field('upazila', { options: getUpazilas(division, district), disabled: !district })}
            {field('address', { full: true, multiline: true, autoComplete: 'street-address' })}
          </div>
          <div>
            <div className="upload-row">
              <div className="upload-preview">{logo ? <img src={logo.src} alt="" /> : <ImagePlus size={22} aria-hidden="true" />}</div>
              <div className="upload-copy"><span className="account-label">{t('authExtra.logoUpload')}</span>
                <small title={logo?.name}>{logo?.name || t('authExtra.logoHint')}</small>
              </div>
              <div className="upload-actions">
                <button type="button" className="upload-button" onClick={() => fileRef.current?.click()}><Upload size={15} aria-hidden="true" />{t('authExtra.chooseFile')}</button>
                {logo && <button type="button" className="upload-remove" onClick={() => { setLogo(null); setLogoError('') }} aria-label={t('authExtra.removeLogo')}><X size={18} /></button>}
              </div>
              <input hidden type="file" accept="image/png,image/jpeg" ref={fileRef} onChange={selectLogo} />
            </div>
            {logoError && <p className="field-error" role="alert">{logoError}</p>}
          </div>
        </> : <>
          <div className="account-grid" key="owner">
            {field('ownerName', { autoComplete: 'name' })}
            {field('nid', { inputMode: 'numeric' })}
            {field('contact', { type: 'tel', autoComplete: 'tel', placeholder: '01XXXXXXXXX' })}
            {field('email', { type: 'email', autoComplete: 'email' })}
            {field('password', { type: 'password', autoComplete: 'new-password' })}
            {field('confirm', { type: 'password', autoComplete: 'new-password' })}
          </div>
          <div>
            <label className="account-terms"><input type="checkbox" {...register('terms')} aria-invalid={!!errors.terms} aria-describedby={errors.terms ? 'terms-error' : undefined} />
              {t('auth.signup.terms')}
            </label>
            {errors.terms && <p className="field-error" id="terms-error">{errors.terms.message}</p>}
          </div>
        </>}
        <div className="signup-actions">
          {step === 2 && <button type="button" className="back-step" disabled={isSubmitting} onClick={() => setStep(1)}><ArrowLeft size={16} aria-hidden="true" />{t('publicSite.back')}</button>}
          <button className="account-submit" type="submit" disabled={isSubmitting}>
            {t(step === 1 ? 'publicSite.continue' : isSubmitting ? 'auth.signup.submitting' : 'publicSite.create')}
            <span className="account-submit-icon"><ArrowRight size={18} aria-hidden="true" /></span>
          </button>
        </div>
      </form>
      <div className="account-switch"><p>{t('auth.signup.haveAccount')}</p><Link to="/login">{t('publicSite.signIn')}<ArrowRight size={15} aria-hidden="true" /></Link></div>
    </AuthLayout>
  )
}
