import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import OperationsPage, { panelClass } from '@/components/common/OperationsPage'
import { useAuthStore } from '@/store/authStore'
import { canAccess } from '@/lib/access'
import { AskChashi } from '@/components/chatbot/ChatLauncher'
import DailyBrief from '@/components/dashboard/DailyBrief'

const services = ['production', 'crops', 'orders', 'tracker', 'complaints']

export default function StaffHomePage() {
  const { t } = useTranslation()
  const user = useAuthStore(state => state.user)
  return <OperationsPage title={t('ops.welcome', { name: user.name })} description={t('overview.roles.' + user.role)} action={<AskChashi />}>
    <DailyBrief />
    <div className="grid gap-4 md:grid-cols-2">
      {services.filter(service => canAccess(user, service)).map(service => (
        <Link key={service} className={panelClass + ' flex items-center justify-between gap-3 hover:border-forest-400'} to={'/dashboard/' + service}>
          <strong>{t('sidebar.' + service)}</strong><ArrowRight size={18} aria-hidden="true" />
        </Link>
      ))}
    </div>
  </OperationsPage>
}
