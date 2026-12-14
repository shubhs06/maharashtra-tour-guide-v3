import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { usePageTitle } from '../lib/usePageTitle'
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../lib/format'
import { ButtonLink } from '../components/ui/Button'
import { CardGridSkeleton, ErrorState } from '../components/ui/States'
import { CardGrid, DestinationCard, GuideCard, ItineraryCard } from '../components/cards'

function Section({ title, subtitle, to, linkLabel, children }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-teal-900 sm:text-3xl">{title}</h2>
          {subtitle && <p className="text-teal-800/80">{subtitle}</p>}
        </div>
        {to && <Link to={to} className="font-semibold text-teal-700 hover:text-saffron-700">{linkLabel} →</Link>}
      </div>
      {children}
    </section>
  )
}

// Loads one list and renders it. An empty list hides the section (a brand-new site has no data yet).
function Showcase({ queryKey, fetcher, render, ...section }) {
  const { data, loading, error, reload } = useApi(queryKey, fetcher)
  if (!loading && !error && !data?.items.length) return null
  return (
    <Section {...section}>
      {loading ? <CardGridSkeleton count={3} /> : error ? <ErrorState message={error} onRetry={reload} /> : <CardGrid>{data.items.map(render)}</CardGrid>}
    </Section>
  )
}

const steps = [
  { icon: '🔍', title: 'Discover', text: 'Browse forts, beaches, temples and hidden gems across every region of Maharashtra.' },
  { icon: '🧭', title: 'Pick a plan', text: 'Read day-by-day itineraries written by local guides, with places, stays and food.' },
  { icon: '🤝', title: 'Travel with a local', text: 'Book your guide and explore with someone who really knows the land.' },
]

export default function Home() {
  usePageTitle('')
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  const onSearch = (e) => {
    e.preventDefault()
    navigate(query.trim() ? `/destinations?search=${encodeURIComponent(query.trim())}` : '/destinations')
  }

  return (
    <>
      <div className="relative overflow-hidden bg-gradient-to-br from-teal-950 via-teal-800 to-saffron-700 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <p className="text-sm font-semibold uppercase tracking-widest text-saffron-300">Maharashtra, with people who know it</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">Discover Maharashtra with local guides</h1>
          <p className="mt-4 max-w-xl text-lg text-teal-100">From Sahyadri forts to Konkan beaches and ancient caves, find where to go and who to go with.</p>
          <form onSubmit={onSearch} role="search" className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
            <label htmlFor="home-search" className="sr-only">Search destinations</label>
            <input id="home-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Try “Raigad”, “beach” or “Pune”"
              className="w-full rounded-lg border-0 px-4 py-3 text-teal-950 shadow placeholder:text-teal-800/40 focus:outline-none focus:ring-2 focus:ring-saffron-400" />
            <button className="rounded-lg bg-saffron-500 px-6 py-3 font-semibold text-teal-950 hover:bg-saffron-400">Search</button>
          </form>
          <div className="mt-6 flex flex-wrap gap-2">
            {['fort', 'beach', 'temple', 'wildlife', 'caves'].map((c) => (
              <Link key={c} to={`/destinations?category=${c}`} className="rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold backdrop-blur hover:bg-white/25">
                <span aria-hidden="true">{CATEGORY_ICONS[c]}</span> {CATEGORY_LABELS[c]}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <Showcase title="Featured destinations" subtitle="Hand-picked places to start with" to="/destinations" linkLabel="All destinations"
        queryKey={['home-destinations']} fetcher={(s) => api.destinations.list({ featured: 'true', limit: 6 }, s)}
        render={(d) => <DestinationCard key={d._id} destination={d} />} />

      <Showcase title="Top-rated local guides" subtitle="Real people with local knowledge" to="/guides" linkLabel="All guides"
        queryKey={['home-guides']} fetcher={(s) => api.guides.list({ limit: 3 }, s)}
        render={(g) => <GuideCard key={g._id} guide={g} />} />

      <Showcase title="Fresh itineraries" subtitle="Ready-made plans you can follow" to="/itineraries" linkLabel="All itineraries"
        queryKey={['home-itineraries']} fetcher={(s) => api.itineraries.list({ limit: 3 }, s)}
        render={(it) => <ItineraryCard key={it._id} itinerary={it} />} />

      <section className="bg-sand-100">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-center text-2xl font-bold text-teal-900 sm:text-3xl">How it works</h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl bg-white p-6 text-center shadow-sm">
                <div className="text-4xl" aria-hidden="true">{s.icon}</div>
                <h3 className="mt-3 text-xl font-bold text-teal-900">{i + 1}. {s.title}</h3>
                <p className="mt-1 text-teal-900/80">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-teal-900 px-6 py-10 text-center text-white sm:flex-row sm:justify-between sm:text-left">
          <div>
            <h2 className="text-2xl font-bold">Are you a local guide?</h2>
            <p className="mt-1 text-teal-100">Create your profile, publish itineraries with photos and videos, and meet travellers.</p>
          </div>
          <ButtonLink to="/register" size="lg">Join as a guide</ButtonLink>
        </div>
      </section>
    </>
  )
}
