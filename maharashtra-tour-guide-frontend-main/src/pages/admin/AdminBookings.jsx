import { api } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDay } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { SelectField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Pagination } from '../../components/ui/Pagination'
import AdminTitle from '../../components/admin/AdminTitle'
import { AdminTable, Td, Th } from '../../components/admin/AdminTable'

const LIMIT = 20
const TONES = { pending: 'saffron', accepted: 'green', rejected: 'red', cancelled: 'neutral' }
const LABELS = { pending: 'Pending', accepted: 'Accepted', rejected: 'Declined', cancelled: 'Cancelled' }

export default function AdminBookings() {
  usePageTitle('Bookings (admin)')
  const { values, page, update, setPage, clear, active } = useFilters(['status'])
  const { data, loading, error, reload } = useApi(['admin-bookings', values, page], (s) => api.admin.bookings.list({ ...values, page, limit: LIMIT }, s))
  return (
    <>
      <AdminTitle title="Bookings" subtitle="A read-only view of every booking request, newest first." />
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 max-w-xs"><SelectField label="Status" value={values.status} onChange={(e) => update({ status: e.target.value })} placeholder="All statuses" options={Object.entries(LABELS).map(([value, label]) => ({ value, label }))} /></div>
      <h2 className="sr-only">Results</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} booking{data.total === 1 ? '' : 's'} found</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon="📭" title="No bookings" message={active ? 'No bookings with that status.' : 'Nobody has booked a guide yet.'} action={active ? { label: 'Clear filter', onClick: clear } : undefined} />}>
        <AdminTable caption="Bookings">
          <thead className="bg-sand-100"><tr><Th>Tour date</Th><Th>Traveller</Th><Th>Guide</Th><Th>Itinerary</Th><Th>Status</Th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {data?.items.map((b) => (
              <tr key={b._id}>
                <Td className="whitespace-nowrap">{formatDay(b.date)}<p className="text-xs text-teal-800/70">{b.location}</p></Td>
                <Td><p>{b.tourist?.name}</p><p className="break-all text-xs text-teal-800/70">{b.tourist?.email}</p></Td>
                <Td><p>{b.guide?.name}</p><p className="break-all text-xs text-teal-800/70">{b.guide?.email}</p></Td>
                <Td>{b.itineraryTitle || <span className="text-teal-800/60">None</span>}</Td>
                <Td><Badge tone={TONES[b.status]}>{LABELS[b.status] || b.status}</Badge></Td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>
    </>
  )
}
