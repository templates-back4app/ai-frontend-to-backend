/**
 * Example Dog Walking: server-side rules (Back4app Cloud Code, Parse Server).
 *
 * The Booking class is closed to browsers: its class-level permissions allow nothing,
 * so the only way to read or write a booking is through the functions in this file.
 * Each function checks who is calling before it touches the database.
 *
 * Who is the owner: the accounts listed in the role called "owner". Nothing a browser
 * sends can change that role (the _Role class is closed to browsers as well).
 */

const OWNER_ROLE = 'owner'
const MASTER = { useMasterKey: true }
const MIN_PASSWORD_LENGTH = 8
const MAX_NAME_LENGTH = 80
const MAX_DOG_NAME_LENGTH = 60
const MAX_NOTES_LENGTH = 500
const PAGE_SIZE = 1000
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const HOUR = 60 * 60 * 1000

/* ---------- helpers ---------- */

function invalid(message) {
  return new Parse.Error(Parse.Error.VALIDATION_ERROR, message)
}

function requireUser(request) {
  if (!request.user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Please log in to continue.')
  return request.user
}

async function isOwner(user) {
  const query = new Parse.Query(Parse.Role)
  query.equalTo('name', OWNER_ROLE)
  query.equalTo('users', user)
  return (await query.count(MASTER)) > 0
}

async function requireOwner(request) {
  const user = requireUser(request)
  if (!(await isOwner(user))) {
    throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Your account is not allowed to do that.')
  }
  return user
}

function userJSON(user, role) {
  return {
    id: user.id,
    name: user.get('name') || '',
    email: user.get('email') || '',
    role,
    createdAt: user.createdAt.toISOString(),
  }
}

function bookingJSON(booking) {
  const completedAt = booking.get('completedAt')
  return {
    id: booking.id,
    customerId: booking.get('customer').id,
    date: booking.get('date'),
    time: booking.get('time'),
    dogName: booking.get('dogName'),
    notes: booking.get('notes') || '',
    status: booking.get('status'),
    createdAt: booking.createdAt.toISOString(),
    completedAt: completedAt ? completedAt.toISOString() : null,
  }
}

/** Runs a query to the end, a page at a time, earliest walk first. */
async function findEvery(query) {
  query.ascending('date', 'time', 'objectId')
  query.limit(PAGE_SIZE)
  const all = []
  for (;;) {
    query.skip(all.length)
    const page = await query.find(MASTER)
    all.push(...page)
    if (page.length < PAGE_SIZE) return all
  }
}

/* ---------- accounts ---------- */

/**
 * Sign-up goes through Parse's own /users endpoint (passwords are hashed by the server).
 * This hook is the gate on it: an account must have a name, a valid lower-case email that
 * is also its username, and a password of at least 8 characters. Nothing else is accepted.
 */
Parse.Cloud.beforeSave(Parse.User, (request) => {
  if (request.master) return
  const user = request.object
  if (!user.isNew()) throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Accounts cannot be changed from here.')

  const allowed = ['username', 'email', 'password', 'name', 'ACL']
  const extra = Object.keys(user.attributes).filter((key) => !allowed.includes(key))
  if (extra.length > 0) throw invalid('Sign-up only takes a name, an email and a password.')

  const name = typeof user.get('name') === 'string' ? user.get('name').trim() : ''
  const email = typeof user.get('email') === 'string' ? user.get('email').trim().toLowerCase() : ''
  const password = user.get('password')

  if (!name) throw invalid('Please enter your name.')
  if (name.length > MAX_NAME_LENGTH) throw invalid('That name is too long.')
  if (!EMAIL_PATTERN.test(email)) throw new Parse.Error(Parse.Error.INVALID_EMAIL_ADDRESS, 'Please enter a valid email address.')
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw invalid(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`)
  }

  user.set('name', name)
  user.set('email', email)
  user.set('username', email)
  // Only the account itself can read or change its record; nobody else, not even other customers.
  user.setACL(new Parse.ACL())
})

/**
 * The site never uploads files, so nobody may: otherwise anyone who signs up could fill the
 * app's file storage. (Older Parse Server versions name this hook beforeSaveFile.)
 */
function refuseUpload(request) {
  if (!request.master) throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'File uploads are not available.')
}
if (typeof Parse.Cloud.beforeSaveFile === 'function') Parse.Cloud.beforeSaveFile(refuseUpload)
else Parse.Cloud.beforeSave(Parse.File, refuseUpload)

/** Who am I? The role comes from the "owner" role on the server, never from the browser. */
Parse.Cloud.define('me', async (request) => {
  const user = requireUser(request)
  return userJSON(user, (await isOwner(user)) ? 'owner' : 'customer')
})

/* ---------- bookings ---------- */

/** Customers only: books a walk for the logged-in customer. */
Parse.Cloud.define('createBooking', async (request) => {
  const user = requireUser(request)
  if (await isOwner(user)) {
    throw new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, 'Your account is not allowed to do that.')
  }

  const { date, time } = request.params
  const dogName = typeof request.params.dogName === 'string' ? request.params.dogName.trim() : ''
  const notes = typeof request.params.notes === 'string' ? request.params.notes.trim() : ''

  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw invalid('Please choose a date.')
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw invalid('Please choose a time.')
  const asUtc = new Date(`${date}T${time}:00Z`)
  if (Number.isNaN(asUtc.getTime()) || asUtc.toISOString().slice(0, 10) !== date) throw invalid('That date is not valid.')
  // The date and time are the customer's local clock and the server does not know their time zone.
  // The browser checks "in the future" exactly; here we refuse anything that is in the past everywhere on Earth.
  if (asUtc.getTime() <= Date.now() - 12 * HOUR) throw invalid('Please choose a date and time in the future.')
  if (!dogName) throw invalid("Please enter your dog's name.")
  if (dogName.length > MAX_DOG_NAME_LENGTH) throw invalid('That name is too long.')
  if (notes.length > MAX_NOTES_LENGTH) throw invalid(`Please keep notes under ${MAX_NOTES_LENGTH} characters.`)

  const booking = new Parse.Object('Booking')
  booking.setACL(new Parse.ACL()) // no direct access for anyone; these functions are the only door
  await booking.save({ customer: user, date, time, dogName, notes, status: 'booked' }, MASTER)
  return bookingJSON(booking)
})

/** The logged-in user's own bookings, earliest first. */
Parse.Cloud.define('listMyBookings', async (request) => {
  const user = requireUser(request)
  const query = new Parse.Query('Booking')
  query.equalTo('customer', user)
  return (await findEvery(query)).map(bookingJSON)
})

/** Owner only: every booking from every customer, with who made it, earliest first. */
Parse.Cloud.define('listAllBookings', async (request) => {
  await requireOwner(request)
  const query = new Parse.Query('Booking')
  query.include('customer')
  return (await findEvery(query)).map((booking) => {
    const customer = booking.get('customer')
    const known = customer && customer.createdAt // false when the account no longer exists
    return {
      ...bookingJSON(booking),
      customerName: (known && customer.get('name')) || 'Unknown customer',
      customerEmail: (known && customer.get('email')) || '',
    }
  })
})

/** Owner only: marks a walk as done (or puts it back to booked). */
Parse.Cloud.define('setBookingDone', async (request) => {
  await requireOwner(request)
  const { bookingId, done } = request.params
  if (typeof bookingId !== 'string' || !bookingId || typeof done !== 'boolean') throw invalid('That request is not valid.')

  const query = new Parse.Query('Booking')
  query.equalTo('objectId', bookingId)
  const booking = await query.first(MASTER)
  if (!booking) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'That booking could not be found.')

  booking.set('status', done ? 'done' : 'booked')
  if (done) booking.set('completedAt', new Date())
  else booking.unset('completedAt')
  await booking.save(null, MASTER)
  return bookingJSON(booking)
})
