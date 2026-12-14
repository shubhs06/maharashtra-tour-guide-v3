import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'
import { usePageTitle } from '../lib/usePageTitle'
import { Button } from '../components/ui/Button'
import { PageHeader, Container } from '../components/ui/PageHeader'
import { SearchBox } from '../components/ui/SearchBox'
import { TextField } from '../components/ui/Field'
import { DataView, EmptyState } from '../components/ui/States'
import { Pagination } from '../components/ui/Pagination'
import { CardGrid, GuideCard } from '../components/cards'

const LIMIT = 12

export default function Guides() {
  usePageTitle('Local guides')
  const { values, page, update, setPage, clear, active } = useFilters(['search', 'location'])
  const { data, loading, error, reload } = useApi(['guides', values, page], (signal) =>
    api.guides.list({ ...values, page, limit: LIMIT }, signal)
  )

  return (
    <>
      <PageHeader title="Local guides" subtitle="People who know Maharashtra's forts, food and back roads. Highest rated first.">
        <SearchBox value={values.search} onChange={(v) => update({ search: v })} label="Search guides" placeholder="Name, speciality or keyword" />
      </PageHeader>
      <Container>
        <div className="mb-8 max-w-sm">
          <TextField label="City or area" value={values.location} placeholder="e.g. Pune" onChange={(e) => update({ location: e.target.value })} />
        </div>
        {data && !loading && <p className="mb-4 text-sm text-teal-800/80" aria-live="polite">{data.total} guide{data.total === 1 ? '' : 's'} found</p>}
        <h2 className="sr-only">Guide results</h2>
        <DataView loading={loading} error={error} onRetry={reload} isEmpty={!data?.items.length}
          empty={<EmptyState icon="🧑‍🤝‍🧑" title="No guides found" message={active ? 'Try a different search or area.' : 'No guides have joined yet.'}
            action={active ? { label: 'Clear filters', onClick: clear } : { label: 'Become a guide', to: '/register' }} />}>
          <CardGrid>{data?.items.map((g) => <GuideCard key={g._id} guide={g} />)}</CardGrid>
          <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
        </DataView>
        {active && !loading && data?.items.length > 0 && <div className="mt-6 text-center"><Button variant="ghost" onClick={clear}>Clear all filters</Button></div>}
      </Container>
    </>
  )
}
