import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Field from '../components/Field'
import { useAuth } from '../lib/auth'
import { DEMO_OWNER, PREVIEW_MODE } from '../lib/demo'

export default function Login() {
  const { logIn } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await logIn(email, password)
      // Success: the route guard in App.tsx sends the user to their page.
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  function fillOwnerDetails() {
    setEmail(DEMO_OWNER.email)
    setPassword(DEMO_OWNER.password)
    setError('')
  }

  return (
    <div className="container container--narrow page">
      <div className="card card--form">
        <h1>Log in</h1>
        <p className="muted">Welcome back. Log in to book a walk or check your bookings.</p>

        <form onSubmit={handleSubmit} noValidate>
          {error && <p className="alert alert--error" role="alert">{error}</p>}

          <Field id="login-email" label="Email">
            {(aria) => (
              <input
                {...aria}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>

          <Field id="login-password" label="Password">
            {(aria) => (
              <input
                {...aria}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </Field>

          <button type="submit" className="button button--primary button--block" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="form-footer">
          New to Example Dog Walking? <Link to="/signup" state={location.state}>Create an account</Link>
        </p>
      </div>

      {PREVIEW_MODE && (
        <aside className="preview-note">
          <h2>Business owner?</h2>
          <p>
            This preview comes with one owner login so you can see the owner's side. It only works in this preview and
            will be replaced by your real login when the backend is added.
          </p>
          <button type="button" className="button button--secondary button--small" onClick={fillOwnerDetails}>
            Fill in the owner login
          </button>
        </aside>
      )}
    </div>
  )
}
