import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../lib/api'
import { useApi } from '../lib/useApi'
import { usePageTitle } from '../lib/usePageTitle'
import { bucketOf, canCancel, statusInfo } from '../lib/bookings'
import { formatDay } from '../lib/format'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { PageHeader, Container } from '../components/ui/PageHeader'
import { DataView, EmptyState, Skeleton } from '../components/ui/States'
import ConfirmDialog from '../components/ConfirmDialog'
import ReviewModal from '../components/ReviewModal'

const TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'closed', label: 'Cancelled & declined' },
]
const EMPTY_TEXT = {
  upcoming: { title: 'No upcoming tours', message: 'Find a guide or an itinerary and send your first request.', action: { label: 'Browse itineraries', to: '/itineraries' } },
  past: { title: 'No past tours yet', message: 'Completed tours show up here, where you can leave a review.' },
  closed: { title: 'Nothing here', message: 'Cancelled or declined requests will appear here.' },
}
const sorters = {
  upcoming: (a, b) => new Date(a.date) - new Date(b.date),
  past: (a, b) => new Date(b.date) - new Date(a.date),
  closed: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
}

function BookingCard({ booking: b, onCancel, onReview }) {
  const status = statusInfo(b)
  const tripName = b.itinerary?.title || b.itineraryTitle
  return (
    <li className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-800/70">{formatDay(b.date)}</p>
          <h3 className="text-xl font-bold text-teal-900">
            {b.guide ? <Link to={`/guides/${b.guide._id}`} className="hover:text-saffron-700">{b.guide.name}</Link> : 'A guide who is no longer available'}
          </h3>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <dl className="mt-3 space-y-1 text-sm text-teal-900/90">
        {tripName && (
          <div className="flex gap-2"><dt className="font-semibold">Itinerary:</dt>
            <dd>{b.itinerary?._id ? <Link to={`/itineraries/${b.itinerary._id}`} className="text-teal-700 underline hover:text-saffron-700">{tripName}</Link> : tripName}</dd></div>
        )}
        <div className="flex gap-2"><dt className="font-semibold">Meeting point:</dt><dd>{b.location}</dd></div>
        {b.message && <div className="flex gap-2"><dt className="font-semibold">Your message:</dt><dd>{b.message}</dd></div>}
      </dl>
      {(canCancel(b) || b.canReview || b.reviewed) && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-sand-200 pt-4">
          {b.canReview && <Button size="sm" onClick={() => onReview(b)}>★ Write a review</Button>}
          {b.reviewed && <Badge tone="teal">You reviewed this tour</Badge>}
          {canCancel(b) && <Button size="sm" variant="outline" onClick={() => onCancel(b)}>Cancel booking</Button>}
        </div>
      )}
    </li>
  )
}

export default function MyBookings() {
  usePageTitle('My bookings')
  const { data, loading, error, reload } = useApi(['my-bookings'], (signal) => api.bookings.mine(signal))
  const [chosenTab, setChosenTab] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const [reviewing, setReviewing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [cancelError, setCancelError] = useState('')

  const buckets = { upcoming: [], past: [], closed: [] }
  for (const b of data || []) buckets[bucketOf(b)].push(b)
  for (const id of Object.keys(buckets)) buckets[id].sort(sorters[id])
  // Open on "Upcoming", or on the first tab that has something if there is nothing upcoming
  const tab = chosenTab ?? (buckets.upcoming.length ? 'upcoming' : TABS.find((t) => buckets[t.id].length)?.id ?? 'upcoming')

  const confirmCancel = async () => {
    setBusy(true)
    setCancelError('')
    try {
      await api.bookings.cancel(cancelling._id)
      setCancelling(null)
      reload()
    } catch (err) {
      setCancelError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="My bookings" subtitle="Your tour requests, their status, and your reviews." />
      <Container>
        <h2 className="sr-only">Your bookings</h2>
        <DataView loading={loading} error={error} onRetry={reload} isEmpty={!data?.length}
          skeleton={<div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>}
          empty={<EmptyState icon="🎒" title="You haven't booked a tour yet" message="Pick a local guide or follow one of their itineraries, and your requests will show up here." action={{ label: 'Browse itineraries', to: '/itineraries' }} />}>
          <div role="tablist" aria-label="Booking status" className="mb-6 flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="bookings-panel" onClick={() => setChosenTab(t.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === t.id ? 'bg-teal-800 text-white' : 'bg-white text-teal-900 hover:bg-teal-50 border border-sand-300'}`}>
                {t.label} <span className="opacity-70">({buckets[t.id].length})</span>
              </button>
            ))}
          </div>
          <div role="tabpanel" id="bookings-panel" aria-labelledby={`tab-${tab}`}>
            {buckets[tab].length === 0 ? (
              <EmptyState icon="🗓️" {...EMPTY_TEXT[tab]} />
            ) : (
              <ul className="space-y-4">
                {buckets[tab].map((b) => (
                  <BookingCard key={b._id} booking={b} onCancel={(x) => { setCancelError(''); setCancelling(x) }} onReview={setReviewing} />
                ))}
              </ul>
            )}
          </div>
        </DataView>
      </Container>

      {cancelling && (
        <ConfirmDialog title="Cancel this booking?" confirmLabel="Yes, cancel it" busy={busy} error={cancelError} onClose={() => setCancelling(null)} onConfirm={confirmCancel}
          message={`Your request for ${formatDay(cancelling.date)} with ${cancelling.guide?.name ?? 'the guide'} will be cancelled. You can send a new request later.`} />
      )}
      {reviewing && (
        <ReviewModal guide={reviewing.guide} onClose={() => setReviewing(null)} onSaved={() => { setReviewing(null); reload() }} />
      )}
    </>
  )
}
