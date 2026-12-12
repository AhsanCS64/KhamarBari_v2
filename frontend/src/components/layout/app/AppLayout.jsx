import { Suspense, useCallback, useEffect, useSyncExternalStore } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import SproutLoader from '@/components/common/SproutLoader'
import AppSidebar from './AppSidebar'
import AppTopbar from './AppTopbar'
import { companyWide } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import './AppLayout.css'

const drawerSize = '(max-width: 767px), (max-width: 960px) and (max-height: 500px)'
const tabletSize = '(max-width: 1151px)'
function watchViewport(update) {
  const queries = [drawerSize, tabletSize].map((query) => window.matchMedia(query))
  queries.forEach((query) => query.addEventListener('change', update))
  return () => queries.forEach((query) => query.removeEventListener('change', update))
}
function viewportMode() {
  if (window.matchMedia(drawerSize).matches) return 'drawer'
  return window.matchMedia(tabletSize).matches ? 'tablet' : 'desktop'
}

export default function AppLayout() {
  const location = useLocation()
  const { t } = useTranslation()
  const user = useAuthStore((state) => state.user)
  const selectedBranchId = useAppStore((state) => state.selectedBranchId)
  const setBranch = useAppStore((state) => state.setBranch)
  const assignedBranchId = companyWide(user) ? null : user?.branchId
  const mode = useSyncExternalStore(watchViewport, viewportMode, () => 'desktop')
  const collapsed = useAppStore((s) => mode === 'tablet' ? s.tabletSidebarCollapsed : s.sidebarCollapsed)
  const toggle = useAppStore((s) => s.toggleSidebarCollapsed)
  const toggleRail = useCallback(() => toggle(mode === 'tablet'), [toggle, mode])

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
    <div className="farm-workspace" data-nav-mode={mode}>
      <a className="skip-link" href="#main-content">{t('overview.skip')}</a>
      <AppSidebar mode={mode} collapsed={collapsed} toggleRail={toggleRail} />
      <div className="farm-workspace-body">
        <AppTopbar collapsed={collapsed} toggleRail={toggleRail} />
        <main id="main-content" tabIndex={-1} className="workspace-main">
          <Suspense fallback={loading}>
            {!assignedBranchId || selectedBranchId === assignedBranchId ? <Outlet /> : loading}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
