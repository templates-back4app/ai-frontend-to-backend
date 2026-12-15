import type { BookingStatus } from '../lib/types'

export default function StatusBadge({ status }: { status: BookingStatus }) {
  return status === 'done' ? (
    <span className="badge badge--done">Done</span>
  ) : (
    <span className="badge badge--booked">Booked</span>
  )
}
