// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from './api'
import { PARSE_APP_ID, PARSE_JS_KEY } from './config'
import { createFakeBackend, TEST_OWNER } from '../test/fakeBackend'
import { memoryStorage } from '../test/memoryStorage'

const ana = { name: 'Ana Customer', email: 'ana@example.com', password: 'correct-horse' }
const ben = { name: 'Ben Customer', email: 'ben@example.com', password: 'battery-staple' }
const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: 'Shy with big dogs' }

let backend: ReturnType<typeof createFakeBackend>

beforeEach(() => {
  backend = createFakeBackend()
  vi.stubGlobal('fetch', backend.fetch)
  vi.stubGlobal('localStorage', memoryStorage())
})

describe('accounts', () => {
  it('signs a customer up on the server, logs them in, and keeps only a session token in the browser', async () => {
    const user = await api.signUp({ ...ana, name: '  Ana Customer ', email: ' Ana@Example.com ' })
    expect(user).toMatchObject({ name: 'Ana Customer', email: 'ana@example.com', role: 'customer' })
    expect(await api.getCurrentUser()).toEqual(user)

    const signUpRequest = backend.requests.find((request) => request.path === '/users')!
    expect(signUpRequest.body).toEqual({ username: 'ana@example.com', email: 'ana@example.com', password: ana.password, name: 'Ana Customer' })
    expect(signUpRequest.headers).toMatchObject({ 'X-Parse-Application-Id': PARSE_APP_ID, 'X-Parse-JavaScript-Key': PARSE_JS_KEY })

    expect(localStorage.length).toBe(1)
    const stored = localStorage.getItem(api.SESSION_STORAGE_KEY)!
    expect(stored).toMatch(/^r:/)
    expect(stored).not.toContain(ana.password)
  })

  it('rejects a second account with the same email, whatever the capitals', async () => {
    await api.signUp(ana)
    await expect(api.signUp({ ...ana, email: 'ANA@Example.com' })).rejects.toMatchObject({ field: 'email' })
  })

  it('does not let anyone sign up with the owner email', async () => {
    await expect(api.signUp({ ...ana, email: TEST_OWNER.email })).rejects.toMatchObject({ field: 'email' })
  })

  it('rejects short passwords and bad emails before anything is sent', async () => {
    await expect(api.signUp({ ...ana, password: 'short' })).rejects.toMatchObject({ field: 'password' })
    await expect(api.signUp({ ...ana, email: 'not-an-email' })).rejects.toMatchObject({ field: 'email' })
    expect(backend.requests).toEqual([])
  })

  it('logs in with the right password only', async () => {
    await api.signUp(ana)
    await api.logOut()
    expect(await api.getCurrentUser()).toBeNull()

    await expect(api.logIn(ana.email, 'wrong-password')).rejects.toThrow(/do not match/)
    await expect(api.logIn('nobody@example.com', ana.password)).rejects.toThrow(/do not match/)
    expect(await api.getCurrentUser()).toBeNull()

    expect((await api.logIn(ana.email, ana.password)).role).toBe('customer')
  })

  it('takes the role from the server, so only the real owner account is the owner', async () => {
    const owner = await api.logIn(TEST_OWNER.email, TEST_OWNER.password)
    expect(owner.role).toBe('owner')
  })

  it('says so plainly when the site has no backend configured', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_PARSE_APP_ID', '')
    const unconfigured = await import('./api')
    await expect(unconfigured.logIn(ana.email, ana.password)).rejects.toThrow(/not switched on/)
    expect(backend.requests).toEqual([])
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('ends the session on the server when logging out', async () => {
    await api.signUp(ana)
    const token = localStorage.getItem(api.SESSION_STORAGE_KEY)
    await api.logOut()
    expect(localStorage.getItem(api.SESSION_STORAGE_KEY)).toBeNull()
    const logOutRequest = backend.requests.find((request) => request.path === '/logout')!
    expect(logOutRequest.headers['X-Parse-Session-Token']).toBe(token)
  })

  it('forgets a session the server no longer accepts', async () => {
    await api.signUp(ana)
    backend.revokeSessions()
    await expect(api.listMyBookings()).rejects.toThrow(/log in/)
    expect(localStorage.getItem(api.SESSION_STORAGE_KEY)).toBeNull()
    expect(await api.getCurrentUser()).toBeNull()
  })

  it('stays logged in on this device when the server cannot be reached', async () => {
    await api.signUp(ana)
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    expect(await api.getCurrentUser()).toBeNull()
    await expect(api.listMyBookings()).rejects.toThrow(/Could not reach the server/)
    expect(localStorage.getItem(api.SESSION_STORAGE_KEY)).not.toBeNull()
  })
})

describe('bookings', () => {
  it('needs a logged-in customer', async () => {
    await expect(api.createBooking(walk)).rejects.toThrow(/log in/)
    await api.logIn(TEST_OWNER.email, TEST_OWNER.password)
    await expect(api.createBooking(walk)).rejects.toThrow(/not allowed/)
  })

  it('validates the booking form', async () => {
    await api.signUp(ana)
    await expect(api.createBooking({ ...walk, date: '2001-01-01' })).rejects.toMatchObject({ field: 'date' })
    await expect(api.createBooking({ ...walk, date: '' })).rejects.toMatchObject({ field: 'date' })
    await expect(api.createBooking({ ...walk, time: '' })).rejects.toMatchObject({ field: 'time' })
    await expect(api.createBooking({ ...walk, dogName: '   ' })).rejects.toMatchObject({ field: 'dogName' })
    await expect(api.createBooking({ ...walk, notes: 'x'.repeat(501) })).rejects.toMatchObject({ field: 'notes' })
  })

  it('shows customers only their own bookings and the owner all of them', async () => {
    await api.signUp(ana)
    await api.createBooking(walk)
    await api.logOut()

    await api.signUp(ben)
    await api.createBooking({ ...walk, date: '2099-05-01', dogName: 'Rex', notes: '' })
    expect((await api.listMyBookings()).map((b) => b.dogName)).toEqual(['Rex'])
    await expect(api.listAllBookings()).rejects.toThrow(/not allowed/)
    await api.logOut()

    await api.logIn(TEST_OWNER.email, TEST_OWNER.password)
    const all = await api.listAllBookings()
    expect(all.map((b) => [b.dogName, b.customerName, b.customerEmail])).toEqual([
      ['Rex', 'Ben Customer', 'ben@example.com'],
      ['Biscuit', 'Ana Customer', 'ana@example.com'],
    ])
  })

  it('lets only the owner mark a walk as done, and undo it', async () => {
    await api.signUp(ana)
    const booking = await api.createBooking(walk)
    await expect(api.setBookingDone(booking.id, true)).rejects.toThrow(/not allowed/)
    await api.logOut()

    await api.logIn(TEST_OWNER.email, TEST_OWNER.password)
    const done = await api.setBookingDone(booking.id, true)
    expect(done.status).toBe('done')
    expect(done.completedAt).not.toBeNull()
    await api.logOut()

    await api.logIn(ana.email, ana.password)
    expect((await api.listMyBookings())[0].status).toBe('done')
    await api.logOut()

    await api.logIn(TEST_OWNER.email, TEST_OWNER.password)
    expect(await api.setBookingDone(booking.id, false)).toMatchObject({ status: 'booked', completedAt: null })
    await expect(api.setBookingDone('missing', true)).rejects.toThrow(/could not be found/)
  })
})
