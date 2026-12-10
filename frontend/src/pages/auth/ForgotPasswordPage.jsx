import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import AuthLayout from '@/components/layout/AuthLayout'

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  return (
    <AuthLayout title={t('authExtra.forgot.title')} subtitle={t('publicSite.recovery')}>
      <Link className="account-submit" to="/login"><ArrowLeft size={16} />{t('authExtra.forgot.back')}</Link>
    </AuthLayout>
  )
}
