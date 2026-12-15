import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PREVIEW_MODE } from '../lib/demo'
import PawIcon from './PawIcon'

export default function Layout() {
  const { user, logOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogOut() {
    await logOut()
    navigate('/')
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>

      {PREVIEW_MODE && (
        <p className="preview-bar" role="note">
          <strong>Preview version.</strong> Accounts and bookings are saved only in this browser on this device.
          Nothing is sent anywhere yet.
        </p>
      )}

      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="brand" aria-label="Example Dog Walking home">
            <span className="brand__mark"><PawIcon /></span>
            <span className="brand__name">Example Dog Walking</span>
          </Link>

          <nav className="site-nav" aria-label="Main">
            {!user && (
              <>
                <NavLink to="/login" className="site-nav__link">Log in</NavLink>
                <Link to="/signup" className="button button--primary button--small">Sign up</Link>
              </>
            )}
            {user?.role === 'customer' && (
              <>
                <NavLink to="/bookings" className="site-nav__link">My bookings</NavLink>
                <NavLink to="/book" className="site-nav__link">Book a walk</NavLink>
              </>
            )}
            {user?.role === 'owner' && (
              <NavLink to="/owner" className="site-nav__link">All bookings</NavLink>
            )}
            {user && (
              <>
                <span className="site-nav__user" title={user.email}>
                  {user.name}
                  {user.role === 'owner' && <span className="tag tag--owner">Owner</span>}
                </span>
                <button type="button" className="button button--ghost button--small" onClick={handleLogOut}>
                  Log out
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main" className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span className="brand brand--footer">
            <span className="brand__mark"><PawIcon /></span>
            <span className="brand__name">Example Dog Walking</span>
          </span>
          <span>© {new Date().getFullYear()} Example Dog Walking</span>
        </div>
      </footer>
    </div>
  )
}
