import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="container container--narrow page">
      <div className="empty">
        <h1>Page not found</h1>
        <p>That page doesn't exist. Let's get you back on the path.</p>
        <Link to="/" className="button button--primary">Back to the home page</Link>
      </div>
    </div>
  )
}
