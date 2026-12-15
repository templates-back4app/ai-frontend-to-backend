/**
 * The app's only door to the backend (a Back4app app, which runs Parse Server).
 *
 * Accounts are real Parse users: sign-up, login and logout go to Parse's own endpoints and
 * passwords are hashed on the server. Bookings live in the database and are only reachable
 * through the Cloud Code functions in cloud/main.js, which decide who may do what. The
 * checks in this file make the forms friendly; the ones on the server are the real protection.
 *
 * The one thing kept in the browser is the session token of the logged-in account, so a
 * visitor stays logged in between visits.
 */
import { PARSE_APP_ID, PARSE_JS_KEY, PARSE_SERVER_URL } from './config'
import type { Booking, NewBookingInput, OwnerBooking, SignUpInput, User } from './types'

export const SESSION_STORAGE_KEY = 'dogwalking.session.v2'

const MIN_PASSWORD_LENGTH = 8
const MAX_NOTES_LENGTH = 500

/** Parse error codes this file cares about. */
const CODE = {
  notFound: 101,
  forbidden: 119,
  invalidEmail: 125,
  validation: 142,
  usernameTaken: 202,
  emailTaken: 203,
  invalidSession: 209,
} as const

export class ApiError extends Error {
  /** Name of the form field the problem belongs to, if any. */
  field?: string
  /** Error code from the server, if the server answered. */
  code?: number

  constructor(message: string, field?: string, code?: number) {
    super(message)
    this.name = 'ApiError'
    this.field = field
    this.code = code
  }
}

/* ---------- session token ---------- */

let memoryToken: string | null = null // used when the browser blocks storage (some private modes)

function readToken(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY) ?? memoryToken
  } catch {
    return memoryToken
  }
}

function writeToken(token: string | null): void {
  memoryToken = token
  try {
    if (token) localStorage.setItem(SESSION_STORAGE_KEY, token)
    else localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage is blocked: the visitor stays logged in until they close or reload the page.
  }
}

/* ---------- talking to the server ---------- */

const NOT_LOGGED_IN = 'Please log in to continue.'
const GENERIC_PROBLEM = 'Something went wrong. Please try again.'
const NOT_CONNECTED = 'Accounts and bookings are not switched on for this site yet. Please try again later.'

async function send<T>(path: string, body: unknown, token?: string | null): Promise<T> {
  if (!PARSE_APP_ID || !PARSE_JS_KEY) throw new ApiError(NOT_CONNECTED) // see config.ts
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Parse-Application-Id': PARSE_APP_ID,
    'X-Parse-JavaScript-Key': PARSE_JS_KEY,
  }
  if (token) headers['X-Parse-Session-Token'] = token

  let response: Response
  try {
    response = await fetch(`${PARSE_SERVER_URL}${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('Could not reach the server. Check your internet connection and try again.')
  }

  const data: unknown = await response.json().catch(() => null)
  if (response.ok) return data as T

  const code = typeof (data as { code?: unknown } | null)?.code === 'number' ? (data as { code: number }).code : undefined
  const message = typeof (data as { error?: unknown } | null)?.error === 'string' ? (data as { error: string }).error : ''
  if (code === CODE.invalidSession) {
    writeToken(null) // the session ended or was revoked
    throw new ApiError(NOT_LOGGED_IN, undefined, code)
  }
  // These are raised on purpose by cloud/main.js with a message written for the visitor.
  const written = code === CODE.notFound || code === CODE.forbidden || code === CODE.validation
  throw new ApiError(written && message ? message : GENERIC_PROBLEM, undefined, code)
}

/** Calls a Cloud Code function as the logged-in account. */
async function call<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const token = readToken()
  if (!token) throw new ApiError(NOT_LOGGED_IN)
  const { result } = await send<{ result: T }>(`/functions/${name}`, params, token)
  return result
}

/* ---------- accounts ---------- */

const normaliseEmail = (email: string) => email.trim().toLowerCase()
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Creates a customer account and logs it in. Sign-up can never create an owner. */
export async function signUp(input: SignUpInput): Promise<User> {
  const name = input.name.trim()
  const email = normaliseEmail(input.email)

  if (!name) throw new ApiError('Please enter your name.', 'name')
  if (name.length > 80) throw new ApiError('That name is too long.', 'name')
  if (!EMAIL_PATTERN.test(email)) throw new ApiError('Please enter a valid email address.', 'email')
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`, 'password')
  }

  let created: { objectId: string; createdAt: string; sessionToken: string }
  try {
    created = await send('/users', { username: email, email, password: input.password, name })
  } catch (problem) {
    const code = problem instanceof ApiError ? problem.code : undefined
    if (code === CODE.usernameTaken || code === CODE.emailTaken) {
      throw new ApiError('There is already an account with that email. Try logging in instead.', 'email', code)
    }
    if (code === CODE.invalidEmail) throw new ApiError('Please enter a valid email address.', 'email', code)
    throw problem
  }

  writeToken(created.sessionToken)
  return { id: created.objectId, name, email, role: 'customer', createdAt: created.createdAt }
}

