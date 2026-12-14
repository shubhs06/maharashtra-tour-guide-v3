import { Link } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { api } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { requestBucket } from '../../lib/requests'
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader, Container } from '../../components/ui/PageHeader'
import { Skeleton } from '../../components/ui/States'

function Tile({ to, icon, value, label, hint, tone = 'default' }) {
  return (
    <Link to={to} className={`block rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${tone === 'alert' ? 'border-saffron-400 bg-saffron-50' : 'border-sand-200 bg-white'}`}>
      <div className="text-3xl" aria-hidden="true">{icon}</div>
      <p className="mt-2 text-4xl font-bold text-teal-900">{value}</p>
      <p className="font-semibold text-teal-900">{label}</p>
      {hint && <p className="mt-1 text-sm text-teal-800/70">{hint}</p>}
    </Link>
  )
}

export default function GuideDashboard() {
  usePageTitle('Guide dashboard')
  const { user } = useAuth()
  const requests = useApi(['dash-requests'], (s) => api.bookings.requests(s))
  const itineraries = useApi(['dash-itineraries'], (s) => api.myItineraries.list(s))
  const me = useApi(['dash-me'], (s) => api.auth.me(s))

  const loading = requests.loading || itineraries.loading || me.loading
  const failed = requests.error || itineraries.error || me.error
  const reqs = requests.data || []
  const mine = itineraries.data || []
  const pending = reqs.filter((b) => requestBucket(b) === 'pending').length
  const upcoming = reqs.filter((b) => requestBucket(b) === 'upcoming').length
  const published = mine.filter((i) => i.status === 'published' && !i.hiddenByAdmin).length
  const drafts = mine.filter((i) => i.status === 'draft').length
  const hidden = mine.filter((i) => i.hiddenByAdmin).length

  return (
    <>
      <PageHeader title={`Welcome, ${user?.name?.split(' ')[0] ?? 'guide'}`} subtitle="Your bookings, itineraries and profile in one place." />
      <Container>
        <h2 className="sr-only">Overview</h2>
        {loading ? (
          <div role="status" aria-label="Loading" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
        ) : (
          <>
            {failed && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900">Some numbers could not be loaded: {failed}</p>}
            {hidden > 0 && (
              <p role="note" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-900">
                <span className="font-semibold">{hidden === 1 ? 'One of your itineraries has' : `${hidden} of your itineraries have`} been hidden by an admin.</span>{' '}
                <Link to="/guide/itineraries" className="underline">See why and fix it</Link>
              </p>
            )}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Tile to="/guide/requests" icon="📬" value={pending} label={pending === 1 ? 'request needs your answer' : 'requests need your answer'} hint={pending ? 'Travellers are waiting' : 'You are all caught up'} tone={pending ? 'alert' : 'default'} />
              <Tile to="/guide/requests" icon="🗓️" value={upcoming} label={upcoming === 1 ? 'confirmed upcoming tour' : 'confirmed upcoming tours'} />
              <Tile to="/guide/itineraries" icon="🗺️" value={published} label={published === 1 ? 'published itinerary' : 'published itineraries'} hint={drafts ? `${drafts} draft${drafts === 1 ? '' : 's'} not yet published` : undefined} />
              <Tile to="/guide/profile" icon="⭐" value={me.data?.ratingCount ? me.data.ratingAverage.toFixed(1) : '–'} label="your rating" hint={me.data?.ratingCount ? `from ${me.data.ratingCount} review${me.data.ratingCount === 1 ? '' : 's'}` : 'No reviews yet'} />
            </div>
            {mine.length === 0 && (
              <div className="mt-8 rounded-2xl bg-teal-900 p-6 text-white">
                <h3 className="text-xl font-bold">Create your first itinerary</h3>
                <p className="mt-1 text-teal-100">Itineraries are how travellers find and trust you. Add a few places, where to eat and stay, and some photos.</p>
                <ButtonLink to="/guide/itineraries/new" className="mt-4">Start an itinerary</ButtonLink>
              </div>
            )}
          </>
        )}
      </Container>
    </>
  )
}
