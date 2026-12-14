import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { requestBucket, requestStatus } from '../../lib/requests'
import { formatDay } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert } from '../../components/ui/Field'
import { PageHeader, Container } from '../../components/ui/PageHeader'
import { DataView, EmptyState, Skeleton } from '../../components/ui/States'
import ConfirmDialog from '../../components/ConfirmDialog'

const TABS = [
  { id: 'pending', label: 'Needs your answer' },
  { id: 'upcoming', label: 'Upcoming tours' },
  { id: 'history', label: 'History' },
]
const EMPTY = {
  pending: { icon: '📬', title: 'No requests waiting', message: 'New booking requests from travellers will appear here.' },
  upcoming: { icon: '🗓️', title: 'No confirmed tours coming up', message: 'Accepted requests show up here until the tour date.' },
  history: { icon: '📚', title: 'Nothing here yet', message: 'Completed, declined and cancelled requests are kept here.' },
}
const byDateAsc = (a, b) => new Date(a.date) - new Date(b.date)
const sorters = { pending: byDateAsc, upcoming: byDateAsc, history: (a, b) => new Date(b.date) - new Date(a.date) }

function RequestCard({ booking: b, busy, onAccept, onDecline }) {
  const status = requestStatus(b)
  const bucket = requestBucket(b)
  const tripName = b.itinerary?.title || b.itineraryTitle
  return (
    <li className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-800/70">{formatDay(b.date)}</p>
          <h3 className="text-xl font-bold text-teal-900">{b.tourist?.name || 'A traveller'}</h3>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <dl className="mt-3 space-y-1 text-sm text-teal-900/90">
        {tripName && (
          <div className="flex gap-2"><dt className="font-semibold">Itinerary:</dt>
            <dd>{b.itinerary?._id ? <Link to={`/itineraries/${b.itinerary._id}`} className="text-teal-700 underline hover:text-saffron-700">{tripName}</Link> : tripName}</dd></div>
        )}
        <div className="flex gap-2"><dt className="font-semibold">Meeting point:</dt><dd>{b.location}</dd></div>
        {b.message && <div className="flex gap-2"><dt className="font-semibold">Message:</dt><dd>{b.message}</dd></div>}
        {bucket !== 'history' && b.tourist?.email && (
          <div className="flex gap-2"><dt className="font-semibold">Contact:</dt><dd><a className="text-teal-700 underline hover:text-saffron-700" href={`mailto:${b.tourist.email}`}>{b.tourist.email}</a></dd></div>
        )}
      </dl>
      {bucket === 'pending' && (
        <div className="mt-4 flex flex-wrap gap-3 border-t border-sand-200 pt-4">
          <Button size="sm" loading={busy} onClick={() => onAccept(b)}>Accept{' '}<span className="sr-only">request from {b.tourist?.name}</span></Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onDecline(b)}>Decline{' '}<span className="sr-only">request from {b.tourist?.name}</span></Button>
        </div>
      )}
    </li>
  )
}

export default function GuideRequests() {
  usePageTitle('Booking requests')
  const { data, loading, error, reload } = useApi(['guide-requests'], (signal) => api.bookings.requests(signal))
  const [chosenTab, setChosenTab] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [declining, setDeclining] = useState(null)
  const [notice, setNotice] = useState(null) // { tone, text }

  const buckets = { pending: [], upcoming: [], history: [] }
  for (const b of data || []) buckets[requestBucket(b)].push(b)
  for (const id of Object.keys(buckets)) buckets[id].sort(sorters[id])
  const tab = chosenTab ?? (buckets.pending.length ? 'pending' : buckets.upcoming.length ? 'upcoming' : buckets.history.length ? 'history' : 'pending')

  const answer = async (booking, status) => {
    setBusyId(booking._id)
    setNotice(null)
    try {
      await api.bookings.setStatus(booking._id, status)
      setNotice({ tone: 'success', text: status === 'accepted' ? `You accepted ${booking.tourist?.name}'s request. They can see it in My bookings.` : `You declined ${booking.tourist?.name}'s request.` })
    } catch (err) {
      // e.g. the traveller cancelled while you were looking at it: say so, and refresh the list
      setNotice({ tone: 'error', text: errorMessage(err) })
    } finally {
      setBusyId(null)
      setDeclining(null)
      reload()
    }
  }

  return (
    <>
      <PageHeader title="Booking requests" subtitle="Travellers who want to tour with you. Answer pending requests so they can plan." />
      <Container>
        <h2 className="sr-only">Your requests</h2>
        {notice && <div className="mb-6"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
        <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.length}
          skeleton={<div role="status" aria-label="Loading" className="space-y-4"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>}
          empty={<EmptyState icon="📭" title="No requests yet" message="When a traveller asks to book you, it will appear here. Publishing itineraries is the best way to get noticed." action={{ label: 'Create an itinerary', to: '/guide/itineraries/new' }} />}>
          <div role="tablist" aria-label="Request status" className="mb-6 flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button key={t.id} role="tab" id={`rtab-${t.id}`} aria-selected={tab === t.id} aria-controls="requests-panel" onClick={() => setChosenTab(t.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === t.id ? 'bg-teal-800 text-white' : 'border border-sand-300 bg-white text-teal-900 hover:bg-teal-50'}`}>
                {t.label} <span className="opacity-70">({buckets[t.id].length})</span>
              </button>
            ))}
          </div>
          <div role="tabpanel" id="requests-panel" aria-labelledby={`rtab-${tab}`}>
            {buckets[tab].length === 0 ? <EmptyState {...EMPTY[tab]} /> : (
              <ul className="space-y-4">
                {buckets[tab].map((b) => (
                  <RequestCard key={b._id} booking={b} busy={busyId === b._id} onAccept={(x) => answer(x, 'accepted')} onDecline={setDeclining} />
                ))}
              </ul>
            )}
          </div>
        </DataView>
      </Container>

      {declining && (
        <ConfirmDialog title="Decline this request?" confirmLabel="Yes, decline" cancelLabel="Go back" busy={busyId === declining._id} onClose={() => setDeclining(null)} onConfirm={() => answer(declining, 'rejected')}
          message={`${declining.tourist?.name} will be told you can't take them on ${formatDay(declining.date)}. This can't be undone.`} />
      )}
    </>
  )
}