export async function logIn(emailInput: string, password: string): Promise<User> {
  const email = normaliseEmail(emailInput)
  if (!email || !password) throw new ApiError('Please enter your email and password.')

  let session: { sessionToken: string }
  try {
    session = await send('/login', { username: email, password })
  } catch (problem) {
    // Same message whether the email or the password is wrong, so the form does not reveal who has an account.
    if (problem instanceof ApiError && problem.code === CODE.notFound) {
      throw new ApiError('That email and password do not match. Please try again.', undefined, problem.code)
    }
    throw problem
  }

  writeToken(session.sessionToken)
  try {
    return await call<User>('me')
  } catch (problem) {
    writeToken(null)
    throw problem
  }
}

export async function logOut(): Promise<void> {
  const token = readToken()
  writeToken(null)
  if (!token) return
  try {
    await send('/logout', {}, token) // ends the session on the server too
  } catch {
    // Already logged out on this device; the server session expires on its own.
  }
}

/** The account that is logged in on this device, or null. Asks the server every time. */
export async function getCurrentUser(): Promise<User | null> {
  if (!readToken()) return null
  try {
    return await call<User>('me')
  } catch {
    // Session ended (the token has been cleared) or the server could not be reached (it is kept for next time).
    return null
  }
}

/* ---------- bookings ---------- */

/** Turns a booking's local date and time into a Date. */
export function bookingStart(booking: Pick<Booking, 'date' | 'time'>): Date {
  return new Date(`${booking.date}T${booking.time}:00`)
}

const byStartAscending = (a: Booking, b: Booking) => bookingStart(a).getTime() - bookingStart(b).getTime()

/** Customers only: books a walk for the logged-in customer. */
export async function createBooking(input: NewBookingInput): Promise<Booking> {
  if (!readToken()) throw new ApiError(NOT_LOGGED_IN)
  const dogName = input.dogName.trim()
  const notes = input.notes.trim()

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new ApiError('Please choose a date.', 'date')
  if (!/^\d{2}:\d{2}$/.test(input.time)) throw new ApiError('Please choose a time.', 'time')
  const start = bookingStart(input)
  if (Number.isNaN(start.getTime())) throw new ApiError('That date is not valid.', 'date')
  if (start.getTime() <= Date.now()) throw new ApiError('Please choose a date and time in the future.', 'date')
  if (!dogName) throw new ApiError("Please enter your dog's name.", 'dogName')
  if (dogName.length > 60) throw new ApiError('That name is too long.', 'dogName')
  if (notes.length > MAX_NOTES_LENGTH) {
    throw new ApiError(`Please keep notes under ${MAX_NOTES_LENGTH} characters.`, 'notes')
  }

  return call<Booking>('createBooking', { date: input.date, time: input.time, dogName, notes })
}

/** The logged-in user's own bookings, earliest first. */
export async function listMyBookings(): Promise<Booking[]> {
  return (await call<Booking[]>('listMyBookings')).sort(byStartAscending)
}

/** Owner only: every booking from every customer, earliest first. */
export async function listAllBookings(): Promise<OwnerBooking[]> {
  return (await call<OwnerBooking[]>('listAllBookings')).sort(byStartAscending)
}

/** Owner only: marks a walk as done (or puts it back to booked). */
export async function setBookingDone(bookingId: string, done: boolean): Promise<Booking> {
  return call<Booking>('setBookingDone', { bookingId, done })
}
