import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { Spinner } from './ui/Spinner'
import { ErrorState } from './ui/States'

// <Route element={<ProtectedRoute roles={['guide']} />}> ...child routes... </Route>
// Not logged in -> login page (and back again afterwards). Wrong role -> a clear "not allowed" page.
// This only controls what the UI shows: the server enforces the same rules on every request.
export default function ProtectedRoute({ roles }) {
  const { user, status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Spinner label="Checking your login" className="py-24" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) {
    return (
      <ErrorState
        title="You don't have access to this page"
        message={`This page is only for ${roles.join(' / ')} accounts.`}
        action={{ label: 'Go to the home page', to: '/' }}
      />
    )
  }
  return <Outlet />
}
