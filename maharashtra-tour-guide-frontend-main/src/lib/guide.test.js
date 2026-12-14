import axios from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { LIMITS, emptyForm, fingerprint, formToPayload, itineraryToForm, move, newDay, newStop, removeAt, replaceAt, validateItinerary } from './itineraryForm'
import { profilePayload, toForm, validateProfile } from './profileForm'
import { requestBucket, requestStatus } from './requests'
import { homeFor } from './roleHome'
import { UploadError, kindOf, uploadErrorMessage, uploadMedia } from './upload'
import { itinerary } from '../../tests/fixtures'
import { resetApi } from '../../tests/apiMock.js'

vi.mock('./api', async () => (await import('../../tests/apiMock.js')).apiModule())

const dayFromNow = (n) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d.toISOString() }
const filled = (over = {}) => ({ ...emptyForm(), title: 'A fine trip', ...over })
const withStop = (stop = {}) => { const f = filled(); f.days[0].stops.push({ ...newStop('place'), name: 'Fort', ...stop }); return f }

describe('itinerary form: conversion', () => {
  it('starts with one empty day and no stops', () => {
    const f = emptyForm()
    expect(f.days).toHaveLength(1)
    expect(f.days[0].stops).toEqual([])
  })

  it('server document -> form: populated destinations, null prices, captions and keys', () => {
    const f = itineraryToForm(itinerary({ pricePerPerson: null }))
    expect(f.title).toBe('Two days in the Sahyadris')
    expect(f.pricePerPerson).toBe('')
    expect(f.days).toHaveLength(2)
    expect(f.days[0].stops[0].destination).toEqual({ _id: 'd1', name: 'Raigad Fort' })
    expect(f.days[0].stops[0].priceEstimate).toBe('0')           // free stays "0", not blank
    expect(f.days[1].stops[0].priceEstimate).toBe('')            // unknown stays blank
    expect(f.days[0].stops[2].media[0]).toMatchObject({ type: 'image', url: 'https://example.com/room.jpg', caption: 'Room' })
    const keys = [...f.days.map((d) => d.uid), ...f.days.flatMap((d) => d.stops.map((s) => s.uid))]
    expect(new Set(keys).size).toBe(keys.length)                 // every item has its own key
  })

  it('a destination that is only an id (not populated) is still understood', () => {
    const it = itinerary()
    it.days[0].stops[0].destination = 'abc123'
    expect(itineraryToForm(it).days[0].stops[0].destination._id).toBe('abc123')
  })

  it('form -> payload: trims text, blank prices become null, 0 stays 0, destination only for places, no UI keys', () => {
    const f = filled({ title: '  A fine trip  ', summary: ' s ', pricePerPerson: '', bestSeason: ['winter'] })
    f.media = [{ uid: 'x', type: 'image', url: 'https://u/a.jpg', caption: ' Cover ' }]
    f.days = [{ uid: 'd', title: ' Day one ', notes: '', stops: [
      { ...newStop('place'), name: ' Fort ', priceEstimate: '0', destination: { _id: 'd1', name: 'Fort' } },
      { ...newStop('hotel'), name: 'Resort', priceEstimate: '2500', destination: { _id: 'stale', name: 'Old' } },
      { ...newStop('food'), name: 'Misal', priceEstimate: '' },
    ] }]
    const p = formToPayload(f, 'draft')
    expect(p).toMatchObject({ title: 'A fine trip', summary: 's', pricePerPerson: null, bestSeason: ['winter'], status: 'draft' })
    expect(p.media).toEqual([{ type: 'image', url: 'https://u/a.jpg', caption: 'Cover' }])
    expect(p.days[0].title).toBe('Day one')
    expect(p.days[0].stops.map((s) => [s.name, s.priceEstimate, s.destination])).toEqual([['Fort', 0, 'd1'], ['Resort', 2500, null], ['Misal', null, null]])
    expect(JSON.stringify(p)).not.toMatch(/uid/)
  })

  it('fingerprint changes when content changes, not when only the generated keys differ', () => {
    const a = withStop()
    const same = itineraryToForm(JSON.parse(JSON.stringify({ ...itinerary(), days: formToPayload(a, 'draft').days, media: [], title: a.title, summary: '', description: '', pricePerPerson: null, bestSeason: [] })))
    expect(fingerprint(a)).toBe(fingerprint(same))
    const b = withStop({ name: 'Fort 2' })
    expect(fingerprint(a)).not.toBe(fingerprint(b))
  })
})

