import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useFavorites } from '../context/useFavorites'

// Heart for a destination. Travellers can save it; visitors who are not logged in are sent to log in;
// guides and admins do not see it (they have no favourites).
export default function FavoriteButton({ destinationId, name, className = '' }) {
  const { user } = useAuth()
  const { enabled, isFavorite, toggle } = useFavorites()
  const location = useLocation()
  const [problem, setProblem] = useState('')
  const look = `grid h-10 w-10 place-items-center rounded-full bg-white/95 text-xl shadow transition hover:scale-110 ${className}`

  if (!user) {
    return (
      <Link to="/login" state={{ from: location.pathname }} aria-label={`Log in to save ${name}`} className={look}>
        <span aria-hidden="true">🤍</span>
      </Link>
    )
  }
  if (!enabled) return null

  const saved = isFavorite(destinationId)
  const onClick = async () => {
    setProblem('')
    try {
      await toggle(destinationId)
    } catch {
      setProblem(`Could not update your favourites. Please try again.`)
    }
  }
  return (
    <>
      <button type="button" onClick={onClick} aria-pressed={saved} aria-label={saved ? `Remove ${name} from favourites` : `Save ${name} to favourites`} className={look}>
        <span aria-hidden="true">{saved ? '❤️' : '🤍'}</span>
      </button>
      <span role="status" className="sr-only">{problem}</span>
    </>
  )
}
