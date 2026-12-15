import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Field from '../components/Field'
import { ApiError, createBooking } from '../lib/api'
import { todayLocal } from '../lib/format'

const MAX_NOTES = 500

export default function BookWalk() {
  const navigate = useNavigate()
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [dogName, setDogName] = useState('')
  const [notes, setNotes] = useState('')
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
      const booking = await createBooking({ date, time, dogName, notes })
      navigate('/bookings', { state: { justBooked: booking.dogName } })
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
        <h1>Book a walk</h1>
        <p className="muted">Choose when you'd like the walk and tell us about your dog.</p>

        <form onSubmit={handleSubmit} noValidate>
          {formError && <p className="alert alert--error" role="alert">{formError}</p>}

          <div className="field-row">
            <Field id="book-date" label="Date" error={errorFor('date')}>
              {(aria) => (
                <input
                  {...aria}
                  type="date"
                  required
                  min={todayLocal()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              )}
            </Field>

            <Field id="book-time" label="Time" error={errorFor('time')}>
              {(aria) => (
                <input
                  {...aria}
                  type="time"
                  required
                  step={300}
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
              )}
            </Field>
          </div>

          <Field id="book-dog" label="Dog's name" error={errorFor('dogName')}>
            {(aria) => (
              <input
                {...aria}
                type="text"
                required
                maxLength={60}
                autoComplete="off"
                value={dogName}
                onChange={(event) => setDogName(event.target.value)}
              />
            )}
          </Field>

          <Field
            id="book-notes"
            label="Notes"
            optional
            hint={`Anything the walker should know. ${notes.length}/${MAX_NOTES}`}
            error={errorFor('notes')}
          >
            {(aria) => (
              <textarea
                {...aria}
                rows={4}
                maxLength={MAX_NOTES}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            )}
          </Field>

          <div className="form-actions">
            <Link to="/bookings" className="button button--ghost">Cancel</Link>
            <button type="submit" className="button button--primary" disabled={busy}>
              {busy ? 'Booking…' : 'Book walk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
