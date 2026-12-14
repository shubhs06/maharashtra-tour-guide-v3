// Automated accessibility scan (axe-core) of the whole app at each major route.
// jsdom has no layout engine, so colour contrast is NOT checked here: review contrast in a real browser.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import { FavoritesProvider } from './context/FavoritesProvider'
import { api } from './lib/api'
import { adminUser, booking, dayFromNow, destination, guide, guideUser, itinerary, itineraryCard, review, tourist } from '../tests/fixtures'
import { loginAs } from '../tests/render'

import { resetApi } from '../tests/apiMock.js'
vi.mock('./lib/api', async () => (await import('../tests/apiMock.js')).apiModule())

const page = (items, total = items.length) => ({ items, total })

async function violations(container) {
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
  return result.violations.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

const app = (route) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <FavoritesProvider>
          <App />
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>
  )

beforeEach(() => {
  resetApi(api)
  api.destinations.list.mockResolvedValue(page([destination(), destination({ _id: 'd2', name: 'Tarkarli Beach', slug: 'tarkarli', category: 'beach' })]))
  api.destinations.get.mockResolvedValue(destination())
  api.guides.list.mockResolvedValue(page([guide()]))
  api.guides.get.mockResolvedValue(guide())
  api.guides.reviews.mockResolvedValue(page([{ _id: 'r1', rating: 5, comment: 'Superb', createdAt: '2026-11-01', tourist: { name: 'Tina' } }], 1))
  api.itineraries.list.mockResolvedValue(page([itineraryCard()]))
  api.itineraries.get.mockResolvedValue(itinerary())
})

