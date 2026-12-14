import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDate } from '../../lib/format'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Pagination } from '../../components/ui/Pagination'
import { StarsInline } from '../../components/ui/Stars'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminTitle from '../../components/admin/AdminTitle'
import { AdminTable, Td, Th } from '../../components/admin/AdminTable'

const LIMIT = 20

export default function AdminReviews() {
  usePageTitle('Reviews (admin)')
  const { values, page, update, setPage, clear, active } = useFilters(['rating'])
  const { data, loading, error, reload } = useApi(['admin-reviews', values, page], (s) => api.admin.reviews.list({ ...values, page, limit: LIMIT }, s))
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [notice, setNotice] = useState(null)

  const confirmDelete = async () => {
    setBusy(true)
    setDialogError('')
    try {
      await api.admin.reviews.remove(deleting._id)
      setNotice({ tone: 'success', text: `The review of ${deleting.guide?.name} was deleted and their rating was updated.` })
      setDeleting(null)
      reload()
    } catch (err) {
      setDialogError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminTitle title="Reviews" subtitle="Every review on the platform. Delete reviews that break the rules." />
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 max-w-xs"><SelectField label="Rating" value={values.rating} onChange={(e) => update({ rating: e.target.value })} placeholder="All ratings" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n === 1 ? '' : 's'}` }))} /></div>
      {notice && <div className="mb-4"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
      <h2 className="sr-only">Results</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} review{data.total === 1 ? '' : 's'} found</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon="💬" title="No reviews" message={active ? 'No reviews with that rating.' : 'Travellers have not written any reviews yet.'} action={active ? { label: 'Clear filter', onClick: clear } : undefined} />}>
        <AdminTable caption="Reviews">
          <thead className="bg-sand-100"><tr><Th>Review</Th><Th>Guide</Th><Th>Written by</Th><Th>Actions</Th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {data?.items.map((r) => (
              <tr key={r._id}>
                <Td><StarsInline value={r.rating} /><p className="mt-1 max-w-md">{r.comment || <span className="text-teal-800/60">No comment</span>}</p><p className="text-xs text-teal-800/70">{formatDate(r.createdAt)}</p></Td>
                <Td>{r.guide ? <Link to={`/guides/${r.guide._id}`} className="font-semibold text-teal-700 hover:text-saffron-700">{r.guide.name}</Link> : '-'}</Td>
                <Td><p>{r.tourist?.name}</p><p className="break-all text-xs text-teal-800/70">{r.tourist?.email}</p></Td>
                <Td><Button size="sm" variant="ghost" onClick={() => { setDialogError(''); setDeleting(r) }}>Delete{' '}<span className="sr-only">review by {r.tourist?.name}</span></Button></Td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>
      {deleting && (
        <ConfirmDialog title="Delete this review?" confirmLabel="Delete review" cancelLabel="Keep it" busy={busy} error={dialogError} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
          message="The review is removed and the guide's average rating is recalculated. The traveller can write a new one for the same tour." />
      )}
    </>
  )
}
