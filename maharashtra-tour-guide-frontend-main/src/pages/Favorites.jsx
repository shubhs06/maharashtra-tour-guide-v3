import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useFavorites } from '../context/useFavorites'
import { usePageTitle } from '../lib/usePageTitle'
import { PageHeader, Container } from '../components/ui/PageHeader'
import { DataView, EmptyState } from '../components/ui/States'
import { CardGrid, DestinationCard } from '../components/cards'

export default function Favorites() {
  usePageTitle('Favourites')
  const { isFavorite } = useFavorites()
  const { data, loading, error, reload } = useApi(['favorites'], (signal) => api.favorites.list(signal))
  // A heart that is switched off disappears from the list straight away
  const items = (data || []).filter((d) => isFavorite(d._id))

  return (
    <>
      <PageHeader title="Favourites" subtitle="Destinations you've saved for later." />
      <Container>
        <h2 className="sr-only">Saved destinations</h2>
        <DataView loading={loading} error={error} onRetry={reload} isEmpty={!items.length}
          empty={<EmptyState icon="🤍" title="No favourites yet" message="Tap the heart on a destination to save it here." action={{ label: 'Explore destinations', to: '/destinations' }} />}>
          <CardGrid>{items.map((d) => <DestinationCard key={d._id} destination={d} />)}</CardGrid>
        </DataView>
      </Container>
    </>
  )
}
