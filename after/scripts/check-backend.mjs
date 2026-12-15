/**
 * Checks the live Back4app backend the way a stranger's browser would reach it: with the
 * public JavaScript key only, never the master key.
 *
 *   npm run check:backend
 *
 * It signs up two throwaway customers (check-…@happytails.example), books a walk for each,
 * and tries everything that must be refused. The owner steps use the login saved in
 * .credentials.local.json. The throwaway accounts and bookings stay in the database: the
 * script prints their ids at the end so they can be deleted with the master key.
 */
import { existsSync, readFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const read = (name) => (existsSync(new URL(name, root)) ? readFileSync(new URL(name, root), 'utf8') : '')
// Settings come from .env; the same names in the environment win (used to rehearse against a local Parse Server).
const env = {
  ...Object.fromEntries(
    read('.env')
      .split('\n')
      .filter((line) => /^[A-Z0-9_]+=/.test(line))
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]),
  ),
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => name.startsWith('B4A_'))),
}
const owner = env.B4A_OWNER_EMAIL
  ? { email: env.B4A_OWNER_EMAIL, password: env.B4A_OWNER_PASSWORD }
  : JSON.parse(read('.credentials.local.json') || '{}').owner
if (!env.B4A_APP_ID || !env.B4A_JS_KEY || !env.B4A_SERVER_URL || !owner?.email || !owner?.password) {
  console.error('Missing settings: .env needs B4A_APP_ID, B4A_JS_KEY and B4A_SERVER_URL, and .credentials.local.json needs the owner login.')
  process.exit(2)
}
const SERVER = env.B4A_SERVER_URL
const ORIGIN = 'https://happy-tails.example'

let passed = 0
let failed = 0
const leftovers = { users: [], bookings: [], other: [] }

async function request(method, path, { body, token, raw } = {}) {
  const headers = { 'X-Parse-Application-Id': env.B4A_APP_ID, 'X-Parse-JavaScript-Key': env.B4A_JS_KEY }
  if (token) headers['X-Parse-Session-Token'] = token
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json'
  if (raw) headers['Content-Type'] = 'text/plain'
  const response = await fetch(SERVER + path, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) })
  const data = await response.json().catch(() => null)
  return { status: response.status, data: data ?? {} }
}
const fn = (name, params, token) => request('POST', `/functions/${name}`, { body: params ?? {}, token })

