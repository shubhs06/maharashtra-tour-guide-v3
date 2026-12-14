import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../../lib/format'
import { ErrorState, Skeleton } from '../../components/ui/States'
import AdminTitle from '../../components/admin/AdminTitle'

function Tile({ to, icon, value, label, hint, alert = false }) {
  return (
    <Link to={to} className={`block rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${alert ? 'border-saffron-400 bg-saffron-50' : 'border-sand-200 bg-white'}`}>
      <div className="text-3xl" aria-hidden="true">{icon}</div>
      <p className="mt-2 text-4xl font-bold text-teal-900">{value}</p>
      <p className="font-semibold text-teal-900">{label}</p>
      {hint && <p className="mt-1 text-sm text-teal-800/70">{hint}</p>}
    </Link>
  )
}

function Panel({ title, children }) {
  return (
    <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-teal-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

export default function AdminDashboard() {
  usePageTitle('Admin overview')
  const { data: s, loading, error, reload } = useApi(['admin-stats'], (signal) => api.admin.stats(signal))

  if (loading && !s) return <div role="status" aria-label="Loading" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
  if (error && !s) return <ErrorState message={error} onRetry={reload} />

  const categories = Object.entries(s.destinations.byCategory).sort((a, b) => b[1] - a[1])
  const topCount = categories[0]?.[1] || 1
  const open = s.reports.open

  return (
    <>
      <AdminTitle title="Overview" subtitle="What needs your attention, and how the platform is doing." />
      <h2 className="sr-only">Needs attention</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Tile to="/admin/reports" icon="🚩" value={open} label={open === 1 ? 'open report' : 'open reports'} alert={open > 0}
          hint={open ? `${s.reports.openFromUsers} from users, ${s.reports.openFromAi} from AI` : 'Nothing waiting'} />
        <Tile to="/admin/itineraries?hidden=true" icon="🙈" value={s.itineraries.hidden} label="hidden itineraries" hint={`${s.itineraries.published} published, ${s.itineraries.draft} drafts`} />
        <Tile to="/admin/users?status=inactive" icon="🚫" value={s.users.inactive} label="deactivated users" hint={`${s.users.total} users in total`} />
        <Tile to="/admin/bookings?status=pending" icon="📬" value={s.bookings.pending} label="pending bookings" hint={`${s.bookings.last30Days} requests in the last 30 days`} />
      </div>

      <h2 className="sr-only">Platform numbers</h2>
      <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Panel title="People">
          <dl className="space-y-2 text-sm">
            {[['Travellers', s.users.tourists], ['Guides', s.users.guides], ['Admins', s.users.admins], ['Joined in the last 7 days', s.users.newLast7Days], ['Joined in the last 30 days', s.users.newLast30Days]].map(([k, v]) => (
              <div key={k} className="flex justify-between"><dt className="text-teal-800/80">{k}</dt><dd className="font-bold text-teal-900">{v}</dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title="Bookings">
          <dl className="space-y-2 text-sm">
            {[['Pending', s.bookings.pending], ['Accepted', s.bookings.accepted], ['Declined', s.bookings.rejected], ['Cancelled', s.bookings.cancelled], ['All time', s.bookings.total]].map(([k, v]) => (
              <div key={k} className="flex justify-between"><dt className="text-teal-800/80">{k}</dt><dd className="font-bold text-teal-900">{v}</dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title="Content">
          <dl className="space-y-2 text-sm">
            {[['Destinations visible', s.destinations.active], ['Destinations hidden', s.destinations.hidden], ['Featured', s.destinations.featured], ['Reviews', s.reviews.total], ['Average rating', s.reviews.total ? s.reviews.averageRating.toFixed(1) : '-']].map(([k, v]) => (
              <div key={k} className="flex justify-between"><dt className="text-teal-800/80">{k}</dt><dd className="font-bold text-teal-900">{v}</dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title="Busiest guides">
          {s.topGuides.length === 0 ? <p className="text-sm text-teal-800/70">No accepted bookings yet.</p> : (
            <ol className="space-y-2 text-sm">
              {s.topGuides.map((g) => (
                <li key={g._id} className="flex justify-between gap-3"><Link to={`/guides/${g._id}`} className="font-semibold text-teal-700 hover:text-saffron-700">{g.name}</Link><span className="text-teal-800/80">{g.acceptedBookings} accepted</span></li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Most saved destinations">
          {s.mostSavedDestinations.length === 0 ? <p className="text-sm text-teal-800/70">Nothing saved yet.</p> : (
            <ol className="space-y-2 text-sm">
              {s.mostSavedDestinations.map((d) => (
                <li key={d._id} className="flex justify-between gap-3"><Link to={`/destinations/${d.slug}`} className="font-semibold text-teal-700 hover:text-saffron-700">{d.name}</Link><span className="text-teal-800/80">{d.saves} saves</span></li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Destinations by category">
          {categories.length === 0 ? <p className="text-sm text-teal-800/70">No destinations yet.</p> : (
            <ul className="space-y-2 text-sm">
              {categories.map(([cat, n]) => (
                <li key={cat}>
                  <div className="flex justify-between"><span><span aria-hidden="true">{CATEGORY_ICONS[cat]} </span>{CATEGORY_LABELS[cat] || cat}</span><span className="font-bold text-teal-900">{n}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-sand-200" aria-hidden="true"><div className="h-full bg-saffron-500" style={{ width: `${(n / topCount) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
