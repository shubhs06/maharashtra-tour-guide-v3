import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'
import { usePageTitle } from '../lib/usePageTitle'
import { Button } from '../components/ui/Button'
import { PageHeader, Container } from '../components/ui/PageHeader'
import { SearchBox } from '../components/ui/SearchBox'
import { SelectField } from '../components/ui/Field'
import { DataView, EmptyState } from '../components/ui/States'
import { Pagination } from '../components/ui/Pagination'
import { CardGrid, ItineraryCard } from '../components/cards'

const LIMIT = 12
const LENGTHS = [1, 2, 3, 5, 7].map((n) => ({ value: String(n), label: `Up to ${n} day${n === 1 ? '' : 's'}` }))
const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'shortest', label: 'Shortest first' },
  { value: 'longest', label: 'Longest first' },
]

export default function Itineraries() {
  usePageTitle('Itineraries')
  const { values, page, update, setPage, clear, active } = useFilters(['search', 'maxDays', 'sort'])
  const { data, loading, error, reload } = useApi(['itineraries', values, page], (signal) =>
    api.itineraries.list({ ...values, page, limit: LIMIT }, signal)
  )

  return (
    <>
      <PageHeader title="Itineraries" subtitle="Day-by-day plans from local guides, with places to see, where to stay and what to eat.">
        <SearchBox value={values.search} onChange={(v) => update({ search: v })} label="Search itineraries" placeholder="Title or keyword" />
      </PageHeader>
      <Container>
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
          <SelectField label="Trip length" value={values.maxDays} onChange={(e) => update({ maxDays: e.target.value })} placeholder="Any length" options={LENGTHS} />
          <SelectField label="Sort by" value={values.sort || 'newest'} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })} options={SORTS} />
        </div>
        {data && !loading && <p className="mb-4 text-sm text-teal-800/80" aria-live="polite">{data.total} itinerar{data.total === 1 ? 'y' : 'ies'} found</p>}
        <h2 className="sr-only">Itinerary results</h2>
        <DataView loading={loading} error={error} onRetry={reload} isEmpty={!data?.items.length}
          empty={<EmptyState icon="🗺️" title="No itineraries yet" message={active ? 'Try a different search or trip length.' : 'Guides have not published any itineraries yet. Check back soon.'}
            action={active ? { label: 'Clear filters', onClick: clear } : undefined} />}>
          <CardGrid>{data?.items.map((it) => <ItineraryCard key={it._id} itinerary={it} />)}</CardGrid>
          <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
        </DataView>
        {active && !loading && data?.items.length > 0 && <div className="mt-6 text-center"><Button variant="ghost" onClick={clear}>Clear all filters</Button></div>}
      </Container>
    </>
  )
}
