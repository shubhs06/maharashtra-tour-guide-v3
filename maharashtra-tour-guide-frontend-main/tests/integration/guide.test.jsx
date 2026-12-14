// Guide features against the REAL backend (see vitest.integration.config.js).
// The only thing not real is Cloudinary itself: its upload endpoint is replaced by a stand-in that checks the
// signature our backend issued, so the rest of the upload path (sign -> form fields -> link -> server validation) runs for real.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import crypto from 'node:crypto'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { AuthProvider } from '../../src/context/AuthProvider'
import { FavoritesProvider } from '../../src/context/FavoritesProvider'
import { TOKEN_KEY } from '../../src/lib/api'

const API = process.env.INTEGRATION_API_URL
const { ADMIN_EMAIL, ADMIN_PASSWORD, INTEGRATION_CLOUD_SECRET } = process.env
const run = Date.now().toString(36)
const PASSWORD = 'Passw0rdX'
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

const http = axios.create({ baseURL: API })
const auth = (t) => ({ headers: { Authorization: `Bearer ${t}` } })
const post = (url, body, token) => http.post(url, body, token && auth(token)).then((r) => r.data)
const put = (url, body, token) => http.put(url, body, auth(token)).then((r) => r.data)
const patch = (url, body, token) => http.patch(url, body, auth(token)).then((r) => r.data)
const del = (url, token) => http.delete(url, auth(token)).then((r) => r.data)
const get = (url, token) => http.get(url, token && auth(token)).then((r) => r.data)

const signIn = (s) => { localStorage.setItem(TOKEN_KEY, s.token); localStorage.setItem('mtg_user', JSON.stringify(s.user)) }
const renderApp = (route) => render(
  <MemoryRouter initialEntries={[route]}>
    <AuthProvider><FavoritesProvider><App /></FavoritesProvider></AuthProvider>
  </MemoryRouter>
)
const register = (name, extra = {}) => post('/auth/register', { name, email: `${name.toLowerCase().replace(/\W+/g, '')}-${run}@test.local`, password: PASSWORD, ...extra })

let admin, guide, tina, tom, dest, bookingItin

