import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import SproutLoader from '@/components/common/SproutLoader'
import AppSidebar from './AppSidebar'
import AppTopbar from './AppTopbar'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import './AppLayout.css'

export default function AppLayout() {
  const location = useLocation()
  const { t } = useTranslation()
  const user = useAuthStore((state) => state.user)
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const setBranch = useAppStore((state) => state.setBranch)
  const assignedBranchId = user?.role === 'manager' ? user.branchId : null

  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
    else {
      const frame = requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView())
      return () => cancelAnimationFrame(frame)
    }
  }, [location.pathname, location.hash])
  useEffect(() => {
    if (assignedBranchId && selectedBranchId !== assignedBranchId) setBranch(assignedBranchId)
  }, [assignedBranchId, selectedBranchId, setBranch])

  const loading = <SproutLoader label={t('overview.loading')} />
  return (
    <div className="farm-workspace">
      <a className="skip-link" href="#main-content">{t('overview.skip')}</a>
      <AppSidebar />
      <div className="farm-workspace-body">
        <AppTopbar />
        <main id="main-content" tabIndex={-1} className="workspace-main">
          <Suspense fallback={loading}>
            {!assignedBranchId || selectedBranchId === assignedBranchId ? <Outlet /> : loading}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
