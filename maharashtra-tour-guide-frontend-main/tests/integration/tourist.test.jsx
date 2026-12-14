// Traveller features against the REAL backend (see vitest.integration.config.js).
// Optional: INTEGRATION_MONGO_URI lets one test move a tour date into the past (the API refuses past bookings),
// so the "review after a completed tour" flow can be checked end to end.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import { MongoClient, ObjectId } from 'mongodb'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import App from '../../src/App'
import { AuthProvider } from '../../src/context/AuthProvider'
import { FavoritesProvider } from '../../src/context/FavoritesProvider'
import { TOKEN_KEY } from '../../src/lib/api'

const API = process.env.INTEGRATION_API_URL
const { ADMIN_EMAIL, ADMIN_PASSWORD, INTEGRATION_MONGO_URI } = process.env
const run = Date.now().toString(36)
const PASSWORD = 'Passw0rdX'
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

const http = axios.create({ baseURL: API })
const auth = (t) => ({ headers: { Authorization: `Bearer ${t}` } })
const post = (url, body, token) => http.post(url, body, token && auth(token)).then((r) => r.data)
const put = (url, body, token) => http.put(url, body, auth(token)).then((r) => r.data)
const patch = (url, body, token) => http.patch(url, body, auth(token)).then((r) => r.data)
const get = (url, token) => http.get(url, token && auth(token)).then((r) => r.data)

const signIn = (session) => {
  localStorage.setItem(TOKEN_KEY, session.token)
  localStorage.setItem('mtg_user', JSON.stringify(session.user))
}
const renderApp = (route) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <FavoritesProvider>
          <App />
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>
  )

let admin, guide, otherGuide, tina, tom, dest, itin
let mongo
const register = (name, extra = {}) => post('/auth/register', { name, email: `${name.toLowerCase().replace(/\W+/g, '')}-${run}@test.local`, password: PASSWORD, ...extra })

