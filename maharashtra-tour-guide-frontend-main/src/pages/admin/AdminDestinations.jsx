import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { CATEGORY_ICONS, CATEGORY_LABELS, REGIONS } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Alert, SelectField, TextField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Pagination } from '../../components/ui/Pagination'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminTitle from '../../components/admin/AdminTitle'
import { AdminTable, Td, Th } from '../../components/admin/AdminTable'

const LIMIT = 20

export default function AdminDestinations() {
  usePageTitle('Destinations (admin)')
  const location = useLocation()
  const { values, page, update, setPage, clear, active } = useFilters(['search', 'category', 'region', 'featured'])
  const { data, loading, error, reload } = useApi(['admin-destinations', values, page], (s) => api.admin.destinations.list({ ...values, page, limit: LIMIT }, s))
  const [busyId, setBusyId] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [dialogError, setDialogError] = useState('')
  const [notice, setNotice] = useState(location.state?.flash ? { tone: 'success', text: location.state.flash } : null)

  const toggleVisible = async (d) => {
    setBusyId(d._id)
    setNotice(null)
    try {
      await api.admin.destinations.update(d._id, { isActive: !d.isActive })
      setNotice({ tone: 'success', text: d.isActive ? `${d.name} is now hidden from the public.` : `${d.name} is now visible to the public.` })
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
      await api.admin.destinations.remove(deleting._id)
      setNotice({ tone: 'success', text: `${deleting.name} was deleted.` })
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
      <AdminTitle title="Destinations" subtitle="Everything travellers can explore, including hidden destinations.">
        <ButtonLink to="/admin/destinations/new">＋ New destination</ButtonLink>
      </AdminTitle>
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <TextField label="Search" type="search" value={values.search} onChange={(e) => update({ search: e.target.value })} />
        <SelectField label="Category" value={values.category} onChange={(e) => update({ category: e.target.value })} placeholder="All" options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))} />
        <SelectField label="Region" value={values.region} onChange={(e) => update({ region: e.target.value })} placeholder="All" options={REGIONS.map((r) => ({ value: r, label: r }))} />
        <SelectField label="Featured" value={values.featured} onChange={(e) => update({ featured: e.target.value })} placeholder="All" options={[{ value: 'true', label: 'Featured only' }, { value: 'false', label: 'Not featured' }]} />
      </div>
      {notice && <div className="mb-4"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
      <h2 className="sr-only">Results</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} destination{data.total === 1 ? '' : 's'} found</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon="🗺️" title={active ? 'No destinations match' : 'No destinations yet'} message={active ? 'Try different filters.' : 'Add the first one, or run the seed command on the server.'} action={active ? { label: 'Clear filters', onClick: clear } : { label: 'Add a destination', to: '/admin/destinations/new' }} />}>
        <AdminTable caption="Destinations">
          <thead className="bg-sand-100"><tr><Th>Destination</Th><Th>Where</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {data?.items.map((d) => (
              <tr key={d._id}>
                <Td><p className="font-semibold"><span aria-hidden="true">{CATEGORY_ICONS[d.category]} </span>{d.name}</p><p className="text-xs text-teal-800/70">{CATEGORY_LABELS[d.category]}</p></Td>
                <Td>{d.district}<p className="text-xs text-teal-800/70">{d.region}</p></Td>
                <Td><div className="flex flex-wrap gap-1.5">
                  <Badge tone={d.isActive ? 'green' : 'red'}>{d.isActive ? 'Visible' : 'Hidden'}</Badge>
                  {d.isFeatured && <Badge tone="teal">★ Featured</Badge>}
                  {!d.images?.length && <Badge tone="neutral">No photo</Badge>}
                </div></Td>
                <Td><div className="flex flex-wrap gap-2">
                  <ButtonLink to={`/admin/destinations/${d._id}/edit`} size="sm">Edit{' '}<span className="sr-only">{d.name}</span></ButtonLink>
                  {d.isActive && <Link to={`/destinations/${d.slug}`} className="inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">View{' '}<span className="sr-only">{d.name} on the site</span></Link>}
                  <Button size="sm" variant="outline" loading={busyId === d._id} onClick={() => toggleVisible(d)}>{d.isActive ? 'Hide' : 'Show'}{' '}<span className="sr-only">{d.name}</span></Button>
                  <Button size="sm" variant="ghost" disabled={busyId === d._id} onClick={() => { setDialogError(''); setDeleting(d) }}>Delete{' '}<span className="sr-only">{d.name}</span></Button>
                </div></Td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} confirmLabel="Delete it" cancelLabel="Keep it" busy={busyId === deleting._id} error={dialogError} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
          message="It disappears from the site for good. Itineraries that mention it keep working but lose the link, and travellers' favourites of it are dropped. If you only want to take it offline for now, choose Hide instead." />
      )}
    </>
  )
}
