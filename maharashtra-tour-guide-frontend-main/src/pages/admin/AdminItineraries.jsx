import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDate, plural } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Pagination } from '../../components/ui/Pagination'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminTitle from '../../components/admin/AdminTitle'
import { AdminTable, Td, Th } from '../../components/admin/AdminTable'
import HideItineraryModal from '../../components/admin/HideItineraryModal'

const LIMIT = 20

export default function AdminItineraries() {
  usePageTitle('Itineraries (admin)')
  const { values, page, update, setPage, clear, active } = useFilters(['status', 'hidden'])
  const { data, loading, error, reload } = useApi(['admin-itineraries', values, page], (s) => api.admin.itineraries.list({ ...values, page, limit: LIMIT }, s))
  const [hiding, setHiding] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [dialogError, setDialogError] = useState('')
  const [notice, setNotice] = useState(null)

  const restore = async (it) => {
    setBusyId(it._id)
    setNotice(null)
    try {
      await api.admin.itineraries.moderate(it._id, { hidden: false })
      setNotice({ tone: 'success', text: `"${it.title}" is visible to travellers again (if its guide has published it).` })
      reload()
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }
  const confirmDelete = async () => {
    setBusyId(deleting._id)
    setDialogError('')
    try {
      await api.admin.itineraries.remove(deleting._id)
      setNotice({ tone: 'success', text: `"${deleting.title}" was deleted.` })
      setDeleting(null)
      reload()
    } catch (err) {
      setDialogError(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <AdminTitle title="Itineraries" subtitle="Review what guides publish. Hide anything that is not about tourism or breaks the rules." />
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <SelectField label="Published or draft" value={values.status} onChange={(e) => update({ status: e.target.value })} placeholder="Any" options={[{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Drafts' }]} />
        <SelectField label="Hidden by an admin" value={values.hidden} onChange={(e) => update({ hidden: e.target.value })} placeholder="Any" options={[{ value: 'true', label: 'Hidden only' }, { value: 'false', label: 'Not hidden' }]} />
      </div>
      {notice && <div className="mb-4"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
      <h2 className="sr-only">Results</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} itinerar{data.total === 1 ? 'y' : 'ies'} found</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon="🗺️" title="No itineraries match" message={active ? 'Try different filters.' : 'Guides have not created any itineraries yet.'} action={active ? { label: 'Clear filters', onClick: clear } : undefined} />}>
        <AdminTable caption="Itineraries">
          <thead className="bg-sand-100"><tr><Th>Itinerary</Th><Th>Guide</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {data?.items.map((it) => (
              <tr key={it._id}>
                <Td><p className="font-semibold">{it.title}</p><p className="text-xs text-teal-800/70">{plural(it.durationDays, 'day')} · updated {formatDate(it.updatedAt)}</p>
                  {it.hiddenByAdmin && it.moderationReason && <p className="mt-1 text-xs text-red-800">Reason: {it.moderationReason}</p>}</Td>
                <Td><p>{it.guide?.name}</p><p className="break-all text-xs text-teal-800/70">{it.guide?.email}</p>{it.guide && !it.guide.isActive && <Badge tone="red" className="mt-1">Guide deactivated</Badge>}</Td>
                <Td><div className="flex flex-wrap gap-1.5">
                  <Badge tone={it.status === 'published' ? 'green' : 'neutral'}>{it.status === 'published' ? 'Published' : 'Draft'}</Badge>
                  {it.hiddenByAdmin && <Badge tone="red">Hidden by admin</Badge>}
                </div></Td>
                <Td><div className="flex flex-wrap gap-2">
                  <Link to={`/itineraries/${it._id}`} className="inline-flex items-center rounded-lg border border-teal-800 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">Open{' '}<span className="sr-only">{it.title}</span></Link>
                  {it.hiddenByAdmin
                    ? <Button size="sm" variant="outline" loading={busyId === it._id} onClick={() => restore(it)}>Restore{' '}<span className="sr-only">{it.title}</span></Button>
                    : <Button size="sm" variant="outline" onClick={() => setHiding(it)}>Hide…{' '}<span className="sr-only">{it.title}</span></Button>}
                  <Button size="sm" variant="ghost" onClick={() => { setDialogError(''); setDeleting(it) }}>Delete{' '}<span className="sr-only">{it.title}</span></Button>
                </div></Td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>

      {hiding && <HideItineraryModal itinerary={hiding} onClose={() => setHiding(null)} onDone={(text) => { setHiding(null); setNotice({ tone: 'success', text }); reload() }} />}
      {deleting && (
        <ConfirmDialog title="Delete this itinerary?" confirmLabel="Delete it" cancelLabel="Keep it" busy={busyId === deleting._id} error={dialogError} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
          message={`"${deleting.title}" will be removed for good. If you only want it off the site while the guide fixes it, choose Hide instead.`} />
      )}
    </>
  )
}
