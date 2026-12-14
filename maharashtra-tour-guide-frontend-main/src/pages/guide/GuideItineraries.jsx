import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatINR, plural } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Alert } from '../../components/ui/Field'
import { PageHeader, Container } from '../../components/ui/PageHeader'
import { DataView, EmptyState } from '../../components/ui/States'
import ConfirmDialog from '../../components/ConfirmDialog'
import CoverImage from '../../components/CoverImage'
import { DEFAULT_GRADIENT } from '../../lib/format'

function Row({ it, busy, onToggle, onDelete }) {
  const cover = it.media?.[0]
  const published = it.status === 'published'
  return (
    <li className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-sm">
      <div className="flex flex-col sm:flex-row">
        <CoverImage src={cover?.type === 'image' ? cover.url : null} video={cover?.type === 'video'} alt="" gradient={DEFAULT_GRADIENT} icon="🗺️" className="h-36 sm:h-auto sm:w-48 sm:shrink-0" width={400} />
        <div className="flex-1 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={published ? 'green' : 'neutral'}>{published ? 'Published' : 'Draft'}</Badge>
            {it.hiddenByAdmin && <Badge tone="red">Hidden by an admin</Badge>}
            <span className="text-sm text-teal-800/70">{plural(it.durationDays, 'day')}{it.pricePerPerson != null && ` · ${formatINR(it.pricePerPerson)} per person`}</span>
          </div>
          <h3 className="mt-1 text-xl font-bold text-teal-900">{it.title}</h3>
          {it.summary && <p className="mt-1 line-clamp-2 text-sm text-teal-900/80">{it.summary}</p>}
          {it.hiddenByAdmin && (
            <div className="mt-3"><Alert role="note">
              <p className="font-semibold">An admin has hidden this itinerary, so travellers can't see it or book it.</p>
              {it.moderationReason && <p className="mt-1">Reason: {it.moderationReason}</p>}
              <p className="mt-1">You can edit it to fix the problem. Only an admin can make it visible again.</p>
            </Alert></div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink to={`/guide/itineraries/${it._id}/edit`} size="sm">Edit{' '}<span className="sr-only">{it.title}</span></ButtonLink>
            <ButtonLink to={`/itineraries/${it._id}`} size="sm" variant="outline">Preview{' '}<span className="sr-only">{it.title}</span></ButtonLink>
            <Button size="sm" variant="outline" loading={busy} onClick={() => onToggle(it)}>{published ? 'Unpublish' : 'Publish'}{' '}<span className="sr-only">{it.title}</span></Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onDelete(it)}>Delete{' '}<span className="sr-only">{it.title}</span></Button>
          </div>
        </div>
      </div>
    </li>
  )
}

export default function GuideItineraries() {
  usePageTitle('My itineraries')
  const location = useLocation()
  const { data, loading, error, reload } = useApi(['my-itineraries'], (signal) => api.myItineraries.list(signal))
  const [busyId, setBusyId] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [notice, setNotice] = useState(location.state?.flash ? { tone: 'success', text: location.state.flash } : null)

  const toggle = async (it) => {
    setBusyId(it._id)
    setNotice(null)
    try {
      await api.myItineraries.update(it._id, { status: it.status === 'published' ? 'draft' : 'published' })
      setNotice({ tone: 'success', text: it.status === 'published' ? `"${it.title}" is now a draft and no longer visible to travellers.` : `"${it.title}" is published.` })
      reload()
    } catch (err) {
      setNotice({ tone: 'error', text: `${errorMessage(err)} Open "${it.title}" to fix it.` })
    } finally {
      setBusyId(null)
    }
  }
  const confirmDelete = async () => {
    setBusyId(deleting._id)
    setDeleteError('')
    try {
      await api.myItineraries.remove(deleting._id)
      setNotice({ tone: 'success', text: `"${deleting.title}" was deleted.` })
      setDeleting(null)
      reload()
    } catch (err) {
      setDeleteError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHeader title="My itineraries" subtitle="Day-by-day plans travellers can follow and book.">
        <ButtonLink to="/guide/itineraries/new" size="lg">＋ New itinerary</ButtonLink>
      </PageHeader>
      <Container>
        <h2 className="sr-only">Your itineraries</h2>
        {notice && <div className="mb-6"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
        <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.length}
          empty={<EmptyState icon="🗺️" title="You haven't created an itinerary yet" message="Plan a day or a weekend: places to see, where to eat and where to stay, with photos and videos." action={{ label: 'Create your first itinerary', to: '/guide/itineraries/new' }} />}>
          <ul className="space-y-4">
            {data?.map((it) => <Row key={it._id} it={it} busy={busyId === it._id} onToggle={toggle} onDelete={(x) => { setDeleteError(''); setDeleting(x) }} />)}
          </ul>
          <p className="mt-6 text-sm text-teal-800/70">Only <Link to="/itineraries" className="underline">published</Link> itineraries are visible to travellers.</p>
        </DataView>
      </Container>
      {deleting && (
        <ConfirmDialog title="Delete this itinerary?" confirmLabel="Delete it" cancelLabel="Keep it" busy={busyId === deleting._id} error={deleteError} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
          message={`"${deleting.title}" will be removed for good. Bookings that already used it keep its title.`} />
      )}
    </>
  )
}
