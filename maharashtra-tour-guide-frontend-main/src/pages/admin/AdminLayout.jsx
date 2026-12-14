import { NavLink, Outlet } from 'react-router-dom'

const SECTIONS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/destinations', label: 'Destinations' },
  { to: '/admin/itineraries', label: 'Itineraries' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/bookings', label: 'Bookings' },
  { to: '/admin/ai', label: 'AI flagging' },
]

const tab = ({ isActive }) =>
  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${isActive ? 'bg-saffron-500 text-teal-950' : 'text-teal-100 hover:bg-teal-800'}`

// Shared frame for every admin screen: a section menu that scrolls sideways on small screens.
export default function AdminLayout() {
  return (
    <>
      <div className="bg-teal-950">
        <nav aria-label="Admin sections" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2">
          {SECTIONS.map((s) => <NavLink key={s.to} to={s.to} end={s.end} className={tab}>{s.label}</NavLink>)}
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </div>
    </>
  )
}
