export const CATEGORY_LABELS = {
  fort: 'Forts', beach: 'Beaches', temple: 'Temples', 'hill-station': 'Hill stations', wildlife: 'Wildlife',
  caves: 'Caves', heritage: 'Heritage', waterfall: 'Waterfalls', lake: 'Lakes', city: 'Cities', adventure: 'Adventure',
}
export const CATEGORY_ICONS = {
  fort: '🏰', beach: '🏖️', temple: '🛕', 'hill-station': '⛰️', wildlife: '🐅', caves: '🗿',
  heritage: '🏛️', waterfall: '💧', lake: '🌊', city: '🌆', adventure: '🧗',
}
// Full class names (not built from strings) so Tailwind can see them
export const CATEGORY_GRADIENTS = {
  fort: 'from-saffron-700 to-teal-900', beach: 'from-teal-400 to-saffron-300', temple: 'from-saffron-500 to-saffron-800',
  'hill-station': 'from-teal-600 to-teal-900', wildlife: 'from-saffron-600 to-teal-800', caves: 'from-saffron-800 to-teal-950',
  heritage: 'from-saffron-400 to-teal-800', waterfall: 'from-teal-300 to-teal-700', lake: 'from-teal-500 to-teal-900',
  city: 'from-teal-700 to-saffron-500', adventure: 'from-saffron-500 to-teal-700',
}
export const DEFAULT_GRADIENT = 'from-teal-700 to-saffron-500'

export const REGIONS = ['Konkan', 'Western Maharashtra', 'North Maharashtra', 'Marathwada', 'Vidarbha', 'Mumbai']
export const SEASON_LABELS = { winter: 'Winter', summer: 'Summer', monsoon: 'Monsoon', 'all-year': 'All year' }
export const STOP_TYPES = {
  place: { label: 'Place', icon: '📍' },
  hotel: { label: 'Stay', icon: '🛏️' },
  food: { label: 'Food', icon: '🍛' },
  activity: { label: 'Activity', icon: '🎯' },
  transport: { label: 'Travel', icon: '🚌' },
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
// null/undefined = unknown, 0 = free
export function formatINR(value, { zeroLabel = 'Free' } = {}) {
  if (value === null || value === undefined) return null
  return value === 0 ? zeroLabel : `₹${inr.format(value)}`
}

export const seasonText = (seasons = []) => (seasons.length ? seasons.map((s) => SEASON_LABELS[s] || s).join(', ') : null)
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')

export function formatDate(value) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
export function formatDateTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}
// Tour dates are stored as a calendar day (midnight UTC): show that same day in every time zone.
export function formatDay(value) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
export function mapsLink(lat, lng) {
  return lat == null || lng == null ? null : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}
