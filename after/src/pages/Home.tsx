import { Link } from 'react-router-dom'
import PawIcon from '../components/PawIcon'
import { homePathFor, useAuth } from '../lib/auth'

const steps = [
  {
    title: 'Create your account',
    text: 'Sign up with your name and email. It takes less than a minute.',
  },
  {
    title: 'Pick a date and time',
    text: "Tell us your dog's name, when you'd like the walk, and anything we should know.",
  },
  {
    title: 'Keep track in one place',
    text: 'See every walk you have booked and which ones are already done.',
  },
]

export default function Home() {
  const { user } = useAuth()

  const primary = !user
    ? { to: '/signup', label: 'Book a walk' }
    : user.role === 'owner'
      ? { to: '/owner', label: 'See all bookings' }
      : { to: '/book', label: 'Book a walk' }

  return (
    <>
      <section className="hero">
        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="eyebrow">Dog walking</p>
            <h1>Happy dogs, easy bookings.</h1>
            <p className="lead">
              Book a walk for your dog in a few taps, add any notes for the walker, and check on your bookings whenever
              you like.
            </p>
            <div className="hero__actions">
              <Link to={primary.to} className="button button--primary button--large">{primary.label}</Link>
              {!user && <Link to="/login" className="button button--secondary button--large">Log in</Link>}
              {user?.role === 'customer' && (
                <Link to={homePathFor(user)} className="button button--secondary button--large">My bookings</Link>
              )}
            </div>
          </div>

          <div className="hero__art" aria-hidden="true">
            <PawIcon className="hero__paw hero__paw--one" />
            <PawIcon className="hero__paw hero__paw--two" />
            <PawIcon className="hero__paw hero__paw--three" />
            <div className="ticket">
              <p className="ticket__label">Example booking</p>
              <p className="ticket__dog">Biscuit</p>
              <dl className="ticket__rows">
                <div><dt>Date</dt><dd>Saturday</dd></div>
                <div><dt>Time</dt><dd>9:00 AM</dd></div>
                <div><dt>Notes</dt><dd>Loves the park, shy with big dogs</dd></div>
              </dl>
              <span className="badge badge--booked">Booked</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="how-it-works">
        <div className="container">
          <h2 id="how-it-works">How it works</h2>
          <ol className="steps">
            {steps.map((step, index) => (
              <li key={step.title} className="step">
                <span className="step__number">{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {!user && (
        <section className="section section--tight">
          <div className="container">
            <div className="cta">
              <div>
                <h2>Ready when you are</h2>
                <p>Create an account and book your first walk.</p>
              </div>
              <Link to="/signup" className="button button--light button--large">Sign up</Link>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
