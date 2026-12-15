import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import StatusBadge from '../components/StatusBadge'
import { bookingStart, listMyBookings } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate, formatTime } from '../lib/format'
import type { Booking } from '../lib/types'

function BookingCard({ booking }: { booking: Booking }) {
  return (
    <li className={`booking-card${booking.status === 'done' ? ' booking-card--done' : ''}`}>
      <div className="booking-card__when">
        <span className="booking-card__date">{formatDate(booking.date)}</span>
        <span className="booking-card__time">{formatTime(booking.time)}</span>
      </div>
      <div className="booking-card__body">
        <p className="booking-card__dog">{booking.dogName}</p>
        {booking.notes ? (
          <p className="booking-card__notes">{booking.notes}</p>
        ) : (
          <p className="booking-card__notes booking-card__notes--empty">No notes</p>
        )}
      </div>
      <StatusBadge status={booking.status} />
    </li>
  )
}

export default function MyBookings() {
  const { user } = useAuth()
  const location = useLocation()
  const justBooked = (location.state as { justBooked?: string } | null)?.justBooked
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    listMyBookings()
      .then((list) => {
        if (!cancelled) setBookings(list)
      })
      .catch((problem: unknown) => {
        if (!cancelled) setError(problem instanceof Error ? problem.message : 'Could not load your bookings.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const now = Date.now()
  const upcoming = bookings?.filter((b) => b.status === 'booked' && bookingStart(b).getTime() >= now) ?? []
  const earlier = (bookings?.filter((b) => !upcoming.includes(b)) ?? []).reverse()

  return (
    <div className="container page">
      <div className="page-header">
        <div>
          <h1>My bookings</h1>
          <p className="muted">Hello {user?.name}. Here are the walks you have booked.</p>
        </div>
        <Link to="/book" className="button button--primary">Book a walk</Link>
      </div>

      {justBooked && (
        <p className="alert alert--success" role="status">Your walk for {justBooked} is booked. See you then!</p>
      )}
      {error && <p className="alert alert--error" role="alert">{error}</p>}

      {bookings === null && !error && <p className="page-loading">Loading your bookings…</p>}

      {bookings?.length === 0 && (
        <div className="empty">
          <h2>No walks booked yet</h2>
          <p>When you book a walk it will show up here.</p>
          <Link to="/book" className="button button--primary">Book your first walk</Link>
        </div>
      )}

      {bookings && bookings.length > 0 && (
        <>
          <section aria-labelledby="upcoming-heading" className="list-section">
            <h2 id="upcoming-heading">Upcoming <span className="count">{upcoming.length}</span></h2>
            {upcoming.length > 0 ? (
              <ul className="booking-list">
                {upcoming.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
              </ul>
            ) : (
              <p className="muted">Nothing coming up. <Link to="/book">Book a walk</Link></p>
            )}
          </section>

          {earlier.length > 0 && (
            <section aria-labelledby="earlier-heading" className="list-section">
              <h2 id="earlier-heading">Earlier walks <span className="count">{earlier.length}</span></h2>
              <ul className="booking-list">
                {earlier.map((booking) => <BookingCard key={booking.id} booking={booking} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
