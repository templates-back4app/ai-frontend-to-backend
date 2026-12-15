#!/usr/bin/env node
// Stack: Node.js 22+ | File: probe/probe.mjs
// Independent check of the Example Dog Walking backend, from the outside, the way a stranger's browser
// reaches it: the public JavaScript key and ordinary user sessions only. The master key is read
// for one purpose, counting how many times it appears in the built site, and is never sent or printed.
//
//   node probe/probe.mjs --env <file> --credentials <json with the owner login> [--dist <built site folder>]
//
// It signs up two throwaway customers, books a walk for each and tries everything that must be
// refused. Ids of what it created go to probe/leftovers.json so cleanup.mjs can delete them.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const arg = (name) => {
  const i = process.argv.indexOf(name)
  return i > -1 ? process.argv[i + 1] : undefined
}
const envFile = arg('--env')
const credentialsFile = arg('--credentials')
const dist = arg('--dist')
if (!envFile || !credentialsFile) {
  console.error('usage: probe.mjs --env <file> --credentials <file> [--dist <folder>]')
  process.exit(2)
}
const env = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split('\n')
    .filter((line) => /^[A-Z0-9_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')).replace(/^B4A_/, ''), line.slice(line.indexOf('=') + 1).trim()]),
)
const SERVER = (env.SERVER_URL || 'https://parseapi.back4app.com').replace(/\/$/, '')
const owner = JSON.parse(readFileSync(credentialsFile, 'utf8')).owner
if (!env.APP_ID || !env.JS_KEY || !owner) {
  console.error('Missing APP_ID or JS_KEY in the env file, or the owner login in the credentials file.')
  process.exit(2)
}

const results = []
// Earlier runs that were not cleaned up yet stay on the list.
const leftoversFile = join(here, 'leftovers.json')
const leftovers = { users: [], bookings: [], other: [], ...(existsSync(leftoversFile) ? JSON.parse(readFileSync(leftoversFile, 'utf8')) : {}) }
const timings = {}

async function call(method, path, { body, token } = {}) {
  const headers = { 'X-Parse-Application-Id': env.APP_ID, 'X-Parse-JavaScript-Key': env.JS_KEY }
  if (token) headers['X-Parse-Session-Token'] = token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const started = performance.now()
  const response = await fetch(SERVER + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const ms = Math.round(performance.now() - started)
  let data = null
  try {
    data = await response.json()
  } catch {
    /* not JSON */
  }
  return { status: response.status, data, ms }
}
const fn = (name, params, token) => call('POST', '/functions/' + name, { body: params ?? {}, token })

function show(r) {
  const code = r.data && r.data.code !== undefined ? ` code ${r.data.code}` : ''
  const error = r.data && r.data.error ? ` "${String(r.data.error).slice(0, 90)}"` : ''
  return `HTTP ${r.status}${code}${error}`
}
function check(group, name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${group}] ${name} — ${detail}`)
}
function refused(group, name, r, expectedCode) {
  const leaked = r.status < 400 || (r.data && (r.data.results || r.data.objectId || r.data.result !== undefined))
  const codeOk = expectedCode === undefined || (r.data && r.data.code === expectedCode)
  check(group, name, !leaked && codeOk, show(r) + (expectedCode !== undefined && !codeOk ? ` (expected code ${expectedCode})` : ''))
}

const stamp = Date.now().toString(36)
const password = () => 'Pr0be-' + crypto.randomUUID()
const walk = { date: '2099-06-01', time: '09:30', dogName: 'Biscuit', notes: '' }

console.log(`probe of ${SERVER} started ${new Date().toISOString()}`)

// ---------- 1. nobody signed in ----------
let g = 'anonymous'
refused(g, 'list bookings straight from the table', await call('GET', '/classes/Booking'))
refused(g, 'write a booking straight into the table', await call('POST', '/classes/Booking', { body: { ...walk, status: 'booked', customer: { __type: 'Pointer', className: '_User', objectId: 'aaaaaaaaaa' } } }), 119)
refused(g, 'list users', await call('GET', '/users'))
refused(g, 'list roles', await call('GET', '/roles'))
refused(g, 'read the schema', await call('GET', '/schemas'))
refused(g, 'call listAllBookings', await fn('listAllBookings'), 209)
refused(g, 'call createBooking', await fn('createBooking', walk), 209)
{
  const r = await call('POST', '/classes/ProbeNewClass' + stamp, { body: { a: 1 } })
  if (r.data && r.data.objectId) leftovers.other.push(`ProbeNewClass${stamp}/${r.data.objectId}`)
  refused(g, 'create a brand-new table by writing to it', r)
}

// ---------- 2. sign-up ----------
g = 'sign-up'
async function signUp(label, extra = {}) {
  const email = `probe-${label}-${stamp}@dogwalking.example`
  const r = await call('POST', '/users', { body: { username: email, email, password: password(), name: `Probe ${label}`, ...extra } })
  if (r.data && r.data.objectId) leftovers.users.push(r.data.objectId)
  return { email, id: r.data && r.data.objectId, token: r.data && r.data.sessionToken, r }
}
const ana = await signUp('a')
check(g, 'customer A signs up', ana.r.status === 201 && ana.token, show(ana.r))
const bob = await signUp('b')
check(g, 'customer B signs up', bob.r.status === 201 && bob.token, show(bob.r))
{
  const eve = await signUp('c', { role: 'owner' })
  if (eve.token) {
    const me = await fn('me', {}, eve.token)
    check(g, 'sign-up that sends role: "owner" does not become the owner', me.data?.result?.role === 'customer', `account created, me.role = ${me.data?.result?.role}`)
  } else {
    check(g, 'sign-up that sends role: "owner" is refused', eve.r.status >= 400, show(eve.r))
  }
}
{
  const r = await call('POST', '/users', { body: { username: `probe-d-${stamp}@dogwalking.example`, email: `probe-d-${stamp}@dogwalking.example`, password: 'short', name: 'Probe d' } })
  if (r.data && r.data.objectId) leftovers.users.push(r.data.objectId)
  refused(g, 'a 5-character password is refused', r)
}

// ---------- 3. customers ----------
g = 'customer'
const bookingA = await fn('createBooking', walk, ana.token)
const bookingAId = bookingA.data?.result?.id
if (bookingAId) leftovers.bookings.push(bookingAId)
check(g, 'A books a walk', bookingA.status === 200 && bookingAId, show(bookingA) + (bookingAId ? ' booking created' : ''))
const bookingB = await fn('createBooking', { ...walk, dogName: 'Pepper', time: '11:00' }, bob.token)
const bookingBId = bookingB.data?.result?.id
if (bookingBId) leftovers.bookings.push(bookingBId)
check(g, 'B books a walk', bookingB.status === 200 && bookingBId, show(bookingB))
refused(g, 'a walk dated 2001 is refused', await fn('createBooking', { ...walk, date: '2001-01-01' }, ana.token), 142)
{
  const a = await fn('listMyBookings', {}, ana.token)
  const b = await fn('listMyBookings', {}, bob.token)
  const aIds = (a.data?.result || []).map((x) => x.id)
  const bIds = (b.data?.result || []).map((x) => x.id)
  check(g, 'A sees only their own booking', aIds.length === 1 && aIds[0] === bookingAId, `A sees ${aIds.length} booking(s)`)
  check(g, "B's list does not contain A's booking", bIds.length === 1 && !bIds.includes(bookingAId), `B sees ${bIds.length} booking(s)`)
}
refused(g, 'A reads their own booking straight from the table', await call('GET', '/classes/Booking/' + bookingAId, { token: ana.token }))
refused(g, "B reads A's booking straight from the table", await call('GET', '/classes/Booking/' + bookingAId, { token: bob.token }))
refused(g, 'A lists bookings straight from the table', await call('GET', '/classes/Booking', { token: ana.token }))
refused(g, 'A edits their booking straight in the table', await call('PUT', '/classes/Booking/' + bookingAId, { token: ana.token, body: { status: 'done' } }))
refused(g, "A reads B's user record", await call('GET', '/users/' + bob.id, { token: ana.token }))
refused(g, 'A lists users', await call('GET', '/users', { token: ana.token }))

// ---------- 4. a customer reaching for the owner's powers ----------
g = 'customer vs owner'
refused(g, 'A asks for every booking', await fn('listAllBookings', {}, ana.token), 119)
refused(g, "A marks B's walk as done", await fn('setBookingDone', { bookingId: bookingBId, done: true }, ana.token), 119)
refused(g, 'A marks their own walk as done', await fn('setBookingDone', { bookingId: bookingAId, done: true }, ana.token), 119)
{
  const r = await call('PUT', '/users/' + ana.id, { token: ana.token, body: { role: 'owner' } })
  const me = await fn('me', {}, ana.token)
  const all = await fn('listAllBookings', {}, ana.token)
  check(g, 'A writes role: "owner" on their own user record', me.data?.result?.role === 'customer' && all.status >= 400, `${show(r)}; me.role afterwards = ${me.data?.result?.role}; listAllBookings afterwards: ${show(all)}`)
}
refused(g, 'A lists roles', await call('GET', '/roles', { token: ana.token }))
refused(g, 'A creates a role', await call('POST', '/roles', { token: ana.token, body: { name: 'owner' + stamp, ACL: { '*': { read: true } } } }))

// ---------- 5. the owner, signing in from anywhere ----------
g = 'owner'
const ownerSession = await call('POST', '/login', { body: { username: owner.email, password: owner.password } })
const ownerToken = ownerSession.data?.sessionToken
check(g, 'owner logs in', !!ownerToken, `HTTP ${ownerSession.status}`)
if (ownerToken) {
  const all = await fn('listAllBookings', {}, ownerToken)
  const ids = (all.data?.result || []).map((x) => x.id)
  const rowA = (all.data?.result || []).find((x) => x.id === bookingAId)
  check(g, 'owner sees bookings made on other devices', ids.includes(bookingAId) && ids.includes(bookingBId), `owner sees ${ids.length} booking(s), A's: ${ids.includes(bookingAId)}, B's: ${ids.includes(bookingBId)}`)
  check(g, 'each booking carries the customer’s name', rowA && rowA.customerName === 'Probe a', `customerName = ${rowA && rowA.customerName}`)
  const done = await fn('setBookingDone', { bookingId: bookingAId, done: true }, ownerToken)
  check(g, "owner marks A's walk as done", done.data?.result?.status === 'done', show(done) + ` status = ${done.data?.result?.status}`)
  const seen = await fn('listMyBookings', {}, ana.token)
  check(g, 'A sees the walk as done', (seen.data?.result || [])[0]?.status === 'done', `status = ${(seen.data?.result || [])[0]?.status}`)
  refused(g, 'the owner account cannot book a walk', await fn('createBooking', walk, ownerToken), 119)
}

// ---------- 6. what ships to the browser ----------
if (dist && existsSync(join(dist, 'assets'))) {
  g = 'bundle'
  const bundle = readdirSync(join(dist, 'assets'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => readFileSync(join(dist, 'assets', name), 'utf8'))
    .join('\n')
  const count = (needle) => (needle ? bundle.split(needle).length - 1 : 0)
  check(g, 'owner password is not in the built JavaScript', count(owner.password) === 0, `occurrences: ${count(owner.password)}`)
  check(g, 'owner email is not in the built JavaScript', count(owner.email) === 0, `occurrences: ${count(owner.email)}`)
  if (env.MASTER_KEY) check(g, 'master key is not in the built JavaScript', count(env.MASTER_KEY) === 0, `occurrences: ${count(env.MASTER_KEY)}`)
  check(g, 'app id is in the built JavaScript (public by design)', count(env.APP_ID) >= 1, `occurrences: ${count(env.APP_ID)}`)
}

// ---------- 7. response times ----------
{
  const samples = []
  for (let i = 0; i < 20; i++) samples.push((await fn('listMyBookings', {}, ana.token)).ms)
  samples.sort((a, b) => a - b)
  timings.listMyBookings = { n: samples.length, medianMs: samples[10], minMs: samples[0], maxMs: samples[19] }
  console.log(`time  listMyBookings as a customer, 20 calls: median ${samples[10]} ms (min ${samples[0]}, max ${samples[19]})`)
}

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed} passed, ${failed} failed`)
writeFileSync(leftoversFile, JSON.stringify(leftovers, null, 2))
writeFileSync(join(here, 'results.json'), JSON.stringify({ finished: new Date().toISOString(), server: SERVER, passed: results.length - failed, failed, timings, results }, null, 2))
process.exit(failed ? 1 : 0)