beforeAll(async () => {
  if (!API) throw new Error('Set INTEGRATION_API_URL, e.g. http://localhost:5000/api')
  const host = new URL(API).hostname
  if (!['localhost', '127.0.0.1'].includes(host) && !process.env.INTEGRATION_ALLOW_REMOTE) throw new Error(`Refusing to run against ${host}: use a local, throw-away backend`)
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (the seeded admin)')
  admin = await post('/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
  dest = await post('/destinations', { name: `Gz${run} Fort`, shortDescription: 's', description: 'd', category: 'fort', region: 'Konkan', district: 'Testville' }, admin.token)
  guide = await register('Gabe Guide', { role: 'guide', location: 'Pune', speciality: 'Forts', experience: 3, languages: ['Marathi'] })
  tina = await register('Tina Traveller')
  tom = await register('Tom Traveller')
  bookingItin = await post('/itineraries', { title: `Gz${run} Booked plan`, status: 'published', days: [{ stops: [{ type: 'place', name: 'Fort' }] }] }, guide.token)
})
afterEach(() => vi.restoreAllMocks())

const mineOf = (token) => get('/bookings/my-bookings', token)

describe('guide: logging in and answering booking requests (real pages, real server)', () => {
  it('logs in through the form, lands on the dashboard, and sees the request waiting', async () => {
    await post('/bookings', { guideId: guide.user.id, itineraryId: bookingItin._id, date: day(12), location: 'Pune station', message: 'Two adults' }, tina.token)
    renderApp('/login')
    await userEvent.type(screen.getByLabelText('Email'), `gabeguide-${run}@test.local`)
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Gabe' })).toBeInTheDocument()
    expect(await screen.findByText('request needs your answer')).toBeInTheDocument()
    expect(screen.getByText('published itinerary')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Requests' })).toBeInTheDocument()
  })

  it('Accept changes the booking on the server; the traveller sees Confirmed', async () => {
    signIn(guide)
    renderApp('/guide/requests')
    const card = (await screen.findByText('Tina Traveller')).closest('li')
    expect(within(card).getByText('Pune station')).toBeInTheDocument()
    expect(within(card).getByText('Two adults')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: `Gz${run} Booked plan` })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /tina/i })).toHaveAttribute('href', expect.stringContaining('mailto:tina'))
    await userEvent.click(within(card).getByRole('button', { name: /Accept/ }))
    expect(await screen.findByText(/You accepted Tina Traveller's request/)).toBeInTheDocument()
    expect((await mineOf(tina.token))[0].status).toBe('accepted')
    await userEvent.click(await screen.findByRole('tab', { name: /Upcoming tours \(1\)/ }))
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
  })

  it('Decline (with confirmation) changes the booking on the server', async () => {
    await post('/bookings', { guideId: guide.user.id, date: day(14), location: 'Mumbai' }, tom.token)
    signIn(guide)
    renderApp('/guide/requests')
    await userEvent.click(await screen.findByRole('button', { name: /Decline/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, decline' }))
    expect(await screen.findByText(/You declined Tom Traveller's request/)).toBeInTheDocument()
    expect((await mineOf(tom.token))[0].status).toBe('rejected')
  })

  it('if the traveller cancelled while the guide was looking, the server\'s answer is shown', async () => {
    const b = await post('/bookings', { guideId: guide.user.id, date: day(16), location: 'Nashik' }, tom.token)
    signIn(guide)
    renderApp('/guide/requests')
    const accept = await screen.findByRole('button', { name: /Accept/ })
    await put(`/bookings/${b._id}/cancel`, {}, tom.token)                              // meanwhile...
    await userEvent.click(accept)
    expect(await screen.findByRole('alert')).toHaveTextContent('Booking is already cancelled')
    await userEvent.click(await screen.findByRole('tab', { name: /History/ }))
    expect(await screen.findByText('Cancelled by the traveller')).toBeInTheDocument()
  })

  it('travellers cannot open guide pages, and the server refuses their requests too', async () => {
    signIn(tina)
    renderApp('/guide/requests')
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
    await expect(get('/bookings/requests', tina.token)).rejects.toMatchObject({ response: { status: 403 } })
    await expect(post('/itineraries', { title: 'Sneaky plan' }, tina.token)).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('guide: profile', () => {
  it('edits are saved on the server and show on the public guide page', async () => {
    signIn(guide)
    renderApp('/guide/profile')
    const city = await screen.findByLabelText('City or area you guide in')
    await userEvent.clear(city); await userEvent.type(city, 'Nashik')
    await userEvent.clear(screen.getByLabelText('Speciality')); await userEvent.type(screen.getByLabelText('Speciality'), 'Temples & caves')
    await userEvent.clear(screen.getByLabelText('Years of experience'))                 // blank means 0
    await userEvent.type(screen.getByLabelText(/Price per day/), '3000')
    await userEvent.clear(screen.getByLabelText('Languages you speak')); await userEvent.type(screen.getByLabelText('Languages you speak'), 'Marathi, Hindi, ,Marathi')
    await userEvent.type(screen.getByLabelText('About you'), 'Temple walks')
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(await screen.findByText('Your profile has been saved.')).toBeInTheDocument()
    expect(await get(`/guides/${guide.user.id}`)).toMatchObject({ location: 'Nashik', speciality: 'Temples & caves', experience: 0, pricePerDay: 3000, languages: ['Marathi', 'Hindi'], bio: 'Temple walks' })
  })
})

describe('guide: the itinerary builder (real pages, real server)', () => {
  let createdId
  const title = `Gz${run} Fort trek`

  it('builds a plan with a place linked to a real destination, food and a hotel; saves a draft the public cannot see', async () => {
    signIn(guide)
    renderApp('/guide/itineraries/new')
    await userEvent.type(await screen.findByLabelText('Title'), title)
    await userEvent.type(screen.getByLabelText('Price per person (₹)'), '4500')
    await userEvent.click(screen.getByLabelText('Monsoon'))
    await userEvent.type(screen.getByLabelText('Day title (optional)'), 'Fort day')

    await userEvent.click(screen.getByRole('button', { name: 'Add place stop to day 1' }))
    const place = screen.getByRole('group', { name: 'Day 1, stop 1' })
    await userEvent.type(within(place).getByLabelText('Name'), 'The fort')
    await userEvent.type(within(place).getByLabelText('Link to a destination (optional)'), `Gz${run}`)
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`Gz${run} Fort`) }))     // a real search against the real API
    await userEvent.click(screen.getByRole('button', { name: 'Add food stop to day 1' }))
    await userEvent.type(within(screen.getByRole('group', { name: 'Day 1, stop 2' })).getByLabelText('Name'), 'Misal')
    await userEvent.type(within(screen.getByRole('group', { name: 'Day 1, stop 2' })).getByLabelText('Cost per person (₹)'), '150')
    await userEvent.click(screen.getByRole('button', { name: 'Add stay stop to day 1' }))
    await userEvent.type(within(screen.getByRole('group', { name: 'Day 1, stop 3' })).getByLabelText('Name'), 'Hill View Resort')

    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText(/Draft saved\. You can keep working on it\./)).toBeInTheDocument()       // landed on its edit page, with the confirmation
    expect(await screen.findByLabelText('Title')).toHaveValue(title)

    const [mine] = (await get('/itineraries/mine', guide.token)).filter((i) => i.title === title)
    createdId = mine._id
    expect(mine).toMatchObject({ status: 'draft', durationDays: 1, pricePerPerson: 4500, bestSeason: ['monsoon'] })
    const full = await get(`/itineraries/${createdId}`, guide.token)
    expect(full.days[0].stops.map((s) => [s.type, s.name, s.priceEstimate])).toEqual([['place', 'The fort', null], ['food', 'Misal', 150], ['hotel', 'Hill View Resort', null]])
    expect(full.days[0].stops[0].destination._id).toBe(dest._id)
    expect((await get(`/itineraries?search=${encodeURIComponent(title)}`)).length).toBe(0)                  // drafts are not public
  })

  it('Publish makes it public; the public page shows the plan; editing + unpublishing round-trip', async () => {
    signIn(guide)
    renderApp(`/guide/itineraries/${createdId}/edit`)
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/Published\. Travellers can find it now\./)).toBeInTheDocument()
    expect((await get(`/itineraries?search=${encodeURIComponent(title)}`)).map((i) => i._id)).toEqual([createdId])

    await userEvent.clear(screen.getByLabelText('Title'))
    await userEvent.type(screen.getByLabelText('Title'), `${title} v2`)
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText(/Your changes are saved\./)
    expect((await get(`/itineraries/${createdId}`)).title).toBe(`${title} v2`)

    await userEvent.click(screen.getByRole('button', { name: 'Unpublish (save as draft)' }))
    await screen.findByText(/Saved as a draft/)
    await expect(get(`/itineraries/${createdId}`)).rejects.toMatchObject({ response: { status: 404 } })      // gone from the public again
  })

  it('a destination deleted behind the guide\'s back is reported by the server and shown in the form', async () => {
    const temp = await post('/destinations', { name: `Gz${run} Temp`, shortDescription: 's', description: 'd', category: 'beach', region: 'Konkan', district: 'X' }, admin.token)
    signIn(guide)
    renderApp('/guide/itineraries/new')
    await userEvent.type(await screen.findByLabelText('Title'), `${title} orphan`)
    await userEvent.click(screen.getByRole('button', { name: 'Add place stop to day 1' }))
    const place = screen.getByRole('group', { name: 'Day 1, stop 1' })
    await userEvent.type(within(place).getByLabelText('Name'), 'Beach')
    await userEvent.type(within(place).getByLabelText('Link to a destination (optional)'), `Gz${run} Temp`)
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`Gz${run} Temp`) }))
    await del(`/destinations/${temp._id}`, admin.token)
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect((await screen.findAllByText(/linked destinations do not exist/i)).length).toBeGreaterThan(0)       // in the summary and next to the plan
    expect((await get('/itineraries/mine', guide.token)).some((i) => i.title.endsWith('orphan'))).toBe(false)   // nothing half-saved
  })

  it('an admin hiding the plan is explained to the guide (list + editor), and it is gone from the public', async () => {
    await put(`/itineraries/${createdId}`, { status: 'published' }, guide.token)
    await patch(`/admin/itineraries/${createdId}/moderation`, { hidden: true, reason: 'Promotes a non-tourism business' }, admin.token)
    signIn(guide)
    const list = renderApp('/guide/itineraries')
    const row = (await screen.findByRole('heading', { name: `${title} v2` })).closest('li')
    expect(within(row).getByText('Hidden by an admin')).toBeInTheDocument()
    expect(within(row).getByText(/Reason: Promotes a non-tourism business/)).toBeInTheDocument()
    list.unmount()
    renderApp(`/guide/itineraries/${createdId}/edit`)
    expect(await screen.findByText(/Reason: Promotes a non-tourism business/)).toBeInTheDocument()
    await expect(get(`/itineraries/${createdId}`)).rejects.toMatchObject({ response: { status: 404 } })
    // the guide may fix and save it, but cannot bring it back
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }))
    await screen.findByText(/Your changes are saved\./)
    await expect(get(`/itineraries/${createdId}`)).rejects.toMatchObject({ response: { status: 404 } })
  })

  it('Delete from the list removes it on the server', async () => {
    signIn(guide)
    renderApp('/guide/itineraries')
    const row = (await screen.findByRole('heading', { name: `${title} v2` })).closest('li')
    await userEvent.click(within(row).getByRole('button', { name: /Delete/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    await waitFor(async () => expect((await get('/itineraries/mine', guide.token)).some((i) => i._id === createdId)).toBe(false))
  })
})

describe('guide: photo and video upload (Cloudinary replaced by a stand-in)', () => {
  it('signs with the real backend, sends the signed fields, and the real server accepts the resulting link', async () => {
    const seen = []
    vi.spyOn(axios, 'post').mockImplementation(async (url, body, config) => {          // only the upload helper uses the bare axios.post
      const fields = Object.fromEntries([...body.entries()].filter(([k]) => k !== 'file'))
      const file = body.get('file')
      seen.push({ url, fields, fileName: file.name, headers: config?.headers })
      const [, cloud, kind] = url.match(/v1_1\/([^/]+)\/(image|video)\/upload/)
      return { data: { secure_url: `https://res.cloudinary.com/${cloud}/${kind}/upload/v1700000000/${fields.folder}/${file.name}` } }
    })
    signIn(guide)
    renderApp('/guide/itineraries/new')
    await userEvent.type(await screen.findByLabelText('Title'), `Gz${run} Media trip`)
    await userEvent.upload(screen.getByLabelText('Itinerary gallery: choose files'), [new File(['img'], 'sunrise.jpg', { type: 'image/jpeg' }), new File(['vid'], 'walk.mp4', { type: 'video/mp4' })])
    await waitFor(() => expect(screen.getByText('(2/20)')).toBeInTheDocument())
    expect(screen.getByText('Cover')).toBeInTheDocument()

    // what the browser would have sent to Cloudinary
    expect(seen).toHaveLength(2)
    const image = seen.find((s) => s.fileName === 'sunrise.jpg')
    const video = seen.find((s) => s.fileName === 'walk.mp4')
    expect(image.url).toMatch(/^https:\/\/api\.cloudinary\.com\/v1_1\/[^/]+\/image\/upload$/)
    expect(video.url).toMatch(/\/video\/upload$/)
    expect(Object.keys(image.fields).sort()).toEqual(['api_key', 'folder', 'signature', 'timestamp'])
    expect(image.fields.folder).toBe(`maharashtra-tour-guide/itineraries/${guide.user.id}`)        // the guide's own folder
    expect(image.headers?.Authorization).toBeUndefined()                                          // our login token never leaves
    if (INTEGRATION_CLOUD_SECRET) {
      const expected = crypto.createHash('sha1').update(`folder=${image.fields.folder}&timestamp=${image.fields.timestamp}${INTEGRATION_CLOUD_SECRET}`).digest('hex')
      expect(image.fields.signature).toBe(expected)                                                // signed by the real backend
    }

    await userEvent.type(screen.getByLabelText('Caption for image 1'), 'Sunrise')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText(/Draft saved/)).toBeInTheDocument()                             // the real server accepted both links
    const [saved] = (await get('/itineraries/mine', guide.token)).filter((i) => i.title === `Gz${run} Media trip`)
    const full = await get(`/itineraries/${saved._id}`, guide.token)
    expect(full.media.map((m) => [m.type, m.caption])).toEqual([['image', 'Sunrise'], ['video', '']])
    expect(full.media[0].url).toContain(`/itineraries/${guide.user.id}/sunrise.jpg`)
    // and the editor shows what was saved when reopened
    expect(await screen.findByAltText('Sunrise')).toBeInTheDocument()
  })

  it('a stop can carry photos too, and they are saved', async () => {
    vi.spyOn(axios, 'post').mockImplementation(async (url, body) => {
      const [, cloud] = url.match(/v1_1\/([^/]+)\//)
      return { data: { secure_url: `https://res.cloudinary.com/${cloud}/image/upload/v1/${body.get('folder')}/${body.get('file').name}` } }
    })
    signIn(guide)
    renderApp('/guide/itineraries/new')
    await userEvent.type(await screen.findByLabelText('Title'), `Gz${run} Stop photo trip`)
    await userEvent.click(screen.getByRole('button', { name: 'Add stay stop to day 1' }))
    const stop = screen.getByRole('group', { name: 'Day 1, stop 1' })
    await userEvent.type(within(stop).getByLabelText('Name'), 'Resort')
    await userEvent.upload(within(stop).getByLabelText('Photos and videos for this stop: choose files'), new File(['x'], 'room.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(within(stop).getByText('(1/5)')).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByRole('heading', { level: 1, name: 'My itineraries' })
    const [saved] = (await get('/itineraries/mine', guide.token)).filter((i) => i.title === `Gz${run} Stop photo trip`)
    const full = await get(`/itineraries/${saved._id}`)
    expect(full.status).toBe('published')
    expect(full.days[0].stops[0].media[0].url).toContain('/room.jpg')
  })

  it('a link the server did not sign for this guide is rejected by the server (the guard the editor relies on)', async () => {
    const foreign = `https://res.cloudinary.com/anything/image/upload/v1/maharashtra-tour-guide/itineraries/${tina.user.id}/x.jpg`
    await expect(post('/itineraries', { title: 'Borrowed photo', media: [{ type: 'image', url: foreign }] }, guide.token)).rejects.toMatchObject({ response: { status: 400 } })
  })
})
