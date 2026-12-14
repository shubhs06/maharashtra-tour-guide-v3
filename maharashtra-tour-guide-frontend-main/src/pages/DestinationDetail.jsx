import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { usePageTitle } from '../lib/usePageTitle'
import { CATEGORY_GRADIENTS, CATEGORY_ICONS, CATEGORY_LABELS, DEFAULT_GRADIENT, formatINR, mapsLink, seasonText } from '../lib/format'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import { ErrorState } from '../components/ui/States'
import { Gallery } from '../components/MediaGallery'
import FavoriteButton from '../components/FavoriteButton'
import { CardGrid, ItineraryCard } from '../components/cards'
import NotFound from './NotFound'

function Fact({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">{label}</dt>
      <dd className="mt-0.5 font-semibold text-teal-900">{value || <span className="font-normal text-teal-800/60">Not listed</span>}</dd>
    </div>
  )
}

export default function DestinationDetail() {
  const { slug } = useParams()
  const { data: d, loading, error, status, reload } = useApi(['destination', slug], (s) => api.destinations.get(slug, s))
  const related = useApi(d ? ['destination-itineraries', d._id] : null, (s) => api.itineraries.list({ destination: d._id, limit: 3 }, s))
  usePageTitle(d?.name)

  if (loading) return <Spinner label="Loading destination" className="py-24" />
  if (status === 404) return <NotFound title="Destination not found" message="This destination doesn't exist or is no longer available." back={{ label: 'Browse destinations', to: '/destinations' }} />
  if (error) return <ErrorState message={error} onRetry={reload} />

  const map = mapsLink(d.lat, d.lng)
  const images = (d.images || []).map((url) => ({ url, type: 'image', caption: '' }))

  return (
    <>
      <div className={`bg-gradient-to-br ${CATEGORY_GRADIENTS[d.category] || DEFAULT_GRADIENT} text-white`}>
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <nav aria-label="Breadcrumb" className="text-sm text-white/80">
            <Link to="/destinations" className="hover:underline">Destinations</Link> <span aria-hidden="true">/</span> {d.name}
          </nav>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone="saffron">{CATEGORY_ICONS[d.category]} {CATEGORY_LABELS[d.category] || d.category}</Badge>
            {d.isFeatured && <Badge tone="teal">★ Featured</Badge>}
          </div>
          <div className="mt-3 flex items-center gap-4">
            <h1 className="text-4xl font-bold sm:text-5xl">{d.name}</h1>
            <FavoriteButton destinationId={d._id} name={d.name} />
          </div>
          <p className="mt-2 text-lg text-white/90">{d.district} · {d.region}</p>
          <p className="mt-4 max-w-2xl text-white/90">{d.shortDescription}</p>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-3">
        <div className="space-y-10 lg:col-span-2">
          {images.length > 0 && <Gallery media={images} />}
          <section>
            <h2 className="text-2xl font-bold text-teal-900">About {d.name}</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-teal-900/90">{d.description}</p>
          </section>
          {d.tips?.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-teal-900">Travel tips</h2>
              <ul className="mt-3 space-y-2">
                {d.tips.map((t) => (
                  <li key={t} className="flex gap-3 rounded-lg bg-saffron-50 p-3 text-teal-900"><span aria-hidden="true">💡</span><span>{t}</span></li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside>
          <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-lg font-bold text-teal-900">Quick facts</h2>
            <dl className="mt-4 space-y-4">
              <Fact label="Best time to visit" value={seasonText(d.bestSeason)} />
              <Fact label="Entry fee" value={formatINR(d.entryFee)} />
              <Fact label="Timings" value={d.timings} />
              <Fact label="Region" value={d.region} />
            </dl>
            {map && (
              <a href={map} target="_blank" rel="noopener noreferrer" className="mt-6 block rounded-lg bg-teal-800 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-teal-700">
                📍 Open in Google Maps{' '}<span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
          </div>
        </aside>
      </div>

      {related.data?.items.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-6">
          <h2 className="mb-5 text-2xl font-bold text-teal-900">Itineraries that include {d.name}</h2>
          <CardGrid>{related.data.items.map((it) => <ItineraryCard key={it._id} itinerary={it} />)}</CardGrid>
          {related.data.total > 3 && <p className="mt-4"><Link className="font-semibold text-teal-700 hover:text-saffron-700" to="/itineraries">Browse all itineraries →</Link></p>}
        </section>
      )}
    </>
  )
}
