// Renders the REAL app against a REAL running backend (see vitest.integration.config.js).
// It creates throw-away users and content, so only point it at a local, disposable database.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import App from '../../src/App'
import { AuthProvider } from '../../src/context/AuthProvider'
import { FavoritesProvider } from '../../src/context/FavoritesProvider'
import { api, TOKEN_KEY } from '../../src/lib/api'

const API = process.env.INTEGRATION_API_URL
const { ADMIN_EMAIL, ADMIN_PASSWORD, INTEGRATION_CLOUD_NAME } = process.env
const run = Date.now().toString(36)
const PASSWORD = 'Passw0rdX'

const http = axios.create({ baseURL: API })
const post = (url, body, token) => http.post(url, body, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined).then((r) => r.data)
const patch = (url, body, token) => http.patch(url, body, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.data)

const renderApp = (route = '/') =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <FavoritesProvider>
          <App />
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>
  )

let admin, guide, tourist, main, itinerary, draft
const prefix = `Zz${run}`

beforeAll(async () => {
  if (!API) throw new Error('Set INTEGRATION_API_URL, e.g. http://localhost:5000/api')
  const host = new URL(API).hostname
  if (!['localhost', '127.0.0.1'].includes(host) && !process.env.INTEGRATION_ALLOW_REMOTE) {
    throw new Error(`Refusing to run against ${host}: these tests create users and content. Use a local backend with a throw-away database.`)
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (the seeded admin) for the test setup')

  admin = await post('/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })

  // 13 destinations so the list needs 2 pages (page size is 12)
  for (let i = 0; i < 13; i += 1) {
    const created = await post('/destinations', {
      name: `${prefix} Place ${i}`, shortDescription: `Short text ${i}`, description: 'Long description.\nSecond line.',
      category: i < 3 ? 'fort' : 'beach', region: 'Konkan', district: 'Testville',
      ...(i === 0 && { isFeatured: true, bestSeason: ['winter', 'monsoon'], entryFee: 0, timings: '9am-5pm', tips: ['Carry water'], lat: 18.2, lng: 73.4 }),
    }, admin.token)
    if (i === 0) main = created
  }

  guide = await post('/auth/register', { name: `Guide ${run}`, email: `guide-${run}@test.local`, password: PASSWORD, role: 'guide', location: 'Pune', speciality: 'Forts', experience: 5, languages: ['Marathi', 'English'], pricePerDay: 2500, bio: 'Trek and history walks.' })
  tourist = await post('/auth/register', { name: `Tourist ${run}`, email: `tourist-${run}@test.local`, password: PASSWORD })

  const media = INTEGRATION_CLOUD_NAME
    ? [{ type: 'image', url: `https://res.cloudinary.com/${INTEGRATION_CLOUD_NAME}/image/upload/v1/maharashtra-tour-guide/itineraries/${guide.user.id}/a.jpg`, caption: 'Sunrise' }]
    : []
  const days = [
    { title: 'Fort day', notes: 'Start early', stops: [
      { type: 'place', name: 'The main fort', time: '07:00', destination: main._id, priceEstimate: 0 },
      { type: 'food', name: 'Misal breakfast', priceEstimate: 150 },
      { type: 'hotel', name: 'Hill View Resort', address: 'Pachad', priceEstimate: 2500 },
    ] },
    { title: 'Back home', stops: [{ type: 'transport', name: 'Cab to Pune' }] },
  ]
  itinerary = await post('/itineraries', { title: `${prefix} Sahyadri trek`, summary: 'Forts and food.', status: 'published', pricePerPerson: 4500, bestSeason: ['monsoon'], media, days }, guide.token)
  draft = await post('/itineraries', { title: `${prefix} Secret draft`, days }, guide.token)
})

describe('public pages against the real backend', () => {
  it('destinations: real data renders; total comes through CORS (X-Total-Count) so paging works', async () => {
    renderApp(`/destinations?search=${prefix}`)
    expect(await screen.findByText('13 destinations found')).toBeInTheDocument()       // 13 > 12 items: only possible if the header is readable
    // (each card also has a "log in to save" heart link for visitors: count only the card links)
    const cards = () => screen.getAllByRole('link', { name: new RegExp(`${prefix} Place`) }).filter((a) => a.getAttribute('href').startsWith('/destinations/'))
    expect(cards()).toHaveLength(12)
    await userEvent.click(screen.getByRole('button', { name: 'Next →' }))
    await waitFor(() => expect(cards()).toHaveLength(1))
  })

  it('destinations: category filter and typed search both reach the real API', async () => {
    const first = renderApp(`/destinations?search=${prefix}&category=fort`)
    expect(await screen.findByText('3 destinations found')).toBeInTheDocument()
    first.unmount()
    renderApp('/destinations')
    const boxes = screen.getAllByRole('searchbox')
    await userEvent.type(boxes[boxes.length - 1], `${prefix} Place 7`)
    await waitFor(() => expect(screen.getAllByText('1 destination found').length).toBeGreaterThan(0), { timeout: 4000 })
    await userEvent.clear(boxes[boxes.length - 1])
    await userEvent.type(boxes[boxes.length - 1], 'qqqq-no-such-place')
    expect(await screen.findByText('No destinations match', {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it('destination detail: slug route shows fields from the real model, and the itinerary that visits it', async () => {
    renderApp(`/destinations/${main.slug}`)
    expect(await screen.findByRole('heading', { level: 1, name: `${prefix} Place 0` })).toBeInTheDocument()
    expect(screen.getByText('Winter, Monsoon')).toBeInTheDocument()
    expect(screen.getByText('Free')).toBeInTheDocument()
    expect(screen.getByText('9am-5pm')).toBeInTheDocument()
    expect(screen.getByText('Carry water')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Google Maps/ })).toHaveAttribute('href', expect.stringContaining('18.2,73.4'))
    expect(await screen.findByText(`Itineraries that include ${prefix} Place 0`)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(`${prefix} Sahyadri trek`) })).toHaveAttribute('href', `/itineraries/${itinerary._id}`)
  })

  it('destination detail: unknown slug -> not found page', async () => {
    renderApp('/destinations/does-not-exist-anywhere')
    expect(await screen.findByText('Destination not found', { selector: 'h3' })).toBeInTheDocument()
  })

  it('guides: list + profile show the real guide, their itinerary, and "no reviews yet"', async () => {
    const list = renderApp(`/guides?search=${encodeURIComponent(`Guide ${run}`)}`)
    const card = await screen.findByRole('link', { name: new RegExp(`Guide ${run}`) })
    expect(card).toHaveAttribute('href', `/guides/${guide.user.id}`)
    expect(within(card).getByText('₹2,500')).toBeInTheDocument()
    expect(within(card).getByText('Marathi')).toBeInTheDocument()
    list.unmount()

    renderApp(`/guides/${guide.user.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: `Guide ${run}` })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: new RegExp(`${prefix} Sahyadri trek`) })).toBeInTheDocument()
    expect(screen.getByText('No reviews yet')).toBeInTheDocument()
    expect(screen.queryByText(/hasn't written a bio/)).not.toBeInTheDocument()
  })

  it('guide profile: unknown id and malformed id both give a friendly not-found page', async () => {
    const unknown = renderApp('/guides/000000000000000000000000')
    expect(await screen.findByText('Guide not found', { selector: 'h3' })).toBeInTheDocument()
    unknown.unmount()
    renderApp('/guides/not-an-id')
    expect(await screen.findByText('Guide not found', { selector: 'h3' })).toBeInTheDocument()
  })

  it('itineraries: the published plan is listed and its page shows the whole plan; a destination stop links to the destination', async () => {
    const list = renderApp(`/itineraries?search=${prefix}`)
    expect(await screen.findByText('1 itinerary found')).toBeInTheDocument()             // the draft is not listed
    expect(screen.queryByText(new RegExp(`${prefix} Secret draft`))).not.toBeInTheDocument()
    list.unmount()

    renderApp(`/itineraries/${itinerary._id}`)
    expect(await screen.findByRole('heading', { level: 1, name: `${prefix} Sahyadri trek` })).toBeInTheDocument()
    const plan = await screen.findByRole('region', { name: 'Day by day plan' })
    expect(within(plan).getByText('Day 1')).toBeInTheDocument()
    expect(within(plan).getByText('Day 2')).toBeInTheDocument()
    expect(within(plan).getByText('Misal breakfast')).toBeInTheDocument()
    expect(within(plan).getByText('₹150')).toBeInTheDocument()
    expect(within(plan).getByText('/ night')).toBeInTheDocument()
    expect(within(plan).getByRole('link', { name: new RegExp(`View ${prefix} Place 0`) })).toHaveAttribute('href', `/destinations/${main.slug}`)
    expect(screen.getByText('₹4,500 per person')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(`Guide ${run}`) })).toHaveAttribute('href', `/guides/${guide.user.id}`)
    if (INTEGRATION_CLOUD_NAME) expect(screen.getByAltText('Sunrise')).toBeInTheDocument()
  })

  it('itineraries: a draft is "not found" for the public (server hides it), but the owner can open it', async () => {
    const anonymous = renderApp(`/itineraries/${draft._id}`)
    expect(await screen.findByText('Itinerary not found', { selector: 'h3' })).toBeInTheDocument()
    anonymous.unmount()

    localStorage.setItem(TOKEN_KEY, guide.token)
    localStorage.setItem('mtg_user', JSON.stringify(guide.user))
    renderApp(`/itineraries/${draft._id}`)
    expect(await screen.findByText(/Draft: only you can see this/)).toBeInTheDocument()
  })

  it('home: sections fill from the real API', async () => {
    renderApp('/')
    expect(await screen.findByText('Featured destinations')).toBeInTheDocument()
    expect(await screen.findByText('Fresh itineraries')).toBeInTheDocument()
    expect(await screen.findByText('Top-rated local guides')).toBeInTheDocument()
  })
})

describe('accounts against the real backend', () => {
  it('register through the form (tourist): account is created, signed in, navbar shows it', async () => {
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), `Newcomer ${run}`)
    await userEvent.type(screen.getByLabelText('Email'), `new-${run}@test.local`)
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(`Newcomer ${run}`)).toBeInTheDocument()
    expect(screen.getByText('tourist')).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeTruthy()
    expect((await api.auth.me()).email).toBe(`new-${run}@test.local`)
  })

  it('register through the form (guide): profile fields reach the server and appear in the guide list', async () => {
    renderApp('/register')
    await userEvent.click(screen.getByLabelText(/I'm a local guide/))
    await userEvent.type(screen.getByLabelText('Full name'), `Form Guide ${run}`)
    await userEvent.type(screen.getByLabelText('Email'), `formguide-${run}@test.local`)
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.type(screen.getByLabelText('City or area you guide in'), 'Nashik')
    await userEvent.type(screen.getByLabelText('Speciality'), 'Temples')
    await userEvent.type(screen.getByLabelText('Years of experience'), '4')
    await userEvent.type(screen.getByLabelText('Languages you speak'), 'Marathi, Hindi')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(`Form Guide ${run}`)).toBeInTheDocument()
    const { items } = await api.guides.list({ search: `Form Guide ${run}` })
    expect(items[0]).toMatchObject({ location: 'Nashik', speciality: 'Temples', experience: 4, languages: ['Marathi', 'Hindi'] })
  })

  it('register: an email that is already taken shows the server message', async () => {
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), 'Someone Else')
    await userEvent.type(screen.getByLabelText('Email'), `tourist-${run}@test.local`)
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('User already exists')).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('register: a server-side validation error lands under the right field', async () => {
    renderApp('/register')
    await userEvent.type(screen.getByLabelText('Full name'), 'Edge Case')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.c')               // passes the quick check, rejected by the server
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('login: wrong password shows the server message; correct password signs in', async () => {
    renderApp('/login')
    await userEvent.type(screen.getByLabelText('Email'), `tourist-${run}@test.local`)
    await userEvent.type(screen.getByLabelText('Password'), 'WrongPass1')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
    await userEvent.clear(screen.getByLabelText('Password'))
    await userEvent.type(screen.getByLabelText('Password'), PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText(`Tourist ${run}`)).toBeInTheDocument()
  })

  it('a saved login survives a reload (verified with /auth/me) and Log out clears it', async () => {
    localStorage.setItem(TOKEN_KEY, tourist.token)
    renderApp('/')
    expect(await screen.findByText(`Tourist ${run}`)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('a garbage token is rejected by the server and cleared', async () => {
    localStorage.setItem(TOKEN_KEY, 'not-a-real-token')
    localStorage.setItem('mtg_user', JSON.stringify({ id: 'x', name: 'Fake Person', email: 'f@f.f', role: 'admin' }))
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.queryByText('Fake Person')).not.toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('an admin deactivating a user locks their saved login out on the next visit', async () => {
    const victim = await post('/auth/register', { name: `Victim ${run}`, email: `victim-${run}@test.local`, password: PASSWORD })
    localStorage.setItem(TOKEN_KEY, victim.token)
    localStorage.setItem('mtg_user', JSON.stringify(victim.user))
    await patch(`/admin/users/${victim.user.id}/status`, { isActive: false }, admin.token)
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })
})
