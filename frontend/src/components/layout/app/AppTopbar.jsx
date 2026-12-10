import { lazy, Suspense, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, KeyRound, LogOut, Menu, PanelLeft, Settings as Cog, User } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import LanguageToggle from '@/components/common/LanguageToggle'
import BranchSelector from './BranchSelector'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'

const CreateBranchDialog = lazy(() => import('@/components/branch/CreateBranchDialog'))

export default function AppTopbar() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const setBranch = useAppStore((s) => s.setBranch)
  const refreshBranches = useAppStore((s) => s.refreshBranches)
  const sidebarOpen = useAppStore((s) => s.sidebarOpen)
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const toggleCollapsed = useAppStore((s) => s.toggleSidebarCollapsed)
  const [branchOpen, setBranchOpen] = useState(false)
  const page = pathname.split('/').filter(Boolean).at(-1)
  const pageName = page === 'profile' ? t('profile.title') : t('sidebar.' + page)
  const initials = (user?.name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
  async function onLogout() {
    await logout()
    navigate('/login', { replace: true })
  }
  return (
    <header className="farm-topbar">
      <div className="farm-crumbs">
        <button className="farm-menu-mobile" type="button" onClick={toggleSidebar} aria-controls="farm-drawer" aria-expanded={sidebarOpen} aria-label={t('sidebar.toggle')}><Menu size={20} /></button>
        <button className="farm-menu-desktop" type="button" onClick={toggleCollapsed} aria-controls="farm-navigation" aria-expanded={!collapsed} aria-label={t(collapsed ? 'sidebar.expand' : 'sidebar.collapse')} title={t('sidebar.toggle') + ' (Ctrl+B)'}><PanelLeft size={18} /></button>
        <span className="farm-crumb-parent">{t('overview.workspace')}</span><ChevronRight size={13} className="farm-crumb-parent" />
        <strong>{pageName}</strong>
      </div>
      <div className="farm-toolbar">
        <BranchSelector onCreate={['owner', 'admin'].includes(user?.role) ? () => setBranchOpen(true) : undefined} />
        <LanguageToggle className="farm-language" />
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label={t('profile.title')} className="farm-user">
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name || 'User'} className="h-full w-full object-cover" />
                ) : (
                  <span>{initials}</span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm text-forest-900 font-semibold normal-case">{user?.name}</span>
                  <span className="text-[11px] text-forest-700/60 normal-case">{user?.contact}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/dashboard/profile" className="flex items-center gap-2 cursor-pointer">
                  <User className="h-4 w-4" /> {t('profile.title')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/dashboard/profile#password" className="flex items-center gap-2 cursor-pointer">
                  <KeyRound className="h-4 w-4" /> {t('profile.changePassword')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/dashboard/settings" className="flex items-center gap-2 cursor-pointer">
                  <Cog className="h-4 w-4" /> {t('sidebar.settings')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onLogout} className="text-red-600 focus:bg-red-50">
                <LogOut className="h-4 w-4" /> {t('dashboard.logout')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
      </div>
      {branchOpen && <Suspense fallback={<span role="status" className="sr-only">{t('overview.loading')}</span>}>
        <CreateBranchDialog open onOpenChange={setBranchOpen} onCreated={(branch) => {
          refreshBranches()
          if (branch?.id) setBranch(branch.id)
        }} />
      </Suspense>}
    </header>
  )
}
