import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { createFakeBackend, TEST_OWNER } from './test/fakeBackend'
import { memoryStorage } from './test/memoryStorage'

beforeEach(() => {
  // The real backend is replaced by an in-memory one; see src/test/fakeBackend.ts.
  vi.stubGlobal('fetch', createFakeBackend().fetch)
  vi.stubGlobal('localStorage', memoryStorage())
  window.location.hash = ''
})

afterEach(cleanup)

it('walks through the whole thing: sign up, book, owner marks it done, customer sees it', async () => {
  const user = userEvent.setup()
  render(<App />)

  // Customer signs up
  await user.click((await screen.findAllByRole('link', { name: 'Sign up' }))[0])
  await user.type(screen.getByLabelText('Your name'), 'Ana Customer')
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), 'correct-horse')
  await user.click(screen.getByRole('button', { name: 'Sign up' }))

  expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeTruthy()
  expect(await screen.findByText('No walks booked yet')).toBeTruthy()

  // Customer books a walk
  await user.click(screen.getByRole('link', { name: 'Book your first walk' }))
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2099-06-01' } })
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '09:30' } })
  await user.type(screen.getByLabelText("Dog's name"), 'Biscuit')
  await user.type(screen.getByLabelText(/Notes/), 'Shy with big dogs')
  await user.click(screen.getByRole('button', { name: 'Book walk' }))

  expect((await screen.findByRole('status')).textContent).toContain('Your walk for Biscuit is booked')
  const upcoming = screen.getByRole('region', { name: /Upcoming/ })
  expect(within(upcoming).getByText('Biscuit')).toBeTruthy()
  expect(within(upcoming).getByText('Shy with big dogs')).toBeTruthy()
  expect(within(upcoming).getByText('Booked')).toBeTruthy()

  // A customer cannot open the owner page
  window.location.hash = '#/owner'
  expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'All bookings' })).toBeNull()

  // Owner logs in through the same form as everyone else; there is no built-in owner login any more
  await user.click(screen.getByRole('button', { name: 'Log out' }))
  await user.click((await screen.findAllByRole('link', { name: 'Log in' }))[0])
  expect(screen.queryByRole('button', { name: /owner login/i })).toBeNull()
  expect(screen.queryByText(/Preview version/)).toBeNull()
  await user.type(screen.getByLabelText('Email'), TEST_OWNER.email)
  await user.type(screen.getByLabelText('Password'), TEST_OWNER.password)
  await user.click(screen.getByRole('button', { name: 'Log in' }))

  expect(await screen.findByRole('heading', { name: 'All bookings' })).toBeTruthy()
  const row = (await screen.findByText('Biscuit')).closest('tr')!
  expect(within(row).getByText('Ana Customer')).toBeTruthy()
  expect(within(row).getByText('ana@example.com')).toBeTruthy()

  // Owner marks the walk as done
  await user.click(within(row).getByRole('button', { name: /Mark the walk for Biscuit/ }))
  expect(await screen.findByText('All caught up')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /^Done/ }))
  expect(within(screen.getByText('Biscuit').closest('tr')!).getByRole('button', { name: /Undo/ })).toBeTruthy()

  // Customer logs back in and sees it as done
  await user.click(screen.getByRole('button', { name: 'Log out' }))
  await user.click((await screen.findAllByRole('link', { name: 'Log in' }))[0])
  await user.type(screen.getByLabelText('Email'), 'ana@example.com')
  await user.type(screen.getByLabelText('Password'), 'correct-horse')
  await user.click(screen.getByRole('button', { name: 'Log in' }))

  const earlier = await screen.findByRole('region', { name: /Earlier walks/ })
  expect(within(earlier).getByText('Biscuit')).toBeTruthy()
  expect(within(earlier).getByText('Done')).toBeTruthy()
}, 20_000)

it('sends a visitor who is not logged in to the login page, and shows login errors', async () => {
  const user = userEvent.setup()
  window.location.hash = '#/owner'
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeTruthy()
  await user.type(screen.getByLabelText('Email'), 'nobody@example.com')
  await user.type(screen.getByLabelText('Password'), 'whatever-123')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect((await screen.findByRole('alert')).textContent).toContain('do not match')
})
