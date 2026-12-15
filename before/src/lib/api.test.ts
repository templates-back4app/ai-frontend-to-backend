// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from './api'
import { DEMO_OWNER } from './demo'
import { memoryStorage } from '../test/memoryStorage'

const ana = { name: 'Ana Customer', email: 'ana@example.com', password: 'correct-horse' }
const ben = { name: 'Ben Customer', email: 'ben@example.com', password: 'battery-staple' }
const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: 'Shy with big dogs' }

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
})

describe('accounts', () => {
  it('signs a customer up, logs them in, and never stores the password itself', async () => {
    const user = await api.signUp(ana)
    expect(user).toMatchObject({ name: 'Ana Customer', email: 'ana@example.com', role: 'customer' })
    expect(await api.getCurrentUser()).toEqual(user)

    const stored = localStorage.getItem(api.STORAGE_KEYS.users)!
    expect(stored).not.toContain(ana.password)
    expect(stored).not.toContain(DEMO_OWNER.password)
  })

  it('rejects a second account with the same email, whatever the capitals', async () => {
    await api.signUp(ana)
    await expect(api.signUp({ ...ana, email: 'ANA@Example.com' })).rejects.toMatchObject({ field: 'email' })
  })

  it('does not let anyone sign up with the owner email', async () => {
    await expect(api.signUp({ ...ana, email: DEMO_OWNER.email })).rejects.toMatchObject({ field: 'email' })
  })

  it('rejects short passwords and bad emails', async () => {
    await expect(api.signUp({ ...ana, password: 'short' })).rejects.toMatchObject({ field: 'password' })
    await expect(api.signUp({ ...ana, email: 'not-an-email' })).rejects.toMatchObject({ field: 'email' })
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

  it('recognises the preview owner by the role stored on the account', async () => {
    const owner = await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
    expect(owner.role).toBe('owner')
  })
})

describe('bookings', () => {
  it('needs a logged-in customer', async () => {
    await expect(api.createBooking(walk)).rejects.toThrow(/log in/)
    await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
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

    await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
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

    await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
    const done = await api.setBookingDone(booking.id, true)
    expect(done.status).toBe('done')
    expect(done.completedAt).not.toBeNull()
    await api.logOut()

    await api.logIn(ana.email, ana.password)
    expect((await api.listMyBookings())[0].status).toBe('done')
    await api.logOut()

    await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
    expect(await api.setBookingDone(booking.id, false)).toMatchObject({ status: 'booked', completedAt: null })
    await expect(api.setBookingDone('missing', true)).rejects.toThrow(/could not be found/)
  })
})