beforeAll(async () => {
  if (!API) throw new Error('Set INTEGRATION_API_URL, e.g. http://localhost:5000/api')
  const host = new URL(API).hostname
  if (!['localhost', '127.0.0.1'].includes(host) && !process.env.INTEGRATION_ALLOW_REMOTE) throw new Error(`Refusing to run against ${host}: use a local, throw-away backend`)
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (the seeded admin)')

  admin = await post('/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
  dest = await post('/destinations', { name: `Tz${run} Fort`, shortDescription: 'short', description: 'long', category: 'fort', region: 'Konkan', district: 'Testville' }, admin.token)
  guide = await register('Gina Guide', { role: 'guide', location: 'Pune', speciality: 'Forts' })
  otherGuide = await register('Otto Other', { role: 'guide', location: 'Nashik', speciality: 'Temples' })
  tina = await register('Tina Tourist')
  tom = await register('Tom Tourist')
  itin = await post('/itineraries', { title: `Tz${run} Fort trek`, status: 'published', days: [{ title: 'Day', stops: [{ type: 'place', name: 'Fort', destination: dest._id }] }] }, guide.token)
  if (INTEGRATION_MONGO_URI) {
    mongo = new MongoClient(INTEGRATION_MONGO_URI)
    await mongo.connect()
  }
})
afterAll(async () => mongo?.close())

const bookingsOf = (session) => get('/bookings/my-bookings', session.token)

describe('booking through the real pages', () => {
  it('a traveller books an itinerary from its page; the guide receives it with the itinerary attached', async () => {
    signIn(tina)
    renderApp(`/itineraries/${itin._id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Book this itinerary' }))
    fireEvent.change(screen.getByLabelText('Tour date'), { target: { value: day(10) } })
    await userEvent.type(screen.getByLabelText('Where should the guide meet you?'), 'Pune railway station')
    await userEvent.type(screen.getByLabelText(/Message to the guide/), 'Two adults, one child')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('Gina Guide has your request.')).toBeInTheDocument()

    const requests = await get('/bookings/requests', guide.token)
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({ status: 'pending', location: 'Pune railway station', message: 'Two adults, one child', itineraryTitle: `Tz${run} Fort trek` })
    expect(requests[0].itinerary._id).toBe(itin._id)
    expect(requests[0].tourist.email).toContain('tina')
  })

  it('booking the same guide for the same day again shows the server\'s explanation', async () => {
    signIn(tina)
    renderApp(`/itineraries/${itin._id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Book this itinerary' }))
    fireEvent.change(screen.getByLabelText('Tour date'), { target: { value: day(10) } })
    await userEvent.type(screen.getByLabelText('Where should the guide meet you?'), 'Somewhere else')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already have a booking with this guide on that date')
    expect((await bookingsOf(tina))).toHaveLength(1)
  })

  it('My bookings follows the guide\'s decision: pending, then Confirmed', async () => {
    signIn(tina)
    const first = renderApp('/my-bookings')
    const card = (await screen.findByText('Waiting for the guide')).closest('li')
    expect(within(card).getByRole('link', { name: `Tz${run} Fort trek` })).toHaveAttribute('href', `/itineraries/${itin._id}`)
    first.unmount()

    const [booking] = await bookingsOf(tina)
    await put(`/bookings/${booking._id}/status`, { status: 'accepted' }, guide.token)
    renderApp('/my-bookings')
    expect(await screen.findByText('Confirmed')).toBeInTheDocument()
    expect(screen.queryByText('Waiting for the guide')).not.toBeInTheDocument()
  })

  it('cancelling from My bookings changes the booking on the server, and it moves to the Cancelled tab', async () => {
    signIn(tom)
    await post('/bookings', { guideId: guide.user.id, date: day(20), location: 'Pune' }, tom.token)
    renderApp('/my-bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
    expect(await screen.findByRole('tab', { name: /Cancelled & declined \(1\)/ })).toHaveAttribute('aria-selected', 'true')
    expect((await bookingsOf(tom))[0].status).toBe('cancelled')
    // and the day is free to book again
    await post('/bookings', { guideId: guide.user.id, date: day(20), location: 'Pune' }, tom.token)
  })

  it('a guide or admin who opens My bookings is told it is not for them, and the server refuses them too', async () => {
    signIn(guide)
    renderApp('/my-bookings')
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
    await expect(get('/bookings/my-bookings', guide.token)).rejects.toMatchObject({ response: { status: 403 } })
  })

  it('a deactivated guide disappears: their page is "not found" and booking them is refused', async () => {
    const temp = await register('Temp Guide', { role: 'guide', location: 'Pune', speciality: 'X' })
    await patch(`/admin/users/${temp.user.id}/status`, { isActive: false }, admin.token)
    signIn(tina)
    renderApp(`/guides/${temp.user.id}`)
    expect(await screen.findByText('Guide not found', { selector: 'h3' })).toBeInTheDocument()
    await expect(post('/bookings', { guideId: temp.user.id, date: day(5), location: 'Pune' }, tina.token)).rejects.toMatchObject({ response: { status: 404 } })
  })
})

describe('reviews through the real pages', () => {
  const bookingId = {}

  it.skipIf(!INTEGRATION_MONGO_URI)('after a completed tour: write a review from My bookings, see it on the guide page; the rating updates', async () => {
    signIn(tom)
    const b = await post('/bookings', { guideId: otherGuide.user.id, date: day(3), location: 'Nashik' }, tom.token)
    await put(`/bookings/${b._id}/status`, { status: 'accepted' }, otherGuide.token)
    // "time passes": the API refuses past bookings, so move the date back directly in the database
    await mongo.db().collection('bookings').updateOne({ _id: new ObjectId(b._id) }, { $set: { date: new Date(Date.now() - 3 * 864e5) } })
    bookingId.tom = b._id

    const mine = renderApp('/my-bookings')
    await userEvent.click(await screen.findByRole('tab', { name: /Past/ }))
    expect(await screen.findByText('Completed')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '★ Write a review' }))
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }))
    await userEvent.type(screen.getByLabelText(/Your experience/), 'Brilliant temple tour')
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByText('You reviewed this tour')).toBeInTheDocument()
    mine.unmount()

    const g = await get(`/guides/${otherGuide.user.id}`)
    expect(g).toMatchObject({ ratingAverage: 5, ratingCount: 1 })
    renderApp(`/guides/${otherGuide.user.id}`)
    expect(await screen.findByText('Brilliant temple tour')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rated 5.0 out of 5 from 1 review' })).toBeInTheDocument()
  })

  it.skipIf(!INTEGRATION_MONGO_URI)('edit then delete your own review on the guide page; the guide\'s rating follows', async () => {
    signIn(tom)
    renderApp(`/guides/${otherGuide.user.id}`)
    const mine = (await screen.findByText('Brilliant temple tour')).closest('li')
    await userEvent.click(within(mine).getByRole('button', { name: /Edit/ }))
    await userEvent.click(screen.getByRole('radio', { name: '3 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => expect((await get(`/guides/${otherGuide.user.id}`)).ratingAverage).toBe(3))
    expect(await screen.findByRole('img', { name: 'Rated 3.0 out of 5 from 1 review' })).toBeInTheDocument()

    await userEvent.click(within((await screen.findByText('Brilliant temple tour')).closest('li')).getByRole('button', { name: /Delete/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument()
    expect(await get(`/guides/${otherGuide.user.id}`)).toMatchObject({ ratingAverage: 0, ratingCount: 0 })
  })

  it.skipIf(!INTEGRATION_MONGO_URI)('other travellers see Report (not Edit/Delete) on someone else\'s review; the server stops them editing it', async () => {
    const b = await post('/bookings', { guideId: otherGuide.user.id, date: day(4), location: 'Nashik' }, tina.token)
    await put(`/bookings/${b._id}/status`, { status: 'accepted' }, otherGuide.token)
    await mongo.db().collection('bookings').updateOne({ _id: new ObjectId(b._id) }, { $set: { date: new Date(Date.now() - 2 * 864e5) } })
    const review = await post(`/guides/${otherGuide.user.id}/reviews`, { rating: 4, comment: 'Tina says nice' }, tina.token)

    signIn(tom)
    renderApp(`/guides/${otherGuide.user.id}`)
    const li = (await screen.findByText('Tina says nice')).closest('li')
    expect(within(li).getByRole('button', { name: /Report review/ })).toBeInTheDocument()
    expect(within(li).queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
    await expect(put(`/reviews/${review._id}`, { rating: 1 }, tom.token)).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('favourites through the real pages', () => {
  it('save a destination with the heart; it is still saved after a fresh load; the Favourites page lists it; un-saving empties it', async () => {
    signIn(tina)
    const first = renderApp(`/destinations?search=Tz${run}`)
    await userEvent.click(await screen.findByRole('button', { name: `Save Tz${run} Fort to favourites` }))
    await waitFor(async () => expect((await get('/favorites', tina.token)).map((d) => d._id)).toContain(dest._id))
    first.unmount()

    // a brand-new page load: the heart comes back filled, straight from the server
    const second = renderApp(`/destinations/${dest.slug}`)
    expect(await screen.findByRole('button', { name: `Remove Tz${run} Fort from favourites` })).toHaveAttribute('aria-pressed', 'true')
    second.unmount()

    const page = renderApp('/favorites')
    expect(await screen.findByText(`Tz${run} Fort`)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: `Remove Tz${run} Fort from favourites` }))
    expect(await screen.findByText('No favourites yet')).toBeInTheDocument()
    await waitFor(async () => expect(await get('/favorites', tina.token)).toEqual([]))
    page.unmount()
  })

  it('visitors and guides get no working heart; the server refuses guides', async () => {
    const visitor = renderApp(`/destinations?search=Tz${run}`)
    expect(await screen.findByRole('link', { name: `Log in to save Tz${run} Fort` })).toBeInTheDocument()
    visitor.unmount()
    signIn(guide)
    renderApp(`/destinations?search=Tz${run}`)
    await screen.findByText(`Tz${run} Fort`)
    expect(screen.queryByRole('button', { name: /favourites/ })).not.toBeInTheDocument()
    await expect(put(`/favorites/${dest._id}`, {}, guide.token)).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('reporting through the real pages', () => {
  it('a traveller reports an itinerary; it reaches the admin queue with the reporter; reporting twice is explained', async () => {
    signIn(tom)
    renderApp(`/itineraries/${itin._id}`)
    await userEvent.click(await screen.findByRole('button', { name: /Report this itinerary/ }))
    await userEvent.selectOptions(screen.getByLabelText('What is wrong?'), 'not_tourism')
    await userEvent.type(screen.getByLabelText(/More details/), 'Sells phones')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByText(/An admin will review this itinerary/)).toBeInTheDocument()

    const queue = await get('/admin/reports?status=open', admin.token)
    const mine = queue.find((r) => r.targetId === itin._id)
    expect(mine).toMatchObject({ source: 'user', reason: 'not_tourism', details: 'Sells phones', targetLabel: `Tz${run} Fort trek` })
    expect(mine.reporter.email).toContain('tom')

    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    await userEvent.click(screen.getByRole('button', { name: /Report this itinerary/ }))
    await userEvent.selectOptions(screen.getByLabelText('What is wrong?'), 'spam')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already reported')
  })

  it('the guide who owns the itinerary sees no Report or Book button on it', async () => {
    signIn(guide)
    renderApp(`/itineraries/${itin._id}`)
    await screen.findByRole('heading', { level: 1, name: `Tz${run} Fort trek` })
    expect(screen.queryByRole('button', { name: /Report/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Book/ })).not.toBeInTheDocument()
  })
})