describe('itinerary form: validation (same rules and error paths as the server)', () => {
  it('a valid draft has no errors; title is the only hard requirement for a draft', () => {
    expect(validateItinerary(filled())).toEqual({})
    expect(validateItinerary(filled({ title: 'ab' })).title).toBeTruthy()
    expect(validateItinerary(filled({ title: '   ' })).title).toBeTruthy()
    expect(validateItinerary(filled({ title: 'x'.repeat(121) })).title).toBeTruthy()
  })

  it('field limits and prices', () => {
    expect(validateItinerary(filled({ summary: 'x'.repeat(301) })).summary).toBeTruthy()
    expect(validateItinerary(filled({ description: 'x'.repeat(3001) })).description).toBeTruthy()
    expect(validateItinerary(filled({ pricePerPerson: '-1' })).pricePerPerson).toBeTruthy()
    expect(validateItinerary(filled({ pricePerPerson: 'abc' })).pricePerPerson).toBeTruthy()
    expect(validateItinerary(filled({ pricePerPerson: '0' })).pricePerPerson).toBeUndefined()
    expect(validateItinerary(filled({ pricePerPerson: '' })).pricePerPerson).toBeUndefined()
  })

  it('stops are reported at the exact path the server uses', () => {
    const f = filled()
    f.days = [newDay(), newDay()]
    f.days[1].stops = [{ ...newStop('food'), name: 'Misal' }, { ...newStop('hotel'), name: '', priceEstimate: '-5', time: 'x'.repeat(41) }]
    const e = validateItinerary(f)
    expect(Object.keys(e).sort()).toEqual(['days[1].stops[1].name', 'days[1].stops[1].priceEstimate', 'days[1].stops[1].time'])
  })

  it('count limits: days, stops per day, media, media per stop', () => {
    const many = (n, make) => Array.from({ length: n }, make)
    const media = (n) => many(n, (_, i) => ({ uid: `m${i}`, type: 'image', url: `https://u/${i}.jpg`, caption: '' }))
    expect(validateItinerary(filled({ days: many(LIMITS.days + 1, newDay) })).days).toBeTruthy()
    expect(validateItinerary(filled({ days: many(LIMITS.days, newDay) })).days).toBeUndefined()
    const f = filled(); f.days[0].stops = many(LIMITS.stopsPerDay + 1, () => ({ ...newStop(), name: 'S' }))
    expect(validateItinerary(f)['days[0].stops']).toBeTruthy()
    expect(validateItinerary(filled({ media: media(LIMITS.media + 1) })).media).toBeTruthy()
    expect(validateItinerary(filled({ media: media(LIMITS.media) })).media).toBeUndefined()
    const g = withStop(); g.days[0].stops[0].media = media(LIMITS.stopMedia + 1)
    expect(validateItinerary(g)['days[0].stops[0].media']).toBeTruthy()
  })

  it('publishing needs at least one stop somewhere', () => {
    expect(validateItinerary(filled(), { publishing: true }).days).toMatch(/at least one stop/)
    const f = filled(); f.days = [newDay(), newDay()]
    expect(validateItinerary(f, { publishing: true }).days).toBeTruthy()
    expect(validateItinerary(withStop(), { publishing: true })).toEqual({})
    expect(validateItinerary(filled())).toEqual({})                 // a draft may be empty
  })
})

describe('list helpers', () => {
  it('move / replace / remove never mutate and ignore impossible moves', () => {
    const a = ['a', 'b', 'c']
    expect(move(a, 0, 1)).toEqual(['b', 'a', 'c'])
    expect(move(a, 2, 1)).toEqual(['a', 'c', 'b'])
    expect(move(a, 0, -1)).toBe(a)
    expect(move(a, 2, 3)).toBe(a)
    expect(replaceAt(a, 1, 'X')).toEqual(['a', 'X', 'c'])
    expect(removeAt(a, 1)).toEqual(['a', 'c'])
    expect(a).toEqual(['a', 'b', 'c'])
  })
})

