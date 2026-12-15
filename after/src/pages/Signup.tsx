import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Field from '../components/Field'
import { ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'

export default function Signup() {
  const { signUp } = useAuth()
  const location = useLocation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const errorFor = (field: string) => (fieldError?.field === field ? fieldError.message : undefined)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFieldError(null)
    setFormError('')
    setBusy(true)
    try {
      await signUp({ name, email, password })
      // Success: the route guard in App.tsx sends the new customer to their page.
    } catch (problem) {
      if (problem instanceof ApiError && problem.field) {
        setFieldError({ field: problem.field, message: problem.message })
      } else {
        setFormError(problem instanceof Error ? problem.message : 'Something went wrong. Please try again.')
      }
      setBusy(false)
    }
  }

  return (
    <div className="container container--narrow page">
      <div className="card card--form">
        <h1>Create your account</h1>
        <p className="muted">Sign up to book walks and keep track of them.</p>

        <form onSubmit={handleSubmit} noValidate>
          {formError && <p className="alert alert--error" role="alert">{formError}</p>}

          <Field id="signup-name" label="Your name" error={errorFor('name')}>
            {(aria) => (
              <input
                {...aria}
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>

          <Field id="signup-email" label="Email" error={errorFor('email')}>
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

          <Field id="signup-password" label="Password" hint="At least 8 characters." error={errorFor('password')}>
            {(aria) => (
              <input
                {...aria}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </Field>

          <button type="submit" className="button button--primary button--block" disabled={busy}>
            {busy ? 'Creating your account…' : 'Sign up'}
          </button>
        </form>

        <p className="form-footer">
          Already have an account? <Link to="/login" state={location.state}>Log in</Link>
        </p>
      </div>
    </div>
  )
}