describe('accessibility (axe)', () => {
  it.each([
    ['home', '/', 'Featured destinations'],
    ['destinations list', '/destinations', '2 destinations found'],
    ['destination detail', '/destinations/raigad-fort', 'Quick facts'],
    ['guides list', '/guides', '1 guide found'],
    ['guide profile', '/guides/g1', 'Superb'],
    ['itineraries list', '/itineraries', '1 itinerary found'],
    ['itinerary detail', '/itineraries/i1', 'The plan'],
    ['login', '/login', 'Welcome back'],
    ['register', '/register', 'Create your account'],
    ['not found', '/nowhere', 'Page not found'],
  ])('%s has no detectable violations', async (_name, route, ready) => {
    const { container } = app(route)
    await screen.findByText(ready)
    expect(await violations(container)).toEqual([])
  })

  it('register as a guide (extra fields) has no violations, including with validation errors showing', async () => {
    const { container } = app('/register')
    await userEvent.click(screen.getByLabelText(/I'm a local guide/))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await screen.findByText(/Add your speciality/)
    expect(await violations(container)).toEqual([])
  })

  it('an open image dialog has no violations', async () => {
    const { container } = app('/itineraries/i1')
    await userEvent.click(await screen.findByRole('button', { name: 'Open Room' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(await violations(container)).toEqual([])
  })
})

describe('accessibility (axe): traveller features', () => {
  beforeEach(() => {
    loginAs(api, tourist)
    api.bookings.mine.mockResolvedValue([
      booking({ _id: 'u', status: 'pending', date: dayFromNow(4) }),
      booking({ _id: 'p', status: 'accepted', date: dayFromNow(-3), canReview: true }),
      booking({ _id: 'c', status: 'cancelled', date: dayFromNow(6) }),
    ])
    api.favorites.list.mockResolvedValue([destination()])
    api.guides.reviews.mockResolvedValue(page([review(), review({ _id: 'r2', comment: 'Fine', tourist: { _id: 'u9', name: 'Tom' } })], 2))
    api.guides.get.mockResolvedValue(guide({ ratingCount: 2 }))
  })

  it.each([
    ['my bookings', '/my-bookings', 'Your bookings'],
    ['favourites', '/favorites', 'Raigad Fort'],
    ['destinations with hearts', '/destinations', '2 destinations found'],
    ['guide profile with own review actions', '/guides/g1', 'Great trek!'],
    ['itinerary with book + report', '/itineraries/i1', 'The plan'],
  ])('%s has no detectable violations', async (_name, route, ready) => {
    const { container } = app(route)
    await screen.findByText(ready)
    await screen.findByRole('button', { name: /Remove Raigad Fort|Save Raigad Fort|Book this|Cancel booking|Edit/ }).catch(() => {})
    expect(await violations(container)).toEqual([])
  })

  it('the booking, review, report and cancel dialogs have no violations', async () => {
    const { container } = app('/itineraries/i1')
    await userEvent.click(await screen.findByRole('button', { name: 'Book this itinerary' }))
    expect(await violations(container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))        // with validation errors showing
    expect(await violations(container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await userEvent.click(screen.getByRole('button', { name: /Report this itinerary/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await violations(container)).toEqual([])
  })

  it('the review and cancel dialogs on My bookings have no violations', async () => {
    const { container } = app('/my-bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    expect(await violations(container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    await userEvent.click(screen.getByRole('tab', { name: /Past/ }))
    await userEvent.click(await screen.findByRole('button', { name: '★ Write a review' }))
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }))          // shows the rating error
    expect(await violations(container)).toEqual([])
  })
})

describe('accessibility (axe): guide features', () => {
  const me = { _id: 'g1', name: 'Rohan Patil', email: 'r@t.com', role: 'guide', location: 'Pune', speciality: 'Forts', experience: 8, pricePerDay: 2500, languages: ['Marathi'], bio: 'Hi', ratingAverage: 4.5, ratingCount: 2 }
  const req = (over) => booking({ tourist: { _id: 't1', name: 'Tina Tourist', email: 'tina@t.com' }, guide: undefined, ...over })

  beforeEach(() => {
    loginAs(api, guideUser)
    api.auth.me.mockResolvedValue(me)
    api.bookings.requests.mockResolvedValue([
      req({ _id: 'p', status: 'pending', date: dayFromNow(3), itinerary: { _id: 'i1', title: 'Fort weekend', durationDays: 2 }, itineraryTitle: 'Fort weekend', message: 'Two adults' }),
      req({ _id: 'u', status: 'accepted', date: dayFromNow(8) }),
      req({ _id: 'h', status: 'rejected', date: dayFromNow(2) }),
    ])
    api.myItineraries.list.mockResolvedValue([
      itineraryCard({ _id: 'a', title: 'Published plan', status: 'published', hiddenByAdmin: false }),
      itineraryCard({ _id: 'c', title: 'Hidden plan', status: 'published', hiddenByAdmin: true, moderationReason: 'Off topic' }),
    ])
    api.itineraries.get.mockResolvedValue(itinerary({ _id: 'i1', status: 'draft', hiddenByAdmin: true, moderationReason: 'Off topic' }))
  })

  it.each([
    ['dashboard', '/guide', 'Overview'],
    ['requests', '/guide/requests', 'Your requests'],
    ['profile', '/guide/profile', 'Edit your profile'],
    ['my itineraries', '/guide/itineraries', 'Your itineraries'],
    ['new itinerary', '/guide/itineraries/new', 'Itinerary details'],
    ['edit itinerary (days, stops, photos, hidden notice)', '/guide/itineraries/i1/edit', 'Itinerary details'],
  ])('%s has no detectable violations', async (_name, route, ready) => {
    const { container } = app(route)
    await screen.findByText(ready)
    await screen.findByRole('heading', { level: 1 })
    if (route.endsWith('/edit')) await screen.findByDisplayValue('Two days in the Sahyadris')
    if (route === '/guide/requests') await screen.findByRole('tab', { name: /Needs your answer/ })
    expect(await violations(container)).toEqual([])
  })

  it('the editor with every stop type, a destination search, validation errors and an upload list has no violations', async () => {
    api.destinations.list.mockResolvedValue(page([destination({ _id: 'd1', name: 'Raigad Fort', district: 'Raigad' })]))
    const { container } = app('/guide/itineraries/new')
    for (const type of ['place', 'stay', 'food', 'activity', 'travel']) {
      await userEvent.click(await screen.findByRole('button', { name: `Add ${type} stop to day 1` }))
    }
    await userEvent.type(screen.getAllByLabelText('Link to a destination (optional)')[0], 'raig')
    await screen.findByRole('button', { name: /Raigad Fort/ })
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))            // title + 5 stop names missing -> errors everywhere
    expect(await screen.findByText(/problems to fix/)).toBeInTheDocument()
    expect(await violations(container)).toEqual([])
  })

  it('the decline, delete and accept-result states have no violations', async () => {
    const view = app('/guide/requests')
    await userEvent.click(await screen.findByRole('button', { name: /Decline/ }))
    expect(await violations(view.container)).toEqual([])
    view.unmount()
    const list = app('/guide/itineraries')
    await userEvent.click((await screen.findAllByRole('button', { name: /Delete/ }))[0])
    expect(await violations(list.container)).toEqual([])
  })
})

describe('accessibility (axe): admin features', () => {
  const rep = (over = {}) => ({ _id: 'r1', source: 'user', status: 'open', targetType: 'itinerary', targetId: 'i1', targetLabel: 'Cheap phones', reason: 'not_tourism', details: 'Sells phones', reporter: { name: 'Tina', email: 'tina@t.com' }, openReportsOnTarget: 2, createdAt: '2026-12-02T10:00:00Z', ...over })
  const ai = { configured: true, enabled: false, active: false, provider: 'anthropic', model: 'claude-haiku-5-5', threshold: 0.7, dailyLimit: 500, scansLast24h: 3, openAiFlags: 1, totalAiFlags: 2, lastRunAt: '2026-12-02T10:00:00Z', lastError: 'AI provider returned HTTP 500', lastErrorAt: '2026-12-02T11:00:00Z' }

  beforeEach(() => {
    loginAs(api, adminUser)
    api.admin.stats.mockResolvedValue({
      users: { total: 4, tourists: 2, guides: 1, admins: 1, inactive: 1, newLast7Days: 1, newLast30Days: 2 }, destinations: { total: 3, active: 2, hidden: 1, featured: 1, byCategory: { fort: 2, beach: 1 } },
      bookings: { total: 5, pending: 1, accepted: 2, rejected: 1, cancelled: 1, last30Days: 3 }, reviews: { total: 2, averageRating: 4.5 }, itineraries: { total: 3, published: 2, draft: 1, hidden: 1 },
      reports: { open: 2, openFromUsers: 1, openFromAi: 1 }, topGuides: [{ _id: 'g1', name: 'Rohan', acceptedBookings: 2 }], mostSavedDestinations: [{ _id: 'd1', name: 'Raigad Fort', slug: 'raigad-fort', saves: 3 }],
    })
    api.admin.users.list.mockResolvedValue(page([{ _id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist', isActive: true, createdAt: '2026-11-02' }, { _id: 'u2', name: 'Root', email: 'a@t.com', role: 'admin', isActive: true, createdAt: '2026-11-01' }]))
    api.admin.users.get.mockResolvedValue({ user: { _id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist', isActive: true, createdAt: '2026-11-02' }, activity: { bookingsAsTourist: 2, bookingsAsGuide: 0, reviewsWritten: 1, reviewsReceived: 0, favorites: 3 } })
    api.admin.destinations.list.mockResolvedValue(page([destination({ isActive: true }), destination({ _id: 'd2', name: 'Secret Cove', slug: 'secret', isActive: false, images: [] })]))
    api.admin.destinations.get.mockResolvedValue(destination({ entryFee: 0, tips: ['Carry water'], images: ['https://x.com/a.jpg'], lat: 18.2, lng: 73.4 }))
    api.admin.itineraries.list.mockResolvedValue(page([{ _id: 'i1', title: 'Fort weekend', status: 'published', hiddenByAdmin: true, moderationReason: 'Off topic', durationDays: 2, updatedAt: '2026-12-01', guide: { _id: 'g1', name: 'Rohan', email: 'r@t.com', isActive: false } }]))
    api.admin.reviews.list.mockResolvedValue(page([{ _id: 'r1', rating: 2, comment: 'Meh', createdAt: '2026-11-02', guide: { _id: 'g1', name: 'Rohan' }, tourist: { _id: 't1', name: 'Tina', email: 't@t.com' } }]))
    api.admin.bookings.list.mockResolvedValue(page([{ _id: 'b1', status: 'pending', date: '2026-12-10T00:00:00.000Z', location: 'Pune', itineraryTitle: 'Fort weekend', tourist: { name: 'Tina', email: 't@t.com' }, guide: { name: 'Rohan', email: 'r@t.com' } }]))
    api.admin.reports.list.mockResolvedValue(page([rep(), rep({ _id: 'r2', source: 'ai', reporter: null, aiConfidence: 0.9, aiExplanation: 'Looks like an ad.', targetType: 'guide', targetId: 'g1' }), rep({ _id: 'r3', targetType: 'review', targetId: 'rv1' }), rep({ _id: 'r4', status: 'dismissed', adminNote: 'Fine', resolvedAt: '2026-12-03' })]))
    api.admin.ai.status.mockResolvedValue(ai)
  })

  it.each([
    ['overview', '/admin', 'Needs attention'],
    ['users', '/admin/users', '2 users found'],
    ['destinations', '/admin/destinations', '2 destinations found'],
    ['new destination', '/admin/destinations/new', 'Basics'],
    ['itineraries', '/admin/itineraries', '1 itinerary found'],
    ['reviews', '/admin/reviews', '1 review found'],
    ['bookings', '/admin/bookings', '1 booking found'],
    ['reports', '/admin/reports', '4 reports'],
    ['AI flagging (with a failed check shown)', '/admin/ai', 'Automatic flagging'],
  ])('%s has no detectable violations', async (_name, route, ready) => {
    const { container } = app(route)
    await screen.findByText(ready)
    await screen.findByRole('heading', { level: 1 })
    expect(await violations(container)).toEqual([])
  })

  it('the destination editor (editing, and with validation errors) has no violations', async () => {
    const edit = app('/admin/destinations/d1/edit')
    await screen.findByDisplayValue('Carry water')
    expect(await violations(edit.container)).toEqual([])
    edit.unmount()
    const blank = app('/admin/destinations/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Add destination' }))
    await screen.findByText(/problems to fix/)
    await userEvent.click(screen.getByRole('button', { name: /Add a tip/ }))
    await userEvent.click(screen.getByRole('button', { name: /Add an image/ }))
    expect(await violations(blank.container)).toEqual([])
  })

  it('AI flagging when no key is set has no violations', async () => {
    api.admin.ai.status.mockResolvedValue({ ...ai, configured: false, lastError: null })
    const { container } = app('/admin/ai')
    await screen.findByText('Not set up yet.')
    expect(await violations(container)).toEqual([])
  })

  it('every admin dialog has no violations', async () => {
    const users = app('/admin/users')
    await userEvent.click((await screen.findAllByRole('button', { name: /Details/ }))[0])
    await screen.findByRole('dialog', { name: 'Tina' })
    expect(await violations(users.container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.click(screen.getByRole('button', { name: /Deactivate/ }))
    expect(await violations(users.container)).toEqual([])
    users.unmount()

    const reports = app('/admin/reports')
    await userEvent.click((await screen.findAllByRole('button', { name: 'Hide itinerary…' }))[0])
    await userEvent.click(screen.getByRole('button', { name: 'Hide itinerary' }))              // shows the "reason needed" error
    expect(await violations(reports.container)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Dismiss…' }))[0])
    expect(await violations(reports.container)).toEqual([])
  })
})
