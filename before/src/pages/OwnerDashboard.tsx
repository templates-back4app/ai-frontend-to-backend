import { useCallback, useEffect, useState } from 'react'
import StatusBadge from '../components/StatusBadge'
import { bookingStart, listAllBookings, setBookingDone } from '../lib/api'
import { formatDate, formatTime, todayLocal } from '../lib/format'
import type { OwnerBooking } from '../lib/types'

type Filter = 'todo' | 'done' | 'all'

const filters: { id: Filter; label: string }[] = [
  { id: 'todo', label: 'To do' },
  { id: 'done', label: 'Done' },
  { id: 'all', label: 'All' },
]

export default function OwnerDashboard() {
  const [bookings, setBookings] = useState<OwnerBooking[] | null>(null)
  const [filter, setFilter] = useState<Filter>('todo')
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setBookings(await listAllBookings())
      setError('')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not load the bookings.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function changeStatus(booking: OwnerBooking, done: boolean) {
    setSavingId(booking.id)
    try {
      await setBookingDone(booking.id, done)
      await load()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not update that booking.')
    } finally {
      setSavingId(null)
    }
  }

  const all = bookings ?? []
  const todo = all.filter((booking) => booking.status === 'booked')
  const done = all.filter((booking) => booking.status === 'done').reverse()
  const today = todayLocal()
  const todayCount = todo.filter((booking) => booking.date === today).length
  const visible = filter === 'todo' ? todo : filter === 'done' ? done : all
  const counts: Record<Filter, number> = { todo: todo.length, done: done.length, all: all.length }
  const now = Date.now()

  return (
    <div className="container page">
      <div className="page-header">
        <div>
          <h1>All bookings</h1>
          <p className="muted">Every walk booked by your customers. Mark a walk as done once it has happened.</p>
        </div>
      </div>

      <dl className="stats">
        <div className="stat">
          <dt>Walks to do</dt>
          <dd>{todo.length}</dd>
        </div>
        <div className="stat">
          <dt>Of those, today</dt>
          <dd>{todayCount}</dd>
        </div>
        <div className="stat">
          <dt>Walks done</dt>
          <dd>{done.length}</dd>
        </div>
      </dl>

      {error && <p className="alert alert--error" role="alert">{error}</p>}

      <div className="tabs" role="group" aria-label="Show bookings">
        {filters.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`tab${filter === option.id ? ' tab--active' : ''}`}
            aria-pressed={filter === option.id}
            onClick={() => setFilter(option.id)}
          >
            {option.label} <span className="count">{counts[option.id]}</span>
          </button>
        ))}
      </div>

      {bookings === null && !error && <p className="page-loading">Loading bookings…</p>}

      {bookings !== null && visible.length === 0 && (
        <div className="empty">
          <h2>
            {all.length === 0
              ? 'No bookings yet'
              : filter === 'todo'
                ? 'All caught up'
                : 'No walks marked as done yet'}
          </h2>
          <p>
            {all.length === 0
              ? 'When a customer books a walk it will show up here.'
              : filter === 'todo'
                ? 'Every booked walk has been marked as done.'
                : 'Walks you mark as done will be listed here.'}
          </p>
        </div>
      )}

      {visible.length > 0 && (
        <div className="table-wrap">
          <table className="bookings-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Dog</th>
                <th scope="col">Customer</th>
                <th scope="col">Notes</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="visually-hidden">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((booking) => {
                const overdue = booking.status === 'booked' && bookingStart(booking).getTime() < now
                return (
                  <tr key={booking.id} className={booking.status === 'done' ? 'is-done' : undefined}>
                    <td data-label="When">
                      <span className="cell-strong">{formatDate(booking.date)}</span>
                      <span className="cell-sub">
                        {formatTime(booking.time)}
                        {overdue && <span className="tag tag--overdue">Time has passed</span>}
                      </span>
                    </td>
                    <td data-label="Dog"><span className="cell-strong">{booking.dogName}</span></td>
                    <td data-label="Customer">
                      <span>{booking.customerName}</span>
                      {booking.customerEmail && (
                        <a className="cell-sub" href={`mailto:${booking.customerEmail}`}>{booking.customerEmail}</a>
                      )}
                    </td>
                    <td data-label="Notes" className="cell-notes">
                      {booking.notes || <span className="muted">None</span>}
                    </td>
                    <td data-label="Status"><StatusBadge status={booking.status} /></td>
                    <td className="cell-action">
                      {booking.status === 'booked' ? (
                        <button
                          type="button"
                          className="button button--primary button--small"
                          disabled={savingId === booking.id}
                          onClick={() => changeStatus(booking, true)}
                          aria-label={`Mark the walk for ${booking.dogName} on ${formatDate(booking.date)} as done`}
                        >
                          Mark as done
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="button button--ghost button--small"
                          disabled={savingId === booking.id}
                          onClick={() => changeStatus(booking, false)}
                          aria-label={`Undo: put the walk for ${booking.dogName} on ${formatDate(booking.date)} back to booked`}
                        >
                          Undo
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
