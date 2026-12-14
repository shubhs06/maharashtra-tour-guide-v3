import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, TOKEN_KEY } from '../lib/api'
import { renderAt } from '../../tests/render'
import { destination, guide, httpError, itinerary, itineraryCard } from '../../tests/fixtures'
import Destinations from './Destinations'
import DestinationDetail from './DestinationDetail'
import Guides from './Guides'
import GuideDetail from './GuideDetail'
import Itineraries from './Itineraries'
import ItineraryDetail from './ItineraryDetail'
import Home from './Home'
import Login from './Login'
import Register from './Register'

import { resetApi } from '../../tests/apiMock.js'
vi.mock('../lib/api', async () => (await import('../../tests/apiMock.js')).apiModule())

const page = (items, total = items.length) => ({ items, total })
beforeEach(() => {
  resetApi(api)
  api.itineraries.list.mockResolvedValue(page([]))
})

describe('Destinations page', () => {
  it('lists destinations with a count and links to their pages', async () => {
    api.destinations.list.mockResolvedValue(page([destination(), destination({ _id: 'd2', name: 'Tarkarli Beach', slug: 'tarkarli-beach', category: 'beach', isFeatured: false })]))
    renderAt(<Destinations />, { path: '/destinations' })
    expect(await screen.findByText('Raigad Fort')).toBeInTheDocument()
    expect(screen.getByText('2 destinations found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Beaches.*Tarkarli Beach/s })).toHaveAttribute('href', '/destinations/tarkarli-beach')
    expect(api.destinations.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 12 }), expect.anything())
  })

  it('reads filters and page from the URL', async () => {
    api.destinations.list.mockResolvedValue(page([destination()], 30))
    renderAt(<Destinations />, { path: '/destinations', route: '/destinations?category=fort&region=Konkan&page=2' })
    await screen.findByText('Raigad Fort')
    expect(api.destinations.list).toHaveBeenCalledWith({ search: '', category: 'fort', region: 'Konkan', season: '', page: 2, limit: 12 }, expect.anything())
    expect(screen.getByLabelText('Category')).toHaveValue('fort')
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('changing a filter reloads from page 1; going to the next page loads that page', async () => {
    api.destinations.list.mockResolvedValue(page([destination()], 30))
    renderAt(<Destinations />, { path: '/destinations', route: '/destinations?page=3' })
    await screen.findByText('Raigad Fort')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'beach')
    await waitFor(() => expect(api.destinations.list).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'beach', page: 1 }), expect.anything()))
    await userEvent.click(await screen.findByRole('button', { name: 'Next →' }))
    await waitFor(() => expect(api.destinations.list).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'beach', page: 2 }), expect.anything()))
  })

  it('search waits until typing pauses', async () => {
    api.destinations.list.mockResolvedValue(page([destination()]))
    renderAt(<Destinations />, { path: '/destinations' })
    await screen.findByText('Raigad Fort')
    const calls = api.destinations.list.mock.calls.length
    await userEvent.type(screen.getByRole('searchbox'), 'raig')
    expect(api.destinations.list.mock.calls.length).toBe(calls)          // nothing yet: still typing
    await waitFor(() => expect(api.destinations.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'raig' }), expect.anything()), { timeout: 2000 })
    expect(api.destinations.list.mock.calls.length).toBe(calls + 1)      // exactly one extra request
  })

  it('no results + active filter: helpful message and a working "Clear filters"', async () => {
    api.destinations.list.mockResolvedValueOnce(page([])).mockResolvedValue(page([destination()]))
    renderAt(<Destinations />, { path: '/destinations', route: '/destinations?category=beach' })
    expect(await screen.findByText('No destinations match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('Raigad Fort')).toBeInTheDocument()
    expect(screen.getByLabelText('Category')).toHaveValue('')
  })

  it('empty site (no filters): says so, offers no "clear filters"', async () => {
    api.destinations.list.mockResolvedValue(page([]))
    renderAt(<Destinations />, { path: '/destinations' })
    expect(await screen.findByText(/no destinations yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
  })

  it('server problem: shows the error with a working retry', async () => {
    api.destinations.list.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue(page([destination()]))
    renderAt(<Destinations />, { path: '/destinations' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Raigad Fort')).toBeInTheDocument()
  })
})

describe('Destination detail', () => {
  const at = () => renderAt(<DestinationDetail />, { path: '/destinations/:slug', route: '/destinations/raigad-fort' })

  it('shows facts, tips, a map link, and itineraries that visit it', async () => {
    api.destinations.get.mockResolvedValue(destination({ entryFee: 0, timings: '9am-5pm' }))
    api.itineraries.list.mockResolvedValue(page([itineraryCard()]))
    at()
    expect(await screen.findByRole('heading', { level: 1, name: 'Raigad Fort' })).toBeInTheDocument()
    expect(api.destinations.get).toHaveBeenCalledWith('raigad-fort', expect.anything())
    expect(screen.getByText('Winter, Monsoon')).toBeInTheDocument()
    expect(screen.getByText('Free')).toBeInTheDocument()
    expect(screen.getByText('9am-5pm')).toBeInTheDocument()
    expect(screen.getByText('Carry water')).toBeInTheDocument()
    const map = screen.getByRole('link', { name: /Open in Google Maps/ })
    expect(map).toHaveAttribute('href', expect.stringContaining('18.2336,73.44'))
    expect(map).toHaveAttribute('rel', 'noopener noreferrer')
    expect(await screen.findByText('Itineraries that include Raigad Fort')).toBeInTheDocument()
    expect(api.itineraries.list).toHaveBeenCalledWith({ destination: 'd1', limit: 3 }, expect.anything())
  })

  it('missing optional data reads "Not listed" (never "null" or "₹0")', async () => {
    api.destinations.get.mockResolvedValue(destination({ entryFee: null, timings: '', lat: null, lng: null, tips: [] }))
    at()
    await screen.findByRole('heading', { level: 1, name: 'Raigad Fort' })
    expect(screen.getAllByText('Not listed')).toHaveLength(2)
    expect(screen.queryByText(/null/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Google Maps/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Travel tips')).not.toBeInTheDocument()
  })

  it('unknown slug: friendly "not found" page', async () => {
    api.destinations.get.mockRejectedValue(httpError(404, 'Destination not found'))
    at()
    expect(await screen.findByText('Destination not found', { selector: 'h3' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse destinations' })).toHaveAttribute('href', '/destinations')
  })
})

describe('Itinerary detail', () => {
  const at = () => renderAt(<ItineraryDetail />, { path: '/itineraries/:id', route: '/itineraries/i1' })

  it('shows the plan day by day, with typed stops, prices, destination links and media', async () => {
    api.itineraries.get.mockResolvedValue(itinerary())
    at()
    expect(await screen.findByRole('heading', { level: 1, name: 'Two days in the Sahyadris' })).toBeInTheDocument()
    const plan = screen.getByRole('region', { name: 'Day by day plan' })
    expect(within(plan).getByText('Day 1')).toBeInTheDocument()
    expect(within(plan).getByText('Day 2')).toBeInTheDocument()
    expect(within(plan).getByText('Start early')).toBeInTheDocument()
    expect(within(plan).getByText('07:00')).toBeInTheDocument()
    // stop types
    expect(within(plan).getByText('Place')).toBeInTheDocument()
    expect(within(plan).getByText('Food')).toBeInTheDocument()
    expect(within(plan).getByText('Stay')).toBeInTheDocument()
    expect(within(plan).getByText('Travel')).toBeInTheDocument()
    // prices: free / per person / per night / unknown
    expect(within(plan).getByText('Free')).toBeInTheDocument()
    expect(within(plan).getByText('₹150')).toBeInTheDocument()
    expect(within(plan).getByText('₹2,500')).toBeInTheDocument()
    expect(within(plan).getByText('/ night')).toBeInTheDocument()
    // linked destination, address
    expect(within(plan).getByRole('link', { name: /View Raigad Fort/ })).toHaveAttribute('href', '/destinations/raigad-fort')
    expect(within(plan).getByText(/Pachad/)).toBeInTheDocument()
    // guide + price card
    expect(screen.getByText('₹4,500 per person')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Rohan Patil/ })).toHaveAttribute('href', '/guides/g1')
    // media: first item is the image, there is a video thumbnail, and the stop photo opens in a dialog
    expect(screen.getByAltText('Sunrise')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Show video 2 of 2/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open Room' }))
    expect(screen.getByRole('dialog', { name: 'Room' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('clicking the video thumbnail swaps the main viewer to a video player', async () => {
    api.itineraries.get.mockResolvedValue(itinerary())
    const { container } = at()
    await screen.findByRole('heading', { level: 1 })
    expect(container.querySelector('video')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Show video 2 of 2/ }))
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://example.com/v.mp4')
    expect(container.querySelector('video')).toHaveAttribute('controls')
  })

  it('an itinerary with no media or days still renders sensibly', async () => {
    api.itineraries.get.mockResolvedValue(itinerary({ media: [], days: [], durationDays: 0, pricePerPerson: null, description: '', bestSeason: [] }))
    at()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(/hasn't added any days yet/)).toBeInTheDocument()
    expect(screen.getByText('Ask the guide')).toBeInTheDocument()
    expect(screen.getByText('Any time')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Photos and videos' })).not.toBeInTheDocument()
  })

  it('shows owner-only warnings for drafts and admin-hidden plans', async () => {
    api.itineraries.get.mockResolvedValue(itinerary({ status: 'draft', hiddenByAdmin: true }))
    at()
    expect(await screen.findByText(/Draft: only you can see this/)).toBeInTheDocument()
    expect(screen.getByText('Hidden by an admin')).toBeInTheDocument()
  })

  it('hidden/unknown/malformed id: "not found" page', async () => {
    for (const status of [404, 400]) {
      api.itineraries.get.mockRejectedValue(httpError(status, 'nope'))
      const { unmount } = at()
      expect(await screen.findByText('Itinerary not found', { selector: 'h3' })).toBeInTheDocument()
      unmount()
    }
  })
})

describe('Guides pages', () => {
  it('guide list: cards show rating, price and languages; filters go to the API', async () => {
    api.guides.list.mockResolvedValue(page([guide(), guide({ _id: 'g2', name: 'Newbie', ratingCount: 0, ratingAverage: 0, experience: 0, pricePerDay: 0, languages: [] })]))
    renderAt(<Guides />, { path: '/guides', route: '/guides?location=Pune' })
    expect(await screen.findByText('Rohan Patil')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rated 4.5 out of 5 from 12 reviews' })).toBeInTheDocument()
    expect(screen.getByText('₹2,500')).toBeInTheDocument()
    expect(screen.getByText('New guide')).toBeInTheDocument()
    expect(screen.getByText(/New · no reviews yet/)).toBeInTheDocument()
    expect(api.guides.list).toHaveBeenCalledWith({ search: '', location: 'Pune', page: 1, limit: 12 }, expect.anything())
  })

  it('guide profile: bio, languages, itineraries and reviews load', async () => {
    api.guides.get.mockResolvedValue(guide())
    api.itineraries.list.mockResolvedValue(page([itineraryCard()]))
    api.guides.reviews.mockResolvedValue(page([{ _id: 'r1', rating: 4, comment: 'Great trek!', createdAt: '2026-11-02T10:00:00Z', tourist: { _id: 't', name: 'Tina' } }], 12))
    renderAt(<GuideDetail />, { path: '/guides/:id', route: '/guides/g1' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Rohan Patil' })).toBeInTheDocument()
    expect(screen.getByText('Trek and history walks.')).toBeInTheDocument()
    expect(screen.getByText('Marathi')).toBeInTheDocument()
    expect(screen.getByText('₹2,500 per day')).toBeInTheDocument()
    expect(await screen.findByText('Two days in the Sahyadris')).toBeInTheDocument()
    expect(await screen.findByText('Great trek!')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '4 out of 5 stars' })).toBeInTheDocument()
    expect(api.itineraries.list).toHaveBeenCalledWith({ guide: 'g1', limit: 6 }, expect.anything())
    // 12 reviews at 5 per page -> pagination, and page 2 is requested
    await userEvent.click(screen.getByRole('button', { name: 'Next →' }))
    await waitFor(() => expect(api.guides.reviews).toHaveBeenLastCalledWith('g1', { page: 2, limit: 5 }, expect.anything()))
  })

  it('a guide without reviews does not call the reviews API', async () => {
    api.guides.get.mockResolvedValue(guide({ ratingCount: 0, ratingAverage: 0 }))
    renderAt(<GuideDetail />, { path: '/guides/:id', route: '/guides/g1' })
    expect(await screen.findByText('No reviews yet')).toBeInTheDocument()
    expect(api.guides.reviews).not.toHaveBeenCalled()
  })

  it('unknown guide: friendly "not found"', async () => {
    api.guides.get.mockRejectedValue(httpError(404, 'Guide not found'))
    renderAt(<GuideDetail />, { path: '/guides/:id', route: '/guides/zzz' })
    expect(await screen.findByText('Guide not found', { selector: 'h3' })).toBeInTheDocument()
  })
})

describe('Itineraries list', () => {
  it('sends trip length and sort to the API and shows cards', async () => {
    api.itineraries.list.mockResolvedValue(page([itineraryCard()], 1))
    renderAt(<Itineraries />, { path: '/itineraries', route: '/itineraries?maxDays=3&sort=shortest' })
    expect(await screen.findByText('Two days in the Sahyadris')).toBeInTheDocument()
    expect(screen.getByText('1 itinerary found')).toBeInTheDocument()
    expect(api.itineraries.list).toHaveBeenCalledWith({ search: '', maxDays: '3', sort: 'shortest', page: 1, limit: 12 }, expect.anything())
    expect(screen.getByText('₹4,500')).toBeInTheDocument()
    expect(screen.getByText('2 days')).toBeInTheDocument()
  })
})

describe('Home', () => {
  it('shows each section that has data and hides empty ones (a new site stays clean)', async () => {
    api.destinations.list.mockResolvedValue(page([destination()]))
    api.guides.list.mockResolvedValue(page([]))
    api.itineraries.list.mockResolvedValue(page([itineraryCard()]))
    renderAt(<Home />, { path: '/' })
    expect(await screen.findByText('Featured destinations')).toBeInTheDocument()
    expect(await screen.findByText('Fresh itineraries')).toBeInTheDocument()
    expect(screen.queryByText('Top-rated local guides')).not.toBeInTheDocument()
    expect(screen.getByText('How it works')).toBeInTheDocument()
    expect(api.destinations.list).toHaveBeenCalledWith({ featured: 'true', limit: 6 }, expect.anything())
  })

  it('the hero search takes you to the destinations page with your query', async () => {
    api.destinations.list.mockResolvedValue(page([]))
    api.guides.list.mockResolvedValue(page([]))
    renderAt(<Home />, { path: '/', extraRoutes: <Route path="/destinations" element={<p>destinations page</p>} /> })
    await userEvent.type(screen.getByLabelText('Search destinations'), 'raigad fort{Enter}')
    expect(await screen.findByText('destinations page')).toBeInTheDocument()
  })
})

describe('Login page', () => {
  const home = <Route path="/" element={<p>home page</p>} />
  const fill = async (email = 't@t.com', pw = 'Passw0rdX') => {
    await userEvent.type(screen.getByLabelText('Email'), email)
    await userEvent.type(screen.getByLabelText('Password'), pw)
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
  }

  it('validates before calling the server', async () => {
    renderAt(<Login />, { path: '/login' })
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
    expect(api.auth.login).not.toHaveBeenCalled()
  })

  it('shows the server message on wrong credentials and stays on the page', async () => {
    api.auth.login.mockRejectedValue(httpError(400, 'Invalid credentials'))
    renderAt(<Login />, { path: '/login', extraRoutes: home })
    await fill()
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
    expect(screen.queryByText('home page')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })

  it('on success goes back to where the visitor came from', async () => {
    api.auth.login.mockResolvedValue({ token: 'tok', user: { id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' } })
    renderAt(<Login />, { path: '/login', route: { pathname: '/login', state: { from: '/guides?x=1' } }, extraRoutes: <Route path="/guides" element={<p>guides page</p>} /> })
    await fill()
    expect(await screen.findByText('guides page')).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok')
  })

  it('already logged in: skips the form', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok')
    localStorage.setItem('mtg_user', JSON.stringify({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' }))
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' })
    renderAt(<Login />, { path: '/login', extraRoutes: home })
    expect(await screen.findByText('home page')).toBeInTheDocument()
  })
})

describe('Register page', () => {
  const home = <Route path="/" element={<p>home page</p>} />
  const basics = async () => {
    await userEvent.type(screen.getByLabelText('Full name'), 'Tina Tourist')
    await userEvent.type(screen.getByLabelText('Email'), 'tina@t.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rdX')
  }

  it('password checklist updates as you type', async () => {
    renderAt(<Register />, { path: '/register' })
    const list = screen.getByRole('list', { name: 'Password requirements' })
    expect(within(list).getByText(/At least 8 characters/).closest('li')).toHaveTextContent('○')
    await userEvent.type(screen.getByLabelText('Password'), 'abcdefg1')
    for (const li of within(list).getAllByRole('listitem')) expect(li).toHaveTextContent('✓')
  })

  it('guide-only fields appear only for the guide role', async () => {
    renderAt(<Register />, { path: '/register' })
    expect(screen.queryByLabelText('Speciality')).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/I'm a local guide/))
    expect(screen.getByLabelText('Speciality')).toBeInTheDocument()
    expect(screen.getByLabelText('Languages you speak')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/I'm a traveller/))
    expect(screen.queryByLabelText('Speciality')).not.toBeInTheDocument()
  })

  it('shows every problem at once and does not call the server', async () => {
    renderAt(<Register />, { path: '/register' })
    await userEvent.click(screen.getByLabelText(/I'm a local guide/))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    for (const msg of [/Name must be/, /valid email/, /Password needs/, /where you guide/, /Add your speciality/]) expect(screen.getByText(msg)).toBeInTheDocument()
    expect(api.auth.register).not.toHaveBeenCalled()
  })

  it('tourist: sends only the basics, then lands on the home page', async () => {
    api.auth.register.mockResolvedValue({ token: 'tok', user: { id: 'u1', name: 'Tina Tourist', email: 'tina@t.com', role: 'tourist' } })
    renderAt(<Register />, { path: '/register', extraRoutes: home })
    await basics()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('home page')).toBeInTheDocument()
    expect(api.auth.register).toHaveBeenCalledWith({ name: 'Tina Tourist', email: 'tina@t.com', password: 'Passw0rdX', role: 'tourist' })
  })

  it('guide: sends profile fields with numbers and a languages list', async () => {
    api.auth.register.mockResolvedValue({ token: 'tok', user: { id: 'u2', name: 'Tina Tourist', email: 'tina@t.com', role: 'guide' } })
    // a new guide lands on their dashboard, not the home page
    renderAt(<Register />, { path: '/register', extraRoutes: [<Route key="h" path="/" element={<p>home page</p>} />, <Route key="g" path="/guide" element={<p>guide dashboard</p>} />] })
    await userEvent.click(screen.getByLabelText(/I'm a local guide/))
    await basics()
    await userEvent.type(screen.getByLabelText('City or area you guide in'), 'Pune')
    await userEvent.type(screen.getByLabelText('Speciality'), 'Forts')
    await userEvent.type(screen.getByLabelText('Years of experience'), '8')
    await userEvent.type(screen.getByLabelText(/Price per day/), '2500')
    await userEvent.type(screen.getByLabelText('Languages you speak'), 'Marathi, Hindi')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('guide dashboard')).toBeInTheDocument()
    expect(screen.queryByText('home page')).not.toBeInTheDocument()
    expect(api.auth.register).toHaveBeenCalledWith(expect.objectContaining({
      role: 'guide', location: 'Pune', speciality: 'Forts', experience: 8, pricePerDay: 2500, languages: ['Marathi', 'Hindi'],
    }))
  })

  it('server-side validation errors are shown under the right fields', async () => {
    api.auth.register.mockRejectedValue(httpError(409, 'User already exists'))
    renderAt(<Register />, { path: '/register', extraRoutes: home })
    await basics()
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert', { name: '' })).toBeInTheDocument()
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('User already exists')

    api.auth.register.mockRejectedValue(httpError(400, 'Email taken', [{ field: 'email', message: 'Enter a valid email' }]))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Please fix the highlighted fields.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument()
  })
})
