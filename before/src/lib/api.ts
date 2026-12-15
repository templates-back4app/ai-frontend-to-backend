/**
 * Stand-in backend. Everything here runs in the visitor's browser and keeps its
 * data in localStorage, so the screens can be used before a real backend exists.
 *
 * The rest of the app only talks to the functions exported from this file, and
 * all of them are async. To connect a real backend, keep the same function
 * names and return shapes and replace the bodies with network calls.
 *
 * What this is NOT: it is not security. Anyone using the browser can open the
 * developer tools and read or edit the stored data, including the "who is
 * logged in" record. The role checks below keep the screens honest for a demo;
 * real protection has to be enforced by the backend.
 */
import { DEMO_OWNER } from './demo'
import type { Booking, NewBookingInput, OwnerBooking, Role, SignUpInput, User } from './types'

export const STORAGE_KEYS = {
  users: 'happytails.users.v1',
  bookings: 'happytails.bookings.v1',
  session: 'happytails.session.v1',
} as const

const PBKDF2_ITERATIONS = 150_000
const MIN_PASSWORD_LENGTH = 8
const MAX_NOTES_LENGTH = 500

export class ApiError extends Error {
  /** Name of the form field the problem belongs to, if any. */
  field?: string

  constructor(message: string, field?: string) {
    super(message)
    this.name = 'ApiError'
    this.field = field
  }
}

interface StoredUser extends User {
  salt: string
  passwordHash: string
}

interface StoredSession {
  userId: string
  startedAt: string
}

/* ---------- storage helpers ---------- */

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    throw new ApiError('Could not save. Your browser storage may be full or blocked (for example in private browsing).')
  }
}

const readUsers = () => read<StoredUser[]>(STORAGE_KEYS.users, [])
const readBookings = () => read<Booking[]>(STORAGE_KEYS.bookings, [])

function toPublicUser(user: StoredUser): User {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt }
}

/* ---------- password hashing ---------- */

function toBase64(bytes: Uint8Array): string {
  let text = ''
  bytes.forEach((byte) => {
    text += String.fromCharCode(byte)
  })
  return btoa(text)
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function requireCrypto(): Crypto {
  const webCrypto = globalThis.crypto
  if (!webCrypto?.subtle) {
    throw new ApiError('Accounts need a secure page to work. Open the site on https:// or on localhost.')
  }
  return webCrypto
}

function newSalt(): string {
  return toBase64(requireCrypto().getRandomValues(new Uint8Array(16)))
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const { subtle } = requireCrypto()
  const key = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  )
  return toBase64(new Uint8Array(bits))
}

/* ---------- accounts ---------- */

/** Creates the preview owner account the first time it is needed. See demo.ts. */
async function ensureOwnerExists(): Promise<void> {
  if (readUsers().some((user) => user.role === 'owner')) return
  const salt = newSalt()
  const passwordHash = await hashPassword(DEMO_OWNER.password, salt)
  const users = readUsers() // read again: another call may have finished while we were hashing
  if (users.some((user) => user.role === 'owner')) return
  users.push({
    id: requireCrypto().randomUUID(),
    name: DEMO_OWNER.name,
    email: DEMO_OWNER.email,
    role: 'owner',
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  })
  write(STORAGE_KEYS.users, users)
}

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

  await ensureOwnerExists()
  const taken = () => readUsers().some((user) => user.email === email)
  if (taken()) throw new ApiError('There is already an account with that email. Try logging in instead.', 'email')

  const salt = newSalt()
  const passwordHash = await hashPassword(input.password, salt)
  if (taken()) throw new ApiError('There is already an account with that email. Try logging in instead.', 'email')

  const user: StoredUser = {
    id: requireCrypto().randomUUID(),
    name,
    email,
    role: 'customer',
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  }
  write(STORAGE_KEYS.users, [...readUsers(), user])
  startSession(user.id)
  return toPublicUser(user)
}

export async function logIn(emailInput: string, password: string): Promise<User> {
  const email = normaliseEmail(emailInput)
  if (!email || !password) throw new ApiError('Please enter your email and password.')

  await ensureOwnerExists()
  const user = readUsers().find((candidate) => candidate.email === email)
  // Same message whether the email or the password is wrong, so the form does not reveal who has an account.
  const wrong = new ApiError('That email and password do not match. Please try again.')
  if (!user) throw wrong
  if ((await hashPassword(password, user.salt)) !== user.passwordHash) throw wrong

  startSession(user.id)
  return toPublicUser(user)
}

export async function logOut(): Promise<void> {
  localStorage.removeItem(STORAGE_KEYS.session)
}

export async function getCurrentUser(): Promise<User | null> {
  const session = read<StoredSession | null>(STORAGE_KEYS.session, null)
  if (!session?.userId) return null
  const user = readUsers().find((candidate) => candidate.id === session.userId)
  return user ? toPublicUser(user) : null
}

function startSession(userId: string): void {
  const session: StoredSession = { userId, startedAt: new Date().toISOString() }
  write(STORAGE_KEYS.session, session)
}

async function requireUser(role?: Role): Promise<User> {
  const user = await getCurrentUser()
  if (!user) throw new ApiError('Please log in to continue.')
  if (role && user.role !== role) throw new ApiError('Your account is not allowed to do that.')
  return user
}

/* ---------- bookings ---------- */

/** Turns a booking's local date and time into a Date. */
export function bookingStart(booking: Pick<Booking, 'date' | 'time'>): Date {
  return new Date(`${booking.date}T${booking.time}:00`)
}

const byStartAscending = (a: Booking, b: Booking) => bookingStart(a).getTime() - bookingStart(b).getTime()

/** Customers only: books a walk for the logged-in customer. */
export async function createBooking(input: NewBookingInput): Promise<Booking> {
  const customer = await requireUser('customer')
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

  const booking: Booking = {
    id: requireCrypto().randomUUID(),
    customerId: customer.id,
    date: input.date,
    time: input.time,
    dogName,
    notes,
    status: 'booked',
    createdAt: new Date().toISOString(),
    completedAt: null,
  }
  write(STORAGE_KEYS.bookings, [...readBookings(), booking])
  return booking
}

/** The logged-in user's own bookings, earliest first. */
export async function listMyBookings(): Promise<Booking[]> {
  const user = await requireUser()
  return readBookings()
    .filter((booking) => booking.customerId === user.id)
    .sort(byStartAscending)
}

/** Owner only: every booking from every customer, earliest first. */
export async function listAllBookings(): Promise<OwnerBooking[]> {
  await requireUser('owner')
  const users = new Map(readUsers().map((user) => [user.id, user]))
  return readBookings()
    .sort(byStartAscending)
    .map((booking) => {
      const customer = users.get(booking.customerId)
      return {
        ...booking,
        customerName: customer?.name ?? 'Unknown customer',
        customerEmail: customer?.email ?? '',
      }
    })
}

/** Owner only: marks a walk as done (or puts it back to booked). */
export async function setBookingDone(bookingId: string, done: boolean): Promise<Booking> {
  await requireUser('owner')
  const bookings = readBookings()
  const booking = bookings.find((candidate) => candidate.id === bookingId)
  if (!booking) throw new ApiError('That booking could not be found.')
  booking.status = done ? 'done' : 'booked'
  booking.completedAt = done ? new Date().toISOString() : null
  write(STORAGE_KEYS.bookings, bookings)
  return booking
}
