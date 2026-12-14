import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="mt-16 bg-teal-950 text-teal-100">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="font-display text-lg font-bold text-white">Maharashtra Tour Guide</p>
          <p className="mt-2 text-sm text-teal-200/80">Explore forts, beaches, temples and hidden gems with guides who know the land.</p>
        </div>
        <div>
          <p className="font-semibold text-white">Explore</p>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link className="hover:text-saffron-300" to="/destinations">Destinations</Link></li>
            <li><Link className="hover:text-saffron-300" to="/guides">Local guides</Link></li>
            <li><Link className="hover:text-saffron-300" to="/itineraries">Itineraries</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-white">Are you a local guide?</p>
          <p className="mt-2 text-sm text-teal-200/80">Share your itineraries and meet travellers.</p>
          <Link to="/register" className="mt-3 inline-block rounded-lg bg-saffron-500 px-4 py-2 text-sm font-semibold text-teal-950 hover:bg-saffron-400">Join as a guide</Link>
        </div>
      </div>
      <div className="border-t border-teal-800 py-4 text-center text-xs text-teal-200/70">© {new Date().getFullYear()} Maharashtra Tour Guide</div>
    </footer>
  )
}
