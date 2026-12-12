import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { canAccess } from '@/lib/access'

export default function ServiceRoute({ service, children }) {
  const user = useAuthStore(state => state.user)
  return canAccess(user, service) ? children : <Navigate to="/dashboard" replace />
}
