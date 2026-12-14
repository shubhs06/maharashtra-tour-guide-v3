// The admin's destination form: empty form, conversion to/from the server's shape, validation (same rules as the server).
import { CATEGORY_LABELS, REGIONS, SEASON_LABELS } from './format'

export const MAX = { tips: 15, images: 10 }

export const emptyDestination = () => ({
  name: '', shortDescription: '', description: '', category: '', region: '', district: '', bestSeason: [],
  entryFee: '', timings: '', tips: [], images: [], lat: '', lng: '', isFeatured: false, isActive: true,
})

const text = (n) => (n === null || n === undefined ? '' : String(n))

export const destinationToForm = (d) => ({
  name: d.name || '', shortDescription: d.shortDescription || '', description: d.description || '', category: d.category || '', region: d.region || '',
  district: d.district || '', bestSeason: [...(d.bestSeason || [])], entryFee: text(d.entryFee), timings: d.timings || '',
  tips: [...(d.tips || [])], images: [...(d.images || [])], lat: text(d.lat), lng: text(d.lng), isFeatured: Boolean(d.isFeatured), isActive: d.isActive !== false,
})

const num = (v) => (String(v).trim() === '' ? null : Number(v))

export function formToPayload(f) {
  return {
    name: f.name.trim(),
    shortDescription: f.shortDescription.trim(),
    description: f.description.trim(),
    category: f.category,
    region: f.region,
    district: f.district.trim(),
    bestSeason: f.bestSeason,
    entryFee: num(f.entryFee),          // blank = unknown (null), 0 = free
    timings: f.timings.trim(),
    tips: f.tips.map((t) => t.trim()).filter(Boolean),
    images: f.images.map((u) => u.trim()).filter(Boolean),
    lat: num(f.lat),
    lng: num(f.lng),
    isFeatured: f.isFeatured,
    isActive: f.isActive,
  }
}

const isHttpUrl = (u) => {
  try {
    const url = new URL(u)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

// Errors are keyed by field name; list items as "tips[2]" / "images[0]" (matching the server's paths)
export function validateDestination(f) {
  const e = {}
  const name = f.name.trim()
  if (name.length < 2 || name.length > 100) e.name = 'Name must be 2-100 characters'
  if (!f.shortDescription.trim()) e.shortDescription = 'Add a short description'
  else if (f.shortDescription.trim().length > 200) e.shortDescription = 'Keep the short description under 200 characters'
  if (!f.description.trim()) e.description = 'Add a description'
  else if (f.description.trim().length > 5000) e.description = 'Keep the description under 5000 characters'
  if (!CATEGORY_LABELS[f.category]) e.category = 'Choose a category'
  if (!REGIONS.includes(f.region)) e.region = 'Choose a region'
  if (!f.district.trim()) e.district = 'Add the district'
  else if (f.district.trim().length > 60) e.district = 'Keep the district under 60 characters'
  if (!f.bestSeason.every((s) => SEASON_LABELS[s])) e.bestSeason = 'Unknown season'
  const fee = num(f.entryFee)
  if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 100000)) e.entryFee = 'Enter 0 or more (or leave blank if unknown)'
  if (f.timings.length > 100) e.timings = 'Keep the timings under 100 characters'
  if (f.tips.length > MAX.tips) e.tips = `At most ${MAX.tips} tips`
  f.tips.forEach((t, i) => { if (t.trim().length > 300) e[`tips[${i}]`] = 'Keep each tip under 300 characters' })
  if (f.images.length > MAX.images) e.images = `At most ${MAX.images} images`
  f.images.forEach((u, i) => { if (u.trim() && !isHttpUrl(u.trim())) e[`images[${i}]`] = 'Enter a full web address starting with https://' })
  const lat = num(f.lat)
  const lng = num(f.lng)
  if (lat !== null && !(Number.isFinite(lat) && lat >= -90 && lat <= 90)) e.lat = 'Latitude must be between -90 and 90'
  if (lng !== null && !(Number.isFinite(lng) && lng >= -180 && lng <= 180)) e.lng = 'Longitude must be between -180 and 180'
  if ((lat === null) !== (lng === null)) e[lat === null ? 'lat' : 'lng'] = 'Give both latitude and longitude, or neither'
  return e
}
