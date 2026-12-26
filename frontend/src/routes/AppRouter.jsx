import { lazy, Suspense, useEffect } from 'react'
import { createBrowserRouter, RouterProvider, Navigate, Outlet, useRouteError } from 'react-router-dom'
import ChatLauncher from '@/components/chatbot/ChatLauncher'
import ServiceRoute from '@/routes/ServiceRoute'
import { canAccess } from '@/lib/access'
import ProtectedRoute from '@/routes/ProtectedRoute'
import PublicOnlyRoute from '@/routes/PublicOnlyRoute'
import SproutLoader from '@/components/common/SproutLoader'
import { useAuthStore } from '@/store/authStore'

const PublicLayout = lazy(() => import('@/components/layout/PublicLayout'))
const AppLayout = lazy(() => import('@/components/layout/app/AppLayout'))
const HomePage = lazy(() => import('@/pages/public/HomePage'))
const FarmScenePage = lazy(() => import('@/pages/public/FarmScenePage'))
const AboutPage = lazy(() => import('@/pages/public/AboutPage'))
const ContactPage = lazy(() => import('@/pages/public/ContactPage'))
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const SignupPage = lazy(() => import('@/pages/auth/SignupPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'))
const StaffHomePage = lazy(() => import('@/pages/app/StaffHomePage'))
const StaffAccountsPage = lazy(() => import('@/pages/app/StaffAccountsPage'))
const StaffSetupPage = lazy(() => import('@/pages/auth/StaffSetupPage'))
const ComplaintsPage = lazy(() => import('@/pages/app/ComplaintsPage'))
const BuyerOrdersPage = lazy(() => import('@/pages/app/BuyerOrdersPage'))
const DeliveriesPage = lazy(() => import('@/pages/app/DeliveriesPage'))
const OrderTrackerPage = lazy(() => import('@/pages/app/OrderTrackerPage'))
const DashboardPage = lazy(() => import('@/pages/app/DashboardPage'))
const AnimalsPage = lazy(() => import('@/pages/app/AnimalsPage'))
const CropsPage = lazy(() => import('@/pages/app/CropsPage'))
const ExpensesPage = lazy(() => import('@/pages/app/ExpensesPage'))
const SalesPage = lazy(() => import('@/pages/app/SalesPage'))
const ProductionPage = lazy(() => import('@/pages/app/ProductionPage'))
const InventoryPage = lazy(() => import('@/pages/app/InventoryPage'))
const UtilitiesPage = lazy(() => import('@/pages/app/UtilitiesPage'))
const WorkersPage = lazy(() => import('@/pages/app/WorkersPage'))
const ReportsPage = lazy(() => import('@/pages/app/ReportsPage'))
const BranchesPage = lazy(() => import('@/pages/app/BranchesPage'))
const SettingsPage = lazy(() => import('@/pages/app/SettingsPage'))
const ProfilePage = lazy(() => import('@/pages/app/ProfilePage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

function RouteError() {
  const error = useRouteError()
  return (
    <div className="flex min-h-[65vh] items-center justify-center p-4">
      <div className="max-w-md rounded-2xl border border-forest-100 bg-white p-8 text-center shadow-soft">
        <h1 className="text-xl font-bold text-forest-900">This page could not load</h1>
        <p className="mt-3 text-sm text-forest-700">Please reload to try again. Your saved farm records are unaffected.</p>
        <button className="mt-5 rounded-xl bg-forest px-5 py-3 font-semibold text-white transition-opacity hover:opacity-90" onClick={() => window.location.reload()}>
          Reload page
        </button>
        <a className="ml-4 text-sm font-medium text-forest-700 underline" href="/">Go home</a>
        {import.meta.env.DEV && <p className="mt-4 break-words text-xs text-red-600">{error?.message}</p>}
      </div>
    </div>
  )
}

function WorkspaceHome() {
  const user = useAuthStore(state => state.user)
  return canAccess(user, 'overview') ? <DashboardPage /> : <StaffHomePage />
}

const routes = [
  {
    path: '/',
    errorElement: <RouteError />,
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'farm-scene', element: <FarmScenePage /> },
      { path: 'about', element: <AboutPage /> },
      { path: 'contact', element: <ContactPage /> },
    ],
  },
  { path: '/login', errorElement: <RouteError />, element: <PublicOnlyRoute><LoginPage /></PublicOnlyRoute> },
  { path: '/signup', errorElement: <RouteError />, element: <PublicOnlyRoute><SignupPage /></PublicOnlyRoute> },
  { path: '/staff-setup', errorElement: <RouteError />, element: <StaffSetupPage /> },
  { path: '/forgot-password', errorElement: <RouteError />, element: <PublicOnlyRoute><ForgotPasswordPage /></PublicOnlyRoute> },
  {
    path: '/dashboard',
    errorElement: <RouteError />,
    element: <ProtectedRoute><AppLayout /></ProtectedRoute>,
    children: [
      { index: true, element: <WorkspaceHome /> },
      { path: 'staff', element: <ServiceRoute service="staff"><StaffAccountsPage /></ServiceRoute> },
      { path: 'complaints', element: <ServiceRoute service="complaints"><ComplaintsPage /></ServiceRoute> },
      { path: 'deliveries', element: <ServiceRoute service="orders"><DeliveriesPage /></ServiceRoute> },
      { path: 'orders', element: <ServiceRoute service="orders"><BuyerOrdersPage /></ServiceRoute> },
      { path: 'tracker', element: <ServiceRoute service="tracker"><OrderTrackerPage /></ServiceRoute> },
      { path: 'animals', element: <ServiceRoute service="animals"><AnimalsPage /></ServiceRoute> },
      { path: 'crops', element: <ServiceRoute service="crops"><CropsPage /></ServiceRoute> },
      { path: 'crops/:cycleId', element: <ServiceRoute service="crops"><CropsPage /></ServiceRoute> },
      { path: 'branches', element: <ServiceRoute service="branches"><BranchesPage /></ServiceRoute> },
      { path: 'expenses', element: <ServiceRoute service="expenses"><ExpensesPage /></ServiceRoute> },
      { path: 'sales', element: <ServiceRoute service="sales"><SalesPage /></ServiceRoute> },
      { path: 'production', element: <ServiceRoute service="production"><ProductionPage /></ServiceRoute> },
      { path: 'inventory', element: <ServiceRoute service="inventory"><InventoryPage /></ServiceRoute> },
      { path: 'utilities', element: <ServiceRoute service="utilities"><UtilitiesPage /></ServiceRoute> },
      { path: 'workers', element: <ServiceRoute service="workers"><WorkersPage /></ServiceRoute> },
      { path: 'reports', element: <ServiceRoute service="reports"><ReportsPage /></ServiceRoute> },
      { path: 'settings', element: <ServiceRoute service="settings"><SettingsPage /></ServiceRoute> },
      { path: 'profile', element: <ProfilePage /> },
    ],
  },
  { path: '/404', element: <NotFoundPage /> },
  { path: '*', element: <Navigate to="/404" replace /> },
]

function SiteLayout() {
  return (
    <ChatLauncher>
      <Suspense fallback={
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#fbfdfa]" role="status">
          <SproutLoader label="Loading KhamarBari…" size="xl" />
        </div>
      }>
        <Outlet />
      </Suspense>
    </ChatLauncher>
  )
}

const router = createBrowserRouter([{ element: <SiteLayout />, children: routes }])

export default function AppRouter() {
  const hydrate = useAuthStore((s) => s.hydrate)
  useEffect(() => { hydrate() }, [hydrate])

  return <RouterProvider router={router} />
}
