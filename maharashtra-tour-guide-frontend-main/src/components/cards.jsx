import { Link } from 'react-router-dom'
import CoverImage from './CoverImage'
import { Badge } from './ui/Badge'
import { Stars } from './ui/Stars'
import FavoriteButton from './FavoriteButton'
import {
  CATEGORY_GRADIENTS, CATEGORY_ICONS, CATEGORY_LABELS, DEFAULT_GRADIENT, formatINR, initials, plural, seasonText,
} from '../lib/format'

const cardClass = 'group flex h-full flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg'

export function DestinationCard({ destination: d }) {
  return (
    <div className="relative h-full">
    <Link to={`/destinations/${d.slug}`} className={cardClass}>
      <CoverImage src={d.images?.[0]} alt={d.name} gradient={CATEGORY_GRADIENTS[d.category] || DEFAULT_GRADIENT} icon={CATEGORY_ICONS[d.category]} className="h-44" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="saffron">{CATEGORY_LABELS[d.category] || d.category}</Badge>
          {d.isFeatured && <Badge tone="teal">★ Featured</Badge>}
        </div>
        <h3 className="mt-2 text-xl font-bold text-teal-900 group-hover:text-saffron-700">{d.name}</h3>
        <p className="text-sm text-teal-800/70">{d.district} · {d.region}</p>
        <p className="mt-2 line-clamp-2 text-sm text-teal-900/80">{d.shortDescription}</p>
        {seasonText(d.bestSeason) && <p className="mt-auto pt-3 text-xs font-semibold text-teal-800">Best: {seasonText(d.bestSeason)}</p>}
      </div>
    </Link>
    <div className="absolute right-3 top-3"><FavoriteButton destinationId={d._id} name={d.name} /></div>
    </div>
  )
}

export function GuideCard({ guide: g }) {
  return (
    <Link to={`/guides/${g._id}`} className={`${cardClass} p-5`}>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-700 to-saffron-500 text-lg font-bold text-white">{initials(g.name)}</span>
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold text-teal-900 group-hover:text-saffron-700">{g.name}</h3>
          <p className="truncate text-sm text-teal-800/70">📍 {g.location}</p>
        </div>
      </div>
      <p className="mt-3 text-sm font-semibold text-teal-900">{g.speciality}</p>
      <Stars rating={g.ratingAverage} count={g.ratingCount} className="mt-1" />
      {g.bio && <p className="mt-2 line-clamp-2 text-sm text-teal-900/80">{g.bio}</p>}
      {g.languages?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">{g.languages.slice(0, 4).map((l) => <Badge key={l} tone="neutral">{l}</Badge>)}</div>
      )}
      <div className="mt-auto flex items-center justify-between pt-4 text-sm text-teal-800">
        <span>{g.experience > 0 ? `${plural(g.experience, 'year')} experience` : 'New guide'}</span>
        {g.pricePerDay > 0 && <span className="font-bold text-teal-900">{formatINR(g.pricePerDay)}<span className="font-normal text-teal-800/70"> / day</span></span>}
      </div>
    </Link>
  )
}

export function ItineraryCard({ itinerary: it }) {
  const cover = it.media?.[0]
  return (
    <Link to={`/itineraries/${it._id}`} className={cardClass}>
      <CoverImage src={cover?.type === 'image' ? cover.url : null} video={cover?.type === 'video'} alt={it.title} gradient={DEFAULT_GRADIENT} icon="🗺️" className="h-44" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="teal">{plural(it.durationDays, 'day')}</Badge>
          {seasonText(it.bestSeason) && <Badge tone="neutral">{seasonText(it.bestSeason)}</Badge>}
        </div>
        <h3 className="mt-2 text-xl font-bold text-teal-900 group-hover:text-saffron-700">{it.title}</h3>
        {it.summary && <p className="mt-1 line-clamp-2 text-sm text-teal-900/80">{it.summary}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-4 text-sm">
          <span className="min-w-0 truncate text-teal-800/80">by {it.guide?.name}</span>
          {it.pricePerPerson != null && <span className="shrink-0 font-bold text-teal-900">{formatINR(it.pricePerPerson)}<span className="font-normal text-teal-800/70"> / person</span></span>}
        </div>
      </div>
    </Link>
  )
}

export function CardGrid({ children }) {
  return <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
}
