// @vitest-environment node
// The same two-browser probe as before-probe.test.ts, run against the front end after it was
// connected to the backend. Each "device" is a fresh copy of the app's data layer with its own
// browser storage, talking to the live backend with the public key the site ships.
// Needs OWNER_CREDENTIALS (path to the git-ignored owner login) and writes the ids it created to LEFTOVERS.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { memoryStorage } from '../test/memoryStorage'

const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: '' }

/** A separate browser: its own storage and its own copy of the app's code. */
async function device() {
  const storage = memoryStorage()
  vi.resetModules()
  vi.stubGlobal('localStorage', storage)
  const api = await import('./api')
  return { storage, api, use: () => vi.stubGlobal('localStorage', storage) }
}

it('probe', async () => {
  const owner = JSON.parse(readFileSync(process.env.OWNER_CREDENTIALS!, 'utf8')).owner
  const out: Record<string, unknown> = {}
  const stamp = Date.now().toString(36)

  const phone = await device() // the customer's browser
  const ana = await phone.api.signUp({ name: 'Ana', email: `probe-ana-${stamp}@happytails.example`, password: 'Pr0be-' + crypto.randomUUID() })
  const booking = await phone.api.createBooking(walk)
  out.customerSeesOwnBookings = (await phone.api.listMyBookings()).length

  const laptop = await device() // the owner's browser, which has never seen the customer's storage
  await laptop.api.logIn(owner.email, owner.password)
  const all = await laptop.api.listAllBookings()
  out.ownerOnAnotherDeviceSees = all.length
  out.ownerSeesThisCustomersBooking = all.some((b) => b.id === booking.id)

  // back on the customer's browser: the customer is refused the owner list...
  phone.use()
  out.customerAsksForAllBookings = await phone.api.listAllBookings().then((r) => `returned ${r.length}`, (e) => `refused: ${e.message}`)
  // ...and editing the browser's storage changes nothing, because the role is not stored there
  out.storageKeys = Array.from({ length: phone.storage.length }, (_, i) => phone.storage.key(i))
  phone.storage.setItem('happytails.users.v1', JSON.stringify([{ id: ana.id, email: ana.email, role: 'owner' }]))
  phone.storage.setItem('role', 'owner')
  out.afterEditingRoleInStorage = await phone.api.listAllBookings().then((r) => `returned ${r.length}`, (e) => `refused: ${e.message}`)
  out.whoTheServerSaysTheCustomerIs = (await phone.api.getCurrentUser())?.role

  const file = process.env.LEFTOVERS!
  const leftovers = { users: [], bookings: [], other: [], ...(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) }
  leftovers.users.push(ana.id)
  leftovers.bookings.push(booking.id)
  writeFileSync(file, JSON.stringify(leftovers, null, 2))
  console.log('PROBE ' + JSON.stringify(out, null, 2))
  expect(out.ownerSeesThisCustomersBooking).toBe(true)
}, 60000)