describe('guide request helpers', () => {
  const now = new Date(dayFromNow(0))
  it('buckets: only unanswered future requests need an answer; past ones are history', () => {
    expect(requestBucket({ status: 'pending', date: dayFromNow(2) }, now)).toBe('pending')
    expect(requestBucket({ status: 'pending', date: dayFromNow(0) }, now)).toBe('pending')
    expect(requestBucket({ status: 'pending', date: dayFromNow(-1) }, now)).toBe('history')
    expect(requestBucket({ status: 'accepted', date: dayFromNow(3) }, now)).toBe('upcoming')
    expect(requestBucket({ status: 'accepted', date: dayFromNow(-3) }, now)).toBe('history')
    expect(requestBucket({ status: 'rejected', date: dayFromNow(3) }, now)).toBe('history')
    expect(requestBucket({ status: 'cancelled', date: dayFromNow(3) }, now)).toBe('history')
  })
  it('wording is from the guide\'s point of view', () => {
    expect(requestStatus({ status: 'pending', date: dayFromNow(2) }, now).label).toBe('Needs your answer')
    expect(requestStatus({ status: 'pending', date: dayFromNow(-2) }, now).label).toBe('Expired (no answer)')
    expect(requestStatus({ status: 'accepted', date: dayFromNow(2) }, now).label).toBe('Confirmed')
    expect(requestStatus({ status: 'accepted', date: dayFromNow(-2) }, now).label).toBe('Completed')
    expect(requestStatus({ status: 'rejected', date: dayFromNow(2) }, now).label).toBe('You declined')
    expect(requestStatus({ status: 'cancelled', date: dayFromNow(2) }, now).label).toBe('Cancelled by the traveller')
  })
  it('guides and admins land on their dashboards, travellers on the home page', () => {
    expect(homeFor({ role: 'guide' })).toBe('/guide')
    expect(homeFor({ role: 'tourist' })).toBe('/')
    expect(homeFor({ role: 'admin' })).toBe('/admin')
    expect(homeFor(null)).toBe('/')
  })
})

describe('guide profile form', () => {
  const me = { location: 'Pune', speciality: 'Forts', experience: 8, pricePerDay: 2500, languages: ['Marathi', 'Hindi'], bio: 'Hi' }
  it('prefills from the account', () => {
    expect(toForm(me)).toEqual({ location: 'Pune', speciality: 'Forts', experience: '8', pricePerDay: '2500', languages: 'Marathi, Hindi', bio: 'Hi' })
    expect(toForm({})).toMatchObject({ experience: '0', pricePerDay: '0', languages: '', location: '' })
  })
  it('validation', () => {
    expect(validateProfile(toForm(me))).toEqual({})
    expect(Object.keys(validateProfile({ ...toForm(me), location: ' ', speciality: '' })).sort()).toEqual(['location', 'speciality'])
    expect(validateProfile({ ...toForm(me), experience: '61' }).experience).toBeTruthy()
    expect(validateProfile({ ...toForm(me), experience: '1.5' }).experience).toBeTruthy()
    expect(validateProfile({ ...toForm(me), pricePerDay: '-1' }).pricePerDay).toBeTruthy()
    expect(validateProfile({ ...toForm(me), bio: 'x'.repeat(501) }).bio).toBeTruthy()
  })
  it('payload always sends real numbers (a blank means 0) and a clean language list', () => {
    expect(profilePayload({ ...toForm(me), experience: '', pricePerDay: '  ', languages: ' Marathi,, Hindi ,Marathi ' })).toEqual({
      location: 'Pune', speciality: 'Forts', experience: 0, pricePerDay: 0, languages: ['Marathi', 'Hindi'], bio: 'Hi',
    })
  })
})

