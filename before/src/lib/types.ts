export type Role = 'customer' | 'owner'

export interface User {
  id: string
  name: string
  email: string
  role: Role
  createdAt: string
}

export type BookingStatus = 'booked' | 'done'

export interface Booking {
  id: string
  customerId: string
  /** Local calendar date, YYYY-MM-DD */
  date: string
  /** Local 24h time, HH:MM */
  time: string
  dogName: string
  notes: string
  status: BookingStatus
  createdAt: string
  completedAt: string | null
}

/** What the owner sees: the booking plus who made it. */
export interface OwnerBooking extends Booking {
  customerName: string
  customerEmail: string
}

export interface SignUpInput {
  name: string
  email: string
  password: string
}

export interface NewBookingInput {
  date: string
  time: string
  dogName: string
  notes: string
}
