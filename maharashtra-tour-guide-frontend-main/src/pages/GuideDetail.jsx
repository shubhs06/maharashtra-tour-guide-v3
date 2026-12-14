import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { api, errorMessage } from '../lib/api'
import { useApi } from '../lib/useApi'
import { usePageTitle } from '../lib/usePageTitle'
import { formatDate, formatINR, initials, plural } from '../lib/format'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import { ErrorState, EmptyState } from '../components/ui/States'
import { Pagination } from '../components/ui/Pagination'
import { Stars, StarsInline } from '../components/ui/Stars'
import { CardGrid, ItineraryCard } from '../components/cards'
import BookButton from '../components/BookButton'
import ConfirmDialog from '../components/ConfirmDialog'
import ReportButton from '../components/ReportButton'
import ReviewModal from '../components/ReviewModal'
import NotFound from './NotFound'

const REVIEWS_PER_PAGE = 5

function Reviews({ guide, onChanged }) {
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const count = guide.ratingCount
  // key = null while the guide has no reviews: no pointless request
  const { data, loading, error, reload } = useApi(count ? ['reviews', guide._id, page] : null, (s) => api.guides.reviews(guide._id, { page, limit: REVIEWS_PER_PAGE }, s))

  const changed = () => {
    setEditing(null)
    setDeleting(null)
    reload()
    onChanged() // the guide's average rating changes too
  }
  const confirmDelete = async () => {
    setBusy(true)
    setDeleteError('')
    try {
      await api.reviews.remove(deleting._id)
      setPage(1)
      changed()
    } catch (err) {
      setDeleteError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!count) return <EmptyState icon="💬" title="No reviews yet" message="Reviews appear after travellers complete a tour with this guide." />
  if (error) return <ErrorState message={error} onRetry={reload} />
  return (
    <div aria-busy={loading}>
      <ul className="space-y-4">
        {(data?.items || []).map((r) => {
          const mine = user?.id === r.tourist?._id
          return (
            <li key={r._id} className="rounded-xl border border-sand-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-teal-900">{r.tourist?.name || 'A traveller'}{mine && <Badge tone="teal" className="ml-2">You</Badge>}</span>
                <span className="text-xs text-teal-800/70">{formatDate(r.createdAt)}</span>
              </div>
              <StarsInline value={r.rating} />
              {r.comment && <p className="mt-1 text-teal-900/90">{r.comment}</p>}
              <div className="mt-2 flex gap-3">
                {mine ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => setEditing(r)}>Edit{' '}<span className="sr-only">your review</span></Button>
                    <Button size="sm" variant="ghost" onClick={() => { setDeleteError(''); setDeleting(r) }}>Delete{' '}<span className="sr-only">your review</span></Button>
                  </>
                ) : (
                  <ReportButton targetType="review" targetId={r._id} ownerId={r.tourist?._id} label="Report review" />
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {loading && !data && <Spinner label="Loading reviews" className="py-6" />}
      <Pagination page={page} total={data?.total ?? count} limit={REVIEWS_PER_PAGE} onChange={setPage} />
      {editing && <ReviewModal guide={guide} review={editing} onClose={() => setEditing(null)} onSaved={changed} />}
      {deleting && (
        <ConfirmDialog title="Delete your review?" confirmLabel="Delete review" cancelLabel="Keep it" busy={busy} error={deleteError} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
          message="Your review will be removed and the guide's rating will be updated. You will be able to write a new one for this tour." />
      )}
    </div>
  )
}

export default function GuideDetail() {
  const { id } = useParams()
  const { data: g, loading, error, status, reload } = useApi(['guide', id], (s) => api.guides.get(id, s))
  const itineraries = useApi(g ? ['guide-itineraries', g._id] : null, (s) => api.itineraries.list({ guide: g._id, limit: 6 }, s))
  usePageTitle(g?.name)

  if (loading && !g) return <Spinner label="Loading guide" className="py-24" />
  if (status === 404 || status === 400) return <NotFound title="Guide not found" message="This guide doesn't exist or is no longer available." back={{ label: 'Browse guides', to: '/guides' }} />
  if (error && !g) return <ErrorState message={error} onRetry={reload} />

  return (
    <>
      <div className="bg-gradient-to-br from-teal-900 to-teal-700 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-12 sm:flex-row sm:items-center">
          <span aria-hidden="true" className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-gradient-to-br from-saffron-400 to-saffron-700 text-3xl font-bold text-teal-950">{initials(g.name)}</span>
          <div>
            <nav aria-label="Breadcrumb" className="text-sm text-teal-100"><Link to="/guides" className="hover:underline">Guides</Link> <span aria-hidden="true">/</span> {g.name}</nav>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{g.name}</h1>
            <p className="mt-1 text-teal-100">📍 {g.location} · {g.speciality}</p>
            <Stars rating={g.ratingAverage} count={g.ratingCount} className="mt-2 text-white [&_span]:text-white" />
            <BookButton guide={g} itineraries={itineraries.data?.items} className="mt-4" />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-3">
        <div className="space-y-12 lg:col-span-2">
          <section>
            <h2 className="text-2xl font-bold text-teal-900">About</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-teal-900/90">{g.bio || `${g.name} hasn't written a bio yet.`}</p>
          </section>

          <section>
            <h2 className="mb-4 text-2xl font-bold text-teal-900">Itineraries by {g.name}</h2>
            {itineraries.loading ? <Spinner label="Loading itineraries" className="py-6" />
              : itineraries.data?.items.length ? <CardGrid>{itineraries.data.items.map((it) => <ItineraryCard key={it._id} itinerary={it} />)}</CardGrid>
              : <EmptyState icon="🗺️" title="No itineraries yet" message="This guide hasn't published an itinerary yet." />}
          </section>

          <section>
            <h2 className="mb-4 text-2xl font-bold text-teal-900">Reviews</h2>
            <Reviews guide={g} onChanged={reload} />
          </section>
        </div>

        <aside>
          <div className="rounded-2xl border border-sand-200 bg-white p-6 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-lg font-bold text-teal-900">At a glance</h2>
            <dl className="mt-4 space-y-4">
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Experience</dt><dd className="font-semibold text-teal-900">{g.experience > 0 ? plural(g.experience, 'year') : 'New guide'}</dd></div>
              <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Rate</dt><dd className="font-semibold text-teal-900">{g.pricePerDay > 0 ? `${formatINR(g.pricePerDay)} per day` : 'Ask the guide'}</dd></div>
              {g.languages?.length > 0 && (
                <div><dt className="text-xs font-semibold uppercase tracking-wide text-teal-800/70">Languages</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">{g.languages.map((l) => <Badge key={l} tone="neutral">{l}</Badge>)}</dd></div>
              )}
            </dl>
            <div className="mt-5 border-t border-sand-200 pt-4"><ReportButton targetType="guide" targetId={g._id} ownerId={g._id} label="Report this guide" /></div>
          </div>
        </aside>
      </div>
    </>
  )
}
