import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { ArrowRight, CircleAlert, CircleCheck, LockKeyhole, Smartphone } from 'lucide-react'
import AuthLayout from '@/components/layout/AuthLayout'
import AccountField from '@/components/layout/AccountField'
import { buildLoginSchema } from '@/lib/validators/authSchemas'
import { useAuthStore } from '@/store/authStore'

export default function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const login = useAuthStore((s) => s.login)
  const schema = useMemo(() => buildLoginSchema(t), [t])
  const [serverError, setServerError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), defaultValues: { contact: '', password: '' },
  })

  async function onSubmit(values) {
    setServerError('')
    const { error } = await login(values)
    if (error) return setServerError(error)
    navigate(params.get('next') || '/dashboard', { replace: true })
  }

  const localizedError = {
    'Invalid contact or password': t('errors.invalidCredentials'),
    'Account is inactive': t('authExtra.accountInactive'),
  }[serverError] || serverError

  return (
    <AuthLayout photo="login" title={t('auth.login.title')} subtitle={t('publicSite.loginIntro')}>
      <form className="account-fields" onSubmit={handleSubmit(onSubmit)} noValidate>
        {params.has('registered') && <p className="account-notice" role="status">
          <CircleCheck size={19} aria-hidden="true" />{t('authExtra.signupSuccess')}
        </p>}
        {serverError && <p className="account-notice" role="alert">
          <CircleAlert size={19} aria-hidden="true" />{localizedError}
        </p>}
        <AccountField name="contact" registration={register('contact')} label={t('auth.login.contact')} error={errors.contact?.message}
          icon={Smartphone} type="tel" autoComplete="username" placeholder="01XXXXXXXXX" />
        <AccountField name="password" registration={register('password')} label={t('auth.login.password')} error={errors.password?.message}
          icon={LockKeyhole} type="password" autoComplete="current-password" action={<Link to="/forgot-password">{t('auth.login.forgot')}</Link>} />
        <button type="submit" className="account-submit" disabled={isSubmitting}>
          {t(isSubmitting ? 'auth.login.submitting' : 'publicSite.signIn')}
          <span className="account-submit-icon"><ArrowRight size={18} aria-hidden="true" /></span>
        </button>
      </form>
      <div className="account-switch"><p>{t('auth.login.noAccount')}</p><Link to="/signup">{t('auth.login.signupLink')}<ArrowRight size={15} aria-hidden="true" /></Link></div>
    </AuthLayout>
  )
}
