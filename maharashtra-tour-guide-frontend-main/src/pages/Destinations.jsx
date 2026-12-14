import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'
import { usePageTitle } from '../lib/usePageTitle'
import { CATEGORY_LABELS, REGIONS, SEASON_LABELS } from '../lib/format'
import { Button } from '../components/ui/Button'
import { PageHeader, Container } from '../components/ui/PageHeader'
import { SearchBox } from '../components/ui/SearchBox'
import { SelectField } from '../components/ui/Field'
import { DataView, EmptyState } from '../components/ui/States'
import { Pagination } from '../components/ui/Pagination'
import { CardGrid, DestinationCard } from '../components/cards'

const LIMIT = 12
const options = (map) => Object.entries(map).map(([value, label]) => ({ value, label }))

export default function Destinations() {
  usePageTitle('Destinations')
  const { values, page, update, setPage, clear, active } = useFilters(['search', 'category', 'region', 'season'])
  const { data, loading, error, reload } = useApi(['destinations', values, page], (signal) =>
    api.destinations.list({ ...values, page, limit: LIMIT }, signal)
  )

  return (
    <>
      <PageHeader title="Destinations" subtitle="Forts, beaches, temples, wildlife and more across Maharashtra.">
        <SearchBox value={values.search} onChange={(v) => update({ search: v })} label="Search destinations" placeholder="Name, district or keyword" />
      </PageHeader>
      <Container>
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <SelectField label="Category" value={values.category} onChange={(e) => update({ category: e.target.value })} placeholder="All categories" options={options(CATEGORY_LABELS)} />
          <SelectField label="Region" value={values.region} onChange={(e) => update({ region: e.target.value })} placeholder="All regions" options={REGIONS.map((r) => ({ value: r, label: r }))} />
          <SelectField label="Best season" value={values.season} onChange={(e) => update({ season: e.target.value })} placeholder="Any season" options={options(SEASON_LABELS)} />
        </div>

        {data && !loading && <p className="mb-4 text-sm text-teal-800/80" aria-live="polite">{data.total} destination{data.total === 1 ? '' : 's'} found</p>}

        <h2 className="sr-only">Destination results</h2>
        <DataView loading={loading} error={error} onRetry={reload} isEmpty={!data?.items.length}
          empty={<EmptyState icon="🔎" title="No destinations match" message={active ? 'Try removing a filter or searching for something else.' : 'There are no destinations yet. Please check back soon.'}
            action={active ? { label: 'Clear filters', onClick: clear } : undefined} />}>
          <CardGrid>{data?.items.map((d) => <DestinationCard key={d._id} destination={d} />)}</CardGrid>
          <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
        </DataView>
        {active && !loading && data?.items.length > 0 && <div className="mt-6 text-center"><Button variant="ghost" onClick={clear}>Clear all filters</Button></div>}
      </Container>
    </>
  )
}
