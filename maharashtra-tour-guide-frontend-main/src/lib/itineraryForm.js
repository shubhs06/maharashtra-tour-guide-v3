// The itinerary builder's data model: build an empty form, convert to/from the server's shape,
// and validate it with the same rules the server uses (so people get instant, specific feedback).
// Error keys use the server's paths ("days[0].stops[1].name"), so server and client errors line up.

export const LIMITS = { days: 30, stopsPerDay: 15, media: 20, stopMedia: 5 }

let counter = 0
export const uid = () => `k${(counter += 1)}` // stable keys for React lists (never sent to the server)

export const newStop = (type = 'place') => ({ uid: uid(), type, name: '', time: '', address: '', description: '', priceEstimate: '', destination: null, media: [] })
export const newDay = () => ({ uid: uid(), title: '', notes: '', stops: [] })
export const emptyForm = () => ({ title: '', summary: '', description: '', pricePerPerson: '', bestSeason: [], media: [], days: [newDay()] })

const withUid = (m) => ({ uid: uid(), type: m.type, url: m.url, caption: m.caption || '' })
const priceText = (n) => (n === null || n === undefined ? '' : String(n))

// server document -> form
export function itineraryToForm(it) {
  return {
    title: it.title || '',
    summary: it.summary || '',
    description: it.description || '',
    pricePerPerson: priceText(it.pricePerPerson),
    bestSeason: [...(it.bestSeason || [])],
    media: (it.media || []).map(withUid),
    days: (it.days || []).map((d) => ({
      uid: uid(),
      title: d.title || '',
      notes: d.notes || '',
      stops: (d.stops || []).map((s) => ({
        uid: uid(),
        type: s.type,
        name: s.name || '',
        time: s.time || '',
        address: s.address || '',
        description: s.description || '',
        priceEstimate: priceText(s.priceEstimate),
        // the server sends a populated destination ({ _id, name, slug... }) or null
        destination: s.destination ? { _id: s.destination._id || s.destination, name: s.destination.name || '' } : null,
        media: (s.media || []).map(withUid),
      })),
    })),
  }
}

const num = (text) => (String(text).trim() === '' ? null : Number(text))
const mediaOut = (list) => list.map((m) => ({ type: m.type, url: m.url, caption: m.caption.trim() }))

// form -> what we send to the server (blank prices become null; destination only for "place" stops)
export function formToPayload(form, status) {
  return {
    title: form.title.trim(),
    summary: form.summary.trim(),
    description: form.description.trim(),
    pricePerPerson: num(form.pricePerPerson),
    bestSeason: form.bestSeason,
    status,
    media: mediaOut(form.media),
    days: form.days.map((d) => ({
      title: d.title.trim(),
      notes: d.notes.trim(),
      stops: d.stops.map((s) => ({
        type: s.type,
        name: s.name.trim(),
        time: s.time.trim(),
        address: s.address.trim(),
        description: s.description.trim(),
        priceEstimate: num(s.priceEstimate),
        destination: s.type === 'place' && s.destination ? s.destination._id : null,
        media: mediaOut(s.media),
      })),
    })),
  }
}

const badMoney = (text) => {
  const n = num(text)
  return n !== null && (!Number.isFinite(n) || n < 0 || n > 10000000)
}

// Returns { "path": "message" }. `publishing` adds the rule that a published plan needs at least one stop.
export function validateItinerary(form, { publishing = false } = {}) {
  const e = {}
  const t = form.title.trim()
  if (t.length < 3 || t.length > 120) e.title = 'Give your itinerary a title of 3-120 characters'
  if (form.summary.length > 300) e.summary = 'Keep the summary to 300 characters'
  if (form.description.length > 3000) e.description = 'Keep the overview to 3000 characters'
  if (badMoney(form.pricePerPerson)) e.pricePerPerson = 'Enter a price of 0 or more (or leave it blank)'
  if (form.media.length > LIMITS.media) e.media = `You can add up to ${LIMITS.media} photos and videos`
  if (form.days.length > LIMITS.days) e.days = `An itinerary can have up to ${LIMITS.days} days`

  form.days.forEach((d, di) => {
    const dp = `days[${di}]`
    if (d.title.length > 120) e[`${dp}.title`] = 'Keep the day title under 120 characters'
    if (d.notes.length > 1000) e[`${dp}.notes`] = 'Keep the day notes under 1000 characters'
    if (d.stops.length > LIMITS.stopsPerDay) e[`${dp}.stops`] = `A day can have up to ${LIMITS.stopsPerDay} stops`
    d.stops.forEach((s, si) => {
      const sp = `${dp}.stops[${si}]`
      if (!s.name.trim()) e[`${sp}.name`] = 'Give this stop a name'
      else if (s.name.trim().length > 120) e[`${sp}.name`] = 'Keep the name under 120 characters'
      if (s.description.length > 1000) e[`${sp}.description`] = 'Keep the description under 1000 characters'
      if (s.time.length > 40) e[`${sp}.time`] = 'Keep the time short, e.g. "09:00" or "Morning"'
      if (s.address.length > 200) e[`${sp}.address`] = 'Keep the address under 200 characters'
      if (badMoney(s.priceEstimate)) e[`${sp}.priceEstimate`] = 'Enter a price of 0 or more (or leave it blank)'
      if (s.media.length > LIMITS.stopMedia) e[`${sp}.media`] = `You can add up to ${LIMITS.stopMedia} photos and videos per stop`
    })
  })

  if (publishing && !e.days && !form.days.some((d) => d.stops.length)) {
    e.days = 'Add at least one stop to a day before publishing'
  }
  return e
}

// ---- list helpers (immutable) ----
export const move = (list, from, to) => {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
export const replaceAt = (list, index, value) => list.map((x, i) => (i === index ? value : x))
export const removeAt = (list, index) => list.filter((_, i) => i !== index)

// For "you have unsaved changes": compare ignoring the generated keys
export const fingerprint = (form) => JSON.stringify(formToPayload(form, ''))
