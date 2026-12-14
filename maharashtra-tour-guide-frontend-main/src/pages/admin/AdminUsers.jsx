import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDate, plural } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField, TextField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Pagination } from '../../components/ui/Pagination'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminTitle from '../../components/admin/AdminTitle'
import { AdminTable, Td, Th } from '../../components/admin/AdminTable'
import UserDetailModal from '../../components/admin/UserDetailModal'

const LIMIT = 20
const WHAT_HAPPENS = {
  guide: 'They are locked out at once and disappear from the guide list and itineraries. Their pending booking requests are declined automatically. Accepted bookings and their reviews are kept.',
  tourist: 'They are locked out at once. Their upcoming pending and accepted bookings are cancelled. Past bookings and their reviews are kept.',
}

export default function AdminUsers() {
  usePageTitle('Users')
  const { values, page, update, setPage, clear, active } = useFilters(['search', 'role', 'status'])
  const { data, loading, error, reload } = useApi(['admin-users', values, page], (s) => api.admin.users.list({ ...values, page, limit: LIMIT }, s))
  const [detailId, setDetailId] = useState(null)
  const [deactivating, setDeactivating] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [dialogError, setDialogError] = useState('')
  const [notice, setNotice] = useState(null)

  const change = async (user, isActive) => {
    setBusyId(user._id)
    setDialogError('')
    setNotice(null)
    try {
      const { affectedBookings } = await api.admin.users.setStatus(user._id, isActive)
      const affected = affectedBookings > 0 ? ` ${plural(affectedBookings, 'open booking')} ${user.role === 'guide' ? 'declined' : 'cancelled'}.` : ''
      setNotice({ tone: 'success', text: isActive ? `${user.name} can log in again.` : `${user.name} was deactivated.${affected}` })
      setDeactivating(null)
      reload()
    } catch (err) {
      if (deactivating) setDialogError(errorMessage(err))
      else setNotice({ tone: 'error', text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <AdminTitle title="Users" subtitle="Find accounts, see what they have done, and deactivate or reactivate them." />
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <TextField label="Search name or email" type="search" value={values.search} onChange={(e) => update({ search: e.target.value })} />
        <SelectField label="Role" value={values.role} onChange={(e) => update({ role: e.target.value })} placeholder="All roles" options={[{ value: 'tourist', label: 'Travellers' }, { value: 'guide', label: 'Guides' }, { value: 'admin', label: 'Admins' }]} />
        <SelectField label="Status" value={values.status} onChange={(e) => update({ status: e.target.value })} placeholder="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Deactivated' }]} />
      </div>
      {notice && <div className="mb-4"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
      <h2 className="sr-only">Results</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} user{data.total === 1 ? '' : 's'} found</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon="🔎" title="No users match" message="Try a different search or filter." action={active ? { label: 'Clear filters', onClick: clear } : undefined} />}>
        <AdminTable caption="Users">
          <thead className="bg-sand-100"><tr><Th>Name</Th><Th>Role</Th><Th>Status</Th><Th>Joined</Th><Th>Actions</Th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {data?.items.map((u) => (
              <tr key={u._id}>
                <Td><p className="font-semibold">{u.name}</p><p className="break-all text-xs text-teal-800/70">{u.email}</p></Td>
                <Td><Badge tone="saffron" className="capitalize">{u.role}</Badge></Td>
                <Td><Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge></Td>
                <Td className="whitespace-nowrap">{formatDate(u.createdAt)}</Td>
                <Td>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDetailId(u._id)}>Details{' '}<span className="sr-only">for {u.name}</span></Button>
                    {u.role !== 'admin' && (u.isActive
                      ? <Button size="sm" variant="ghost" onClick={() => { setDialogError(''); setDeactivating(u) }}>Deactivate{' '}<span className="sr-only">{u.name}</span></Button>
                      : <Button size="sm" variant="ghost" loading={busyId === u._id} onClick={() => change(u, true)}>Reactivate{' '}<span className="sr-only">{u.name}</span></Button>)}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>

      {detailId && <UserDetailModal userId={detailId} onClose={() => setDetailId(null)} />}
      {deactivating && (
        <ConfirmDialog title={`Deactivate ${deactivating.name}?`} confirmLabel="Deactivate" cancelLabel="Keep active" busy={busyId === deactivating._id} error={dialogError}
          onClose={() => setDeactivating(null)} onConfirm={() => change(deactivating, false)} message={WHAT_HAPPENS[deactivating.role]} />
      )}
    </>
  )
}
