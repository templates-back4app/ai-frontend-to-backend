import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { AuthProvider, homePathFor, useAuth } from './lib/auth'
import type { Role } from './lib/types'
import BookWalk from './pages/BookWalk'
import Home from './pages/Home'
import Login from './pages/Login'
import MyBookings from './pages/MyBookings'
import NotFound from './pages/NotFound'
import OwnerDashboard from './pages/OwnerDashboard'
import Signup from './pages/Signup'

/** Only lets the given kind of account through; everyone else is sent somewhere sensible. */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="page-loading">Loading…</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user.role !== role) return <Navigate to={homePathFor(user)} replace />
  return <>{children}</>
}

/** Login and sign-up pages are pointless once you are logged in. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="page-loading">Loading…</p>
  if (user) {
    // A customer who was sent here from a customer page goes back to that page.
    const from = (location.state as { from?: string } | null)?.from
    const backTo = user.role === 'customer' && (from === '/book' || from === '/bookings') ? from : homePathFor(user)
    return <Navigate to={backTo} replace />
  }
  return <>{children}</>
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="signup" element={<GuestOnly><Signup /></GuestOnly>} />
        <Route path="bookings" element={<RequireRole role="customer"><MyBookings /></RequireRole>} />
        <Route path="book" element={<RequireRole role="customer"><BookWalk /></RequireRole>} />
        <Route path="owner" element={<RequireRole role="owner"><OwnerDashboard /></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  )
}
