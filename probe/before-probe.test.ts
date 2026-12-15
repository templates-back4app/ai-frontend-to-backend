// @vitest-environment node
// Independent probe of the generated front end, unchanged: what happens across two browsers,
// and what the "owner only" rule is worth when the data lives in the visitor's browser.
import { expect, it, vi } from 'vitest'
import * as api from './api'
import { DEMO_OWNER } from './demo'
import { memoryStorage } from '../test/memoryStorage'

const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: '' }

it('probe', async () => {
  const phone = memoryStorage()   // the customer's browser
  const laptop = memoryStorage()  // the owner's browser
  const out: Record<string, unknown> = {}

  vi.stubGlobal('localStorage', phone)
  await api.signUp({ name: 'Ana', email: 'ana@example.com', password: 'correct-horse' })
  await api.createBooking(walk)
  out.customerSeesOwnBookings = (await api.listMyBookings()).length

  vi.stubGlobal('localStorage', laptop)
  await api.logIn(DEMO_OWNER.email, DEMO_OWNER.password)
  out.ownerOnAnotherDeviceSees = (await api.listAllBookings()).length

  // back on the customer's browser: the customer is refused the owner list...
  vi.stubGlobal('localStorage', phone)
  out.customerAsksForAllBookings = await api.listAllBookings().then((r) => `returned ${r.length}`, (e) => `refused: ${e.message}`)
  // ...until they edit one word in the browser's storage
  const users = JSON.parse(phone.getItem(api.STORAGE_KEYS.users)!)
  for (const u of users) if (u.email === 'ana@example.com') u.role = 'owner'
  phone.setItem(api.STORAGE_KEYS.users, JSON.stringify(users))
  out.afterEditingRoleInStorage = await api.listAllBookings().then((r) => `returned ${r.length}`, (e) => `refused: ${e.message}`)
  out.storageKeys = Object.values(api.STORAGE_KEYS)
  console.log('PROBE ' + JSON.stringify(out, null, 2))
  expect(true).toBe(true)
})
