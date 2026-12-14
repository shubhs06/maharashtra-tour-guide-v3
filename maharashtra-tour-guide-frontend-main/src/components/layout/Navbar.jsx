import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { ButtonLink, Button } from '../ui/Button'
import { Badge } from '../ui/Badge'

const PUBLIC_LINKS = [
  { to: '/destinations', label: 'Destinations' },
  { to: '/guides', label: 'Guides' },
  { to: '/itineraries', label: 'Itineraries' },
]
// Role-specific links are added here as those dashboards are built
const ROLE_LINKS = {
  tourist: [
    { to: '/my-bookings', label: 'My bookings' },
    { to: '/favorites', label: 'Favourites' },
  ],
  guide: [
    { to: '/guide', label: 'Dashboard', end: true },
    { to: '/guide/requests', label: 'Requests' },
    { to: '/guide/itineraries', label: 'My itineraries' },
    { to: '/guide/profile', label: 'Profile' },
  ],
  admin: [{ to: '/admin', label: 'Admin' }],
}

const linkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? 'bg-saffron-100 text-saffron-900' : 'text-teal-900 hover:bg-teal-50'}`

export default function Navbar() {
  const { user, status, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const close = () => setOpen(false)
  const links = [...PUBLIC_LINKS, ...(user ? ROLE_LINKS[user.role] || [] : [])]

  const handleLogout = () => {
    logout()
    close()
    navigate('/')
  }

  return (
    <header className="sticky top-0 z-40 border-b border-sand-200 bg-sand-50/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" onClick={close} className="flex items-center gap-2 font-display text-lg font-bold text-teal-900">
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-saffron-500 text-lg">🏰</span>
          <span className="leading-tight">Maharashtra<br className="sm:hidden" /> Tour Guide</span>
        </Link>

        <button className="rounded-lg p-2 text-teal-900 hover:bg-teal-50 lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span aria-hidden="true" className="text-2xl">{open ? '✕' : '☰'}</span>
        </button>

        <div className={`${open ? 'flex' : 'hidden'} absolute left-0 right-0 top-full flex-col gap-1 border-b border-sand-200 bg-sand-50 p-4 lg:static lg:flex lg:flex-row lg:items-center lg:gap-1 lg:border-0 lg:bg-transparent lg:p-0`}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass} onClick={close}>{l.label}</NavLink>
          ))}
          <div className="mt-2 flex flex-col gap-2 lg:ml-3 lg:mt-0 lg:flex-row lg:items-center">
            {status === 'loading' ? null : user ? (
              <>
                <span className="flex items-center gap-2 px-1 text-sm font-semibold text-teal-900">
                  {user.name}
                  <Badge tone="saffron" className="capitalize">{user.role}</Badge>
                </span>
                <Button variant="outline" size="sm" onClick={handleLogout}>Log out</Button>
              </>
            ) : (
              <>
                <ButtonLink to="/login" variant="ghost" size="sm" onClick={close}>Log in</ButtonLink>
                <ButtonLink to="/register" size="sm" onClick={close}>Sign up</ButtonLink>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  )
}
