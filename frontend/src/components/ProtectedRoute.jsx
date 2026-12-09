import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export default function ProtectedRoute({ children }) {
  const location = useLocation()
  const { isAuthenticated, loading, authError, refreshUser } = useAuth()

  if (loading) {
    return (
      <div className="loading-screen flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="loading-mark h-9 w-9 animate-spin rounded-full border-3" />
          <p className="text-sm font-medium text-slate-500">Loading InvoicePilot...</p>
        </div>
      </div>
    )
  }

  if (authError) {
    return (
      <div className="loading-screen flex min-h-screen items-center justify-center">
        <div className="max-w-md px-6 text-center">
          <p className="text-sm font-medium text-rose-300">{authError}</p>
          <button
            type="button"
            onClick={refreshUser}
            className="mt-4 rounded-xl border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Retry session check
          </button>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return children
}
