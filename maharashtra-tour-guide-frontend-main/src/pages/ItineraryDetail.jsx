import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { usePageTitle } from '../lib/usePageTitle'
import { STOP_TYPES, formatINR, initials, plural, seasonText } from '../lib/format'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import { ErrorState } from '../components/ui/States'
import { Stars } from '../components/ui/Stars'
import { Gallery, MediaStrip } from '../components/MediaGallery'
import BookButton from '../components/BookButton'
import ReportButton from '../components/ReportButton'
import NotFound from './NotFound'

function Stop({ stop }) {
  const type = STOP_TYPES[stop.type] || STOP_TYPES.place
  const price = formatINR(stop.priceEstimate, { zeroLabel: 'Free' })
  const priceNote = stop.type === 'hotel' ? ' / night' : stop.priceEstimate > 0 ? ' / person' : ''
  return (
    <li className="relative rounded-xl border border-sand-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={stop.type === 'hotel' ? 'teal' : stop.type === 'food' ? 'saffron' : 'neutral'}><span aria-hidden="true">{type.icon}</span> {type.label}</Badge>
        {stop.time && <span className="text-sm font-semibold text-teal-800">{stop.time}</span>}
      </div>
      <h4 className="mt-1.5 text-lg font-bold text-teal-900">{stop.name}</h4>
      {stop.address && <p className="text-sm text-teal-800/70">📍 {stop.address}</p>}
      {stop.description && <p className="mt-1.5 text-teal-900/90">{stop.description}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {price && <span className="font-semibold text-teal-900">{price}{stop.priceEstimate > 0 && <span className="font-normal text-teal-800/70">{priceNote}</span>}</span>}
        {stop.destination?.slug && <Link to={`/destinations/${stop.destination.slug}`} className="font-semibold text-teal-700 hover:text-saffron-700">View {stop.destination.name} →</Link>}
      </div>
      <MediaStrip media={stop.media} />
    </li>
  )
}

export default function ItineraryDetail() {
  const { id } = useParams()
  const { data: it, loading, error, status, reload } = useApi(['itinerary', id], (s) => api.itineraries.get(id, s))
  usePageTitle(it?.title)

  if (loading) return <Spinner label="Loading itinerary" className="py-24" />
  if (status === 404 || status === 400) return <NotFound title="Itinerary not found" message="This itinerary doesn't exist or is no longer available." back={{ label: 'Browse itineraries', to: '/itineraries' }} />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const guide = it.guide
  const bookable = it.status === 'published' && !it.hiddenByAdmin   // drafts and hidden plans cannot be booked or reported

  return (
    <>
      <div className="bg-gradient-to-br from-teal-900 to-teal-700 text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="text-sm text-teal-100"><Link to="/itineraries" className="hover:underline">Itineraries</Link> <span aria-hidden="true">/</span> {it.title}</nav>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="saffron">{plural(it.durationDays, 'day')}</Badge>
            {it.status === 'draft' && <Badge tone="red">Draft: only you can see this</Badge>}
            {it.hiddenByAdmin && <Badge tone="red">Hidden by an admin</Badge>}
          </div>
          <h1 className="mt-3 text-3xl font-bold sm:text-5xl">{it.title}</h1>
          {it.summary && <p className="mt-3 max-w-2xl text-lg text-teal-100">{it.summary}</p>}
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-3">
        <div className="space-y-10 lg:col-span-2">
          <Gallery media={it.media} />

          {it.description && (
            <section>
              <h2 className="text-2xl font-bold text-teal-900">Overview</h2>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-teal-900/90">{it.description}</p>
            </section>
          )}

          <section aria-label="Day by day plan">
            <h2 className="text-2xl font-bold text-teal-900">The plan</h2>
            {it.days.length === 0 ? (
              <p className="mt-3 text-teal-800/80">The guide hasn't added any days yet.</p>
            ) : (
              <ol className="mt-5 space-y-8">
                {it.days.map((day, i) => (
                  <li key={day._id || i}>
                    <h3 className="flex items-baseline gap-3 text-xl font-bold text-teal-900">
                      <span className="rounded-lg bg-saffron-500 px-2.5 py-0.5 text-base text-teal-950">Day {i + 1}</span>
                      {day.title}
                    </h3>
                    {day.notes && <p className="mt-2 text-teal-800/90">{day.notes}</p>}
                    <ul className="mt-4 space-y-3 border-l-4 border-saffron-200 pl-4">
                      {day.stops.map((stop, j) => <Stop key={stop._id || j} stop={stop} />)}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-lg font-bold text-teal-900">Trip details</h2>
            <dl className="mt-4 space-y-4">
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Length</dt><dd className="font-semibold text-teal-900">{plural(it.durationDays, 'day')}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Price</dt><dd className="font-semibold text-teal-900">{it.pricePerPerson != null ? `${formatINR(it.pricePerPerson)} per person` : 'Ask the guide'}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Best season</dt><dd className="font-semibold text-teal-900">{seasonText(it.bestSeason) || 'Any time'}</dd></div>
            </dl>
            {guide && bookable && (
              <BookButton guide={guide} itineraryId={it._id} itineraries={[{ _id: it._id, title: it.title, durationDays: it.durationDays }]} label="Book this itinerary" className="mt-6 w-full" />
            )}
            {guide && (
              <div className="mt-6 border-t border-sand-200 pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Your guide</p>
                <Link to={`/guides/${guide._id}`} className="mt-2 flex items-center gap-3 rounded-lg p-1 hover:bg-teal-50">
                  <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-700 to-saffron-500 font-bold text-white">{initials(guide.name)}</span>
                  <span>
                    <span className="block font-bold text-teal-900">{guide.name}</span>
                    <span className="block text-sm text-teal-800/70">📍 {guide.location}</span>
                    <Stars rating={guide.ratingAverage} count={guide.ratingCount} />
                  </span>
                </Link>
              </div>
            )}
            {bookable && guide && <div className="mt-5 border-t border-sand-200 pt-4"><ReportButton targetType="itinerary" targetId={it._id} ownerId={guide._id} label="Report this itinerary" /></div>}
          </div>
        </aside>
      </div>
    </>
  )
}