function check(label, answer, ok) {
  const code = answer.data.code === undefined ? '' : ` code ${answer.data.code}`
  const text = typeof answer.data.error === 'string' ? ` "${answer.data.error}"` : ''
  if (ok) passed += 1
  else failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} -> HTTP ${answer.status}${code}${text}`)
  return ok
}
const refused = (label, answer, code) => check(label, answer, answer.status >= 400 && answer.data.code === code)
const accepted = (label, answer, extra = true) => check(label, answer, answer.status >= 200 && answer.status < 300 && Boolean(extra))

const stamp = Date.now().toString(36)
const ana = { name: 'Check Ana', email: `check-${stamp}-a@happytails.example`, password: `ana-${stamp}-pass` }
const ben = { name: 'Check Ben', email: `check-${stamp}-b@happytails.example`, password: `ben-${stamp}-pass` }
const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: 'Shy with big dogs' }
const signUpBody = (person) => ({ username: person.email, email: person.email, password: person.password, name: person.name })
// A complete, valid booking written straight to the class. It has to be complete: this server checks
// required fields before permissions, so an incomplete one is refused for the wrong reason (code 142).
const directBooking = (customerId) => ({
  customer: { __type: 'Pointer', className: '_User', objectId: customerId },
  date: '2099-01-01',
  time: '10:00',
  dogName: 'Intruder',
  notes: '',
  status: 'done',
})

console.log('--- a visitor who is not logged in')
refused('me without a session', await fn('me'), 209)
refused('listAllBookings without a session', await fn('listAllBookings'), 209)
refused('listMyBookings without a session', await fn('listMyBookings'), 209)
refused('createBooking without a session', await fn('createBooking', walk), 209)
refused('setBookingDone without a session', await fn('setBookingDone', { bookingId: 'x', done: true }), 209)
refused('read the Booking class directly', await request('GET', '/classes/Booking'), 119)
refused('write to the Booking class directly', await request('POST', '/classes/Booking', { body: directBooking('aaaaaaaaaa') }), 119)
refused('list the accounts', await request('GET', '/users'), 119)
refused('list the roles', await request('GET', '/roles'), 119)
refused('create a role', await request('POST', '/roles', { body: { name: `intruder${stamp}`, ACL: { '*': { read: true, write: true } } } }), 119)
{
  const probe = await request('POST', '/classes/CheckProbe', { body: { probe: true } })
  if (probe.data.objectId) leftovers.other.push(`CheckProbe/${probe.data.objectId} (and the CheckProbe class)`)
  refused('create a brand-new class from the browser', probe, 119)
}

console.log('--- sign-up rules on the server')
refused('password shorter than 8', await request('POST', '/users', { body: { ...signUpBody(ana), password: 'short12' } }), 142)
refused('no name', await request('POST', '/users', { body: { ...signUpBody(ana), name: '  ' } }), 142)
refused('bad email', await request('POST', '/users', { body: { ...signUpBody(ana), username: 'not-an-email', email: 'not-an-email' } }), 125)
{
  const sneaky = await request('POST', '/users', { body: { ...signUpBody(ana), role: 'owner' } })
  if (sneaky.data.objectId) leftovers.users.push(sneaky.data.objectId)
  check('sign up with an extra "role: owner" field', sneaky, sneaky.status >= 400)
  const anonymous = await request('POST', '/users', { body: { authData: { anonymous: { id: `0000${stamp}-0000-4000-8000-000000000000` } } } })
  if (anonymous.data.objectId) leftovers.users.push(anonymous.data.objectId)
  check('anonymous account (no email, no password)', anonymous, anonymous.status >= 400)
}

console.log('--- two customers')
const anaSignUp = await request('POST', '/users', { body: { ...signUpBody(ana), username: ana.email.toUpperCase(), email: ana.email.toUpperCase() } })
accepted('Ana signs up (email typed in capitals)', anaSignUp, anaSignUp.data.sessionToken)
if (anaSignUp.data.objectId) leftovers.users.push(anaSignUp.data.objectId)
refused('second sign-up with the same email', await request('POST', '/users', { body: signUpBody(ana) }), 202)
refused('sign up with the owner email', await request('POST', '/users', { body: { ...signUpBody(ben), username: owner.email, email: owner.email } }), 202)
refused('log in with the wrong password', await request('POST', '/login', { body: { username: ana.email, password: 'wrong-password' } }), 101)
refused('log in with an unknown email', await request('POST', '/login', { body: { username: `nobody-${stamp}@happytails.example`, password: ana.password } }), 101)
const anaLogin = await request('POST', '/login', { body: { username: ana.email, password: ana.password } })
accepted('Ana logs in with the lower-case email', anaLogin, anaLogin.data.sessionToken)
const anaToken = anaLogin.data.sessionToken
const anaMe = await fn('me', {}, anaToken)
accepted('me says Ana is a customer', anaMe, anaMe.data.result?.role === 'customer' && anaMe.data.result?.email === ana.email && anaMe.data.result?.name === ana.name)

const benSignUp = await request('POST', '/users', { body: signUpBody(ben) })
accepted('Ben signs up', benSignUp, benSignUp.data.sessionToken)
if (benSignUp.data.objectId) leftovers.users.push(benSignUp.data.objectId)
const benToken = benSignUp.data.sessionToken

console.log('--- bookings as a customer')
const anaBooking = await fn('createBooking', walk, anaToken)
accepted('Ana books a walk', anaBooking, anaBooking.data.result?.status === 'booked' && anaBooking.data.result?.customerId === anaSignUp.data.objectId)
const anaBookingId = anaBooking.data.result?.id
if (anaBookingId) leftovers.bookings.push(anaBookingId)
const benBooking = await fn('createBooking', { ...walk, date: '2099-05-01', dogName: 'Rex', notes: '' }, benToken)
accepted('Ben books a walk', benBooking, benBooking.data.result?.dogName === 'Rex')
if (benBooking.data.result?.id) leftovers.bookings.push(benBooking.data.result.id)
refused('a walk in the past', await fn('createBooking', { ...walk, date: '2001-01-01' }, anaToken), 142)
refused('a date that does not exist', await fn('createBooking', { ...walk, date: '2099-02-31' }, anaToken), 142)
refused('no dog name', await fn('createBooking', { ...walk, dogName: '  ' }, anaToken), 142)
refused('notes over 500 characters', await fn('createBooking', { ...walk, notes: 'x'.repeat(501) }, anaToken), 142)
{
  const forged = await fn('createBooking', { ...walk, dogName: 'Forged', status: 'done', customer: benSignUp.data.objectId, customerId: benSignUp.data.objectId }, anaToken)
  if (forged.data.result?.id) leftovers.bookings.push(forged.data.result.id)
  accepted('extra "status: done" and "customer" fields are ignored', forged, forged.data.result?.status === 'booked' && forged.data.result?.customerId === anaSignUp.data.objectId)
}
const anaList = await fn('listMyBookings', {}, anaToken)
accepted('Ana sees only her own bookings', anaList, anaList.data.result?.length === 2 && anaList.data.result.every((b) => b.customerId === anaSignUp.data.objectId))
const benList = await fn('listMyBookings', {}, benToken)
accepted('Ben sees only his own booking', benList, benList.data.result?.length === 1 && benList.data.result[0].dogName === 'Rex')

console.log('--- what a customer must not be able to do')
refused('customer calls listAllBookings', await fn('listAllBookings', {}, benToken), 119)
refused("customer marks Ana's walk as done", await fn('setBookingDone', { bookingId: anaBookingId, done: true }, benToken), 119)
refused('customer marks her own walk as done', await fn('setBookingDone', { bookingId: anaBookingId, done: true }, anaToken), 119)
refused('customer reads the Booking class directly', await request('GET', '/classes/Booking', { token: benToken }), 119)
{
  const direct = await request('POST', '/classes/Booking', { body: directBooking(benSignUp.data.objectId), token: benToken })
  if (direct.data.objectId) leftovers.bookings.push(direct.data.objectId)
  refused('customer writes a "done" booking straight to the class', direct, 119)
}
refused("customer reads Ana's booking by id", await request('GET', `/classes/Booking/${anaBookingId}`, { token: benToken }), 119)
refused('customer edits her own booking directly', await request('PUT', `/classes/Booking/${anaBookingId}`, { body: { status: 'done' }, token: anaToken }), 119)
refused('customer deletes her own booking directly', await request('DELETE', `/classes/Booking/${anaBookingId}`, { token: anaToken }), 119)
refused('customer lists the accounts', await request('GET', '/users', { token: benToken }), 119)
refused("customer reads Ana's account", await request('GET', `/users/${anaSignUp.data.objectId}`, { token: benToken }), 119)
refused('customer lists the roles', await request('GET', '/roles', { token: benToken }), 119)
refused('customer creates a role', await request('POST', '/roles', { body: { name: `intruder${stamp}`, ACL: { '*': { read: true, write: true } } }, token: benToken }), 119)
{
  const session = await request('GET', '/sessions/me', { token: benToken })
  refused('customer edits her own session record', await request('PUT', `/sessions/${session.data.objectId}`, { body: { note: 'x' }, token: benToken }), 119)
}
refused('customer changes her own account directly', await request('PUT', `/users/${anaSignUp.data.objectId}`, { body: { name: 'Owner' }, token: anaToken }), 119)
{
  const upload = await request('POST', '/files/probe.txt', { raw: 'probe', token: benToken })
  if (upload.data.url) leftovers.other.push(`file ${upload.data.name}`)
  check('customer uploads a file', upload, upload.status >= 400)
}

console.log('--- the owner')
const ownerLogin = await request('POST', '/login', { body: { username: owner.email, password: owner.password } })
accepted('owner logs in', ownerLogin, ownerLogin.data.sessionToken)
const ownerToken = ownerLogin.data.sessionToken
const ownerMe = await fn('me', {}, ownerToken)
accepted('me says the owner is the owner', ownerMe, ownerMe.data.result?.role === 'owner')
const all = await fn('listAllBookings', {}, ownerToken)
const mine = (all.data.result ?? []).filter((b) => leftovers.bookings.includes(b.id))
accepted(
  'owner sees every booking with the customer name and email',
  { ...all, data: { result: `${all.data.result?.length} booking(s)`, ...(all.data.code ? all.data : {}) } },
  mine.length === 3 &&
    mine.some((b) => b.dogName === 'Rex' && b.customerName === ben.name && b.customerEmail === ben.email) &&
    mine.some((b) => b.dogName === 'Biscuit' && b.customerName === ana.name && b.customerEmail === ana.email),
)
refused('owner cannot book a walk (customers only)', await fn('createBooking', walk, ownerToken), 119)
const done = await fn('setBookingDone', { bookingId: anaBookingId, done: true }, ownerToken)
accepted('owner marks a walk as done', done, done.data.result?.status === 'done' && done.data.result?.completedAt)
const anaAfter = await fn('listMyBookings', {}, anaToken)
accepted('Ana now sees that walk as done', anaAfter, anaAfter.data.result?.find((b) => b.id === anaBookingId)?.status === 'done')
const undone = await fn('setBookingDone', { bookingId: anaBookingId, done: false }, ownerToken)
accepted('owner puts it back to booked', undone, undone.data.result?.status === 'booked' && undone.data.result?.completedAt === null)
refused('a booking that does not exist', await fn('setBookingDone', { bookingId: 'missing000', done: true }, ownerToken), 101)
refused('a malformed request', await fn('setBookingDone', { bookingId: anaBookingId, done: 'yes' }, ownerToken), 142)
refused('even the owner cannot read the Booking class directly', await request('GET', '/classes/Booking', { token: ownerToken }), 119)

console.log('--- sessions')
accepted('Ana logs out', await request('POST', '/logout', { body: {}, token: anaToken }))
refused('her old session no longer works', await fn('me', {}, anaToken), 209)
accepted('owner logs out', await request('POST', '/logout', { body: {}, token: ownerToken }))
accepted('Ben logs out', await request('POST', '/logout', { body: {}, token: benToken }))

console.log('--- browsers on another address may call the API (CORS)')
{
  const preflight = await fetch(`${SERVER}/functions/me`, {
    method: 'OPTIONS',
    headers: {
      Origin: ORIGIN,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-parse-application-id,x-parse-javascript-key,x-parse-session-token',
    },
  })
  const allowOrigin = preflight.headers.get('access-control-allow-origin')
  const allowHeaders = (preflight.headers.get('access-control-allow-headers') ?? '').toLowerCase()
  const ok =
    preflight.status < 300 &&
    (allowOrigin === '*' || allowOrigin === ORIGIN) &&
    ['content-type', 'x-parse-application-id', 'x-parse-javascript-key', 'x-parse-session-token'].every((h) => allowHeaders.includes(h))
  check(`preflight (allow-origin: ${allowOrigin})`, { status: preflight.status, data: {} }, ok)
}

console.log(`\n${passed} passed, ${failed} failed`)
console.log('left in the database (delete with the master key):', JSON.stringify(leftovers))
process.exit(failed === 0 ? 0 : 1)