describe('upload helper', () => {
  const sig = { cloudName: 'demo', apiKey: 'key123', timestamp: 1700000000, folder: 'maharashtra-tour-guide/itineraries/g1', signature: 'sig456', uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload', maxFileSizeMB: 10 }
  const file = (name = 'a.jpg', type = 'image/jpeg', size) => {
    const f = new File(['x'], name, { type })
    if (size) Object.defineProperty(f, 'size', { value: size })
    return f
  }
  beforeEach(() => { resetApi(api); vi.restoreAllMocks() })

  it('recognises photos and videos only', () => {
    expect(kindOf(file('a.jpg', 'image/jpeg'))).toBe('image')
    expect(kindOf(file('a.mp4', 'video/mp4'))).toBe('video')
    expect(kindOf(file('a.pdf', 'application/pdf'))).toBeNull()
    expect(kindOf({})).toBeNull()
  })

  it('signs, then sends the file straight to Cloudinary with the signed fields, and returns the link', async () => {
    api.uploads.sign.mockResolvedValue(sig)
    const post = vi.spyOn(axios, 'post').mockImplementation(async (_url, _body, config) => {
      config.onUploadProgress({ loaded: 50, total: 100 })
      return { data: { secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/x/a.jpg' } }
    })
    const progress = vi.fn()
    const result = await uploadMedia(file(), { onProgress: progress })

    expect(api.uploads.sign).toHaveBeenCalledWith('image')
    const [url, body, config] = post.mock.calls[0]
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo/image/upload')
    expect([...body.keys()].sort()).toEqual(['api_key', 'file', 'folder', 'signature', 'timestamp'])
    expect(body.get('api_key')).toBe('key123')
    expect(body.get('timestamp')).toBe('1700000000')
    expect(body.get('folder')).toBe('maharashtra-tour-guide/itineraries/g1')
    expect(body.get('signature')).toBe('sig456')
    expect(body.get('file').name).toBe('a.jpg')
    expect(config.headers?.Authorization).toBeUndefined()           // our login token is never sent to Cloudinary
    expect(progress).toHaveBeenCalledWith(0.5)
    expect(result).toEqual({ type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/x/a.jpg' })
  })

  it('videos ask for a video signature', async () => {
    api.uploads.sign.mockResolvedValue({ ...sig, maxFileSizeMB: 100, uploadUrl: 'https://api.cloudinary.com/v1_1/demo/video/upload' })
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { secure_url: 'https://res.cloudinary.com/demo/video/upload/v1/x/v.mp4' } })
    expect((await uploadMedia(file('v.mp4', 'video/mp4'))).type).toBe('video')
    expect(api.uploads.sign).toHaveBeenCalledWith('video')
  })

  it('refuses non-media and too-large files before sending anything', async () => {
    const post = vi.spyOn(axios, 'post')
    await expect(uploadMedia(file('doc.pdf', 'application/pdf'))).rejects.toThrow(/not a photo or a video/)
    expect(api.uploads.sign).not.toHaveBeenCalled()
    api.uploads.sign.mockResolvedValue(sig)
    await expect(uploadMedia(file('big.jpg', 'image/jpeg', 11 * 1024 * 1024))).rejects.toThrow(/too large.*10 MB/)
    expect(post).not.toHaveBeenCalled()
  })

  it('a reply without a link is treated as a failure', async () => {
    api.uploads.sign.mockResolvedValue(sig)
    vi.spyOn(axios, 'post').mockResolvedValue({ data: {} })
    await expect(uploadMedia(file())).rejects.toBeInstanceOf(UploadError)
  })

  it('error messages are friendly: not configured, refused by Cloudinary, cancelled, our own', () => {
    expect(uploadErrorMessage({ response: { status: 503, data: { message: 'x' } } })).toMatch(/not set up/)
    expect(uploadErrorMessage({ response: { status: 400, data: { error: { message: 'Invalid Signature' } } } })).toBe('The upload was refused: Invalid Signature')
    expect(uploadErrorMessage({ code: 'ERR_CANCELED' })).toBe('')
    expect(uploadErrorMessage(new UploadError('too big'))).toBe('too big')
    expect(uploadErrorMessage({ code: 'ERR_NETWORK', request: {} })).toMatch(/Cannot reach the server/)
  })
})
