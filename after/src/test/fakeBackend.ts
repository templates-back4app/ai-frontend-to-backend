/**
 * A tiny in-memory stand-in for the Back4app backend, for tests only.
 *
 * It answers the same requests the app sends (sign-up, login, logout and the Cloud Code
 * functions in cloud/main.js) with the same shapes and error codes, so the tests can
 * exercise the real src/lib/api.ts without a network. It does not prove the server's own
 * rules: `npm run check:backend` does that against the real backend.
 */
import { PARSE_SERVER_URL } from '../lib/config'

interface FakeUser {
  id: string
  name: string
  email: string
  password: string
  role: 'customer' | 'owner'
  createdAt: string
}

interface FakeBooking {
  id: string
  customerId: string
  date: string
  time: string
  dogName: string
  notes: string
  status: 'booked' | 'done'
  createdAt: string
  completedAt: string | null
}

export const TEST_OWNER = { name: 'Example Dog Walking Owner', email: 'owner@dogwalking.example', password: 'owner-test-password' }

class Refusal extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

export function createFakeBackend() {
  let nextId = 1
  const newId = (prefix: string) => `${prefix}${nextId++}`
  const users: FakeUser[] = [{ id: newId('u'), ...TEST_OWNER, role: 'owner', createdAt: new Date().toISOString() }]
  const bookings: FakeBooking[] = []
  const sessions = new Map<string, string>()
  /** Every request the app made, for tests that care about what was sent. */
  const requests: { path: string; body: Record<string, unknown>; headers: Record<string, string> }[] = []

  const publicUser = ({ password: _password, ...rest }: FakeUser) => rest

  function startSession(user: FakeUser): string {
    const token = `r:${newId('s')}`
    sessions.set(token, user.id)
    return token
  }

  function userFor(token: string | undefined): FakeUser {
    const user = users.find((candidate) => candidate.id === sessions.get(token ?? ''))
    if (!user) throw new Refusal(209, token ? 'Invalid session token' : 'Please log in to continue.')
    return user
  }

  function ownerFor(token: string | undefined): FakeUser {
    const user = userFor(token)
    if (user.role !== 'owner') throw new Refusal(119, 'Your account is not allowed to do that.')
    return user
  }

  function handle(path: string, body: Record<string, unknown>, token: string | undefined): unknown {
    switch (path) {
      case '/users': {
        const email = String(body.email)
        if (users.some((user) => user.email === email)) throw new Refusal(202, 'Account already exists for this username.')
        const user: FakeUser = {
          id: newId('u'),
          name: String(body.name),
          email,
          password: String(body.password),
          role: 'customer',
          createdAt: new Date().toISOString(),
        }
        users.push(user)
        return { objectId: user.id, createdAt: user.createdAt, sessionToken: startSession(user) }
      }
      case '/login': {
        const user = users.find((candidate) => candidate.email === body.username && candidate.password === body.password)
        if (!user) throw new Refusal(101, 'Invalid username/password.')
        return { objectId: user.id, username: user.email, sessionToken: startSession(user) }
      }
      case '/logout':
        sessions.delete(token ?? '')
        return {}
      case '/functions/me':
        return { result: publicUser(userFor(token)) }
      case '/functions/createBooking': {
        const user = userFor(token)
        if (user.role === 'owner') throw new Refusal(119, 'Your account is not allowed to do that.')
        const booking: FakeBooking = {
          id: newId('b'),
          customerId: user.id,
          date: String(body.date),
          time: String(body.time),
          dogName: String(body.dogName),
          notes: String(body.notes),
          status: 'booked',
          createdAt: new Date().toISOString(),
          completedAt: null,
        }
        bookings.push(booking)
        return { result: { ...booking } }
      }
      case '/functions/listMyBookings': {
        const user = userFor(token)
        return { result: bookings.filter((booking) => booking.customerId === user.id).map((booking) => ({ ...booking })) }
      }
      case '/functions/listAllBookings': {
        ownerFor(token)
        return {
          result: bookings.map((booking) => {
            const customer = users.find((user) => user.id === booking.customerId)
            return { ...booking, customerName: customer?.name ?? 'Unknown customer', customerEmail: customer?.email ?? '' }
          }),
        }
      }
      case '/functions/setBookingDone': {
        ownerFor(token)
        const booking = bookings.find((candidate) => candidate.id === body.bookingId)
        if (!booking) throw new Refusal(101, 'That booking could not be found.')
        booking.status = body.done ? 'done' : 'booked'
        booking.completedAt = body.done ? new Date().toISOString() : null
        return { result: { ...booking } }
      }
      default:
        throw new Refusal(1, `The fake backend has no ${path}`)
    }
  }

  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

  async function fetchFake(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = String(input)
    if (!url.startsWith(PARSE_SERVER_URL)) throw new TypeError(`Unexpected request to ${url}`)
    const path = url.slice(PARSE_SERVER_URL.length)
    const headers = { ...(init?.headers as Record<string, string>) }
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    requests.push({ path, body, headers })
    try {
      return json(200, handle(path, body, headers['X-Parse-Session-Token']))
    } catch (problem) {
      if (problem instanceof Refusal) return json(problem.code === 101 ? 404 : 400, { code: problem.code, error: problem.message })
      throw problem
    }
  }

  return {
    fetch: fetchFake,
    requests,
    /** Ends every session, as if the server had revoked them. */
    revokeSessions: () => sessions.clear(),
  }
}
