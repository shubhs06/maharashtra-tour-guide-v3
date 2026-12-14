import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import { FavoritesProvider } from './context/FavoritesProvider'
import { api } from './lib/api'
import { resetApi } from '../tests/apiMock.js'
import { loginAs, renderAt } from '../tests/render'
import { adminUser, destination, guideUser, httpError, tourist } from '../tests/fixtures'
import AdminAI from './pages/admin/AdminAI'
import AdminBookings from './pages/admin/AdminBookings'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminDestinations from './pages/admin/AdminDestinations'
import AdminItineraries from './pages/admin/AdminItineraries'
import AdminReports from './pages/admin/AdminReports'
import AdminReviews from './pages/admin/AdminReviews'
import AdminUsers from './pages/admin/AdminUsers'
import DestinationEditor from './pages/admin/DestinationEditor'

vi.mock('./lib/api', async () => (await import('../tests/apiMock.js')).apiModule())

const page = (items, total = items.length) => ({ items, total })
beforeEach(() => {
  resetApi(api)
  loginAs(api, adminUser)
})

// ----------------------------------------------------------------------------------------- dashboard
const stats = (over = {}) => ({
  users: { total: 40, tourists: 30, guides: 9, admins: 1, inactive: 2, newLast7Days: 5, newLast30Days: 18 },
  destinations: { total: 12, active: 11, hidden: 1, featured: 4, byCategory: { fort: 5, beach: 3, temple: 4 } },
  bookings: { total: 50, pending: 6, accepted: 30, rejected: 4, cancelled: 10, last30Days: 21 },
  reviews: { total: 14, averageRating: 4.3 },
  itineraries: { total: 20, published: 15, draft: 3, hidden: 2 },
  reports: { open: 3, openFromUsers: 2, openFromAi: 1 },
  topGuides: [{ _id: 'g1', name: 'Rohan Patil', acceptedBookings: 9 }],
  mostSavedDestinations: [{ _id: 'd1', name: 'Raigad Fort', slug: 'raigad-fort', saves: 7 }],
  ...over,
})

describe('Admin dashboard', () => {
  it('shows what needs attention (with links that open the right filter) and the platform numbers', async () => {
    api.admin.stats.mockResolvedValue(stats())
    renderAt(<AdminDashboard />, { path: '/admin' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument()
    const reports = screen.getByRole('link', { name: /open reports/ })
    expect(reports).toHaveAttribute('href', '/admin/reports')
    expect(reports).toHaveTextContent('3')
    expect(reports).toHaveTextContent('2 from users, 1 from AI')
    expect(screen.getByRole('link', { name: /hidden itineraries/ })).toHaveAttribute('href', '/admin/itineraries?hidden=true')
    expect(screen.getByRole('link', { name: /deactivated users/ })).toHaveAttribute('href', '/admin/users?status=inactive')
    expect(screen.getByRole('link', { name: /pending bookings/ })).toHaveAttribute('href', '/admin/bookings?status=pending')
    const people = screen.getByRole('heading', { name: 'People' }).closest('section')
    expect(within(people).getByText('Travellers').nextSibling).toHaveTextContent('30')
    expect(within(people).getByText('Joined in the last 7 days').nextSibling).toHaveTextContent('5')
    expect(screen.getByText('Average rating').nextSibling).toHaveTextContent('4.3')
    expect(screen.getByRole('link', { name: 'Rohan Patil' })).toHaveAttribute('href', '/guides/g1')
    expect(screen.getByRole('link', { name: 'Raigad Fort' })).toHaveAttribute('href', '/destinations/raigad-fort')
    expect(screen.getByText('Forts')).toBeInTheDocument()
  })

  it('a quiet platform reads calmly: nothing waiting, empty lists explained, no "NaN"', async () => {
    api.admin.stats.mockResolvedValue(stats({ reports: { open: 0, openFromUsers: 0, openFromAi: 0 }, topGuides: [], mostSavedDestinations: [], reviews: { total: 0, averageRating: 0 }, destinations: { total: 0, active: 0, hidden: 0, featured: 0, byCategory: {} } }))
    const { container } = renderAt(<AdminDashboard />, { path: '/admin' })
    expect(await screen.findByText('Nothing waiting')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /open reports/ })).toHaveTextContent('0')
    expect(screen.getByText('No accepted bookings yet.')).toBeInTheDocument()
    expect(screen.getByText('Nothing saved yet.')).toBeInTheDocument()
    expect(screen.getByText('No destinations yet.')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/NaN|undefined|null/)
  })

  it('errors can be retried', async () => {
    api.admin.stats.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue(stats())
    renderAt(<AdminDashboard />, { path: '/admin' })
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument()
  })
})

// ----------------------------------------------------------------------------------------- users
const user = (over = {}) => ({ _id: 'u1', name: 'Tina Tourist', email: 'tina@t.com', role: 'tourist', isActive: true, createdAt: '2026-11-02T10:00:00Z', ...over })
const users = () => [user(), user({ _id: 'u2', name: 'Gita Guide', email: 'gita@t.com', role: 'guide' }), user({ _id: 'u3', name: 'Root Admin', email: 'root@t.com', role: 'admin' }), user({ _id: 'u4', name: 'Old Timer', email: 'old@t.com', isActive: false })]

describe('Admin: users', () => {
  const show = (route = '/admin/users') => renderAt(<AdminUsers />, { path: '/admin/users', route })
  const row = (name) => screen.getByText(name, { selector: 'p' }).closest('tr')

  it('lists accounts with role and status; admins have no deactivate button', async () => {
    api.admin.users.list.mockResolvedValue(page(users()))
    show()
    await screen.findByText('Tina Tourist', { selector: 'p' })
    expect(screen.getByText('4 users found')).toBeInTheDocument()
    expect(within(row('Gita Guide')).getByText('guide')).toBeInTheDocument()
    expect(within(row('Old Timer')).getByText('Deactivated')).toBeInTheDocument()
    expect(within(row('Tina Tourist')).getByRole('button', { name: /Deactivate/ })).toBeInTheDocument()
    expect(within(row('Old Timer')).getByRole('button', { name: /Reactivate/ })).toBeInTheDocument()
    expect(within(row('Root Admin')).queryByRole('button', { name: /activate/i })).not.toBeInTheDocument()
    expect(within(row('Root Admin')).getByRole('button', { name: /Details/ })).toBeInTheDocument()
  })

  it('filters and paging go to the server and live in the URL', async () => {
    api.admin.users.list.mockResolvedValue(page(users(), 45))
    show('/admin/users?role=guide&status=inactive&page=2')
    await screen.findByText('Tina Tourist', { selector: 'p' })
    expect(api.admin.users.list).toHaveBeenCalledWith({ search: '', role: 'guide', status: 'inactive', page: 2, limit: 20 }, expect.anything())
    expect(screen.getByLabelText('Role')).toHaveValue('guide')
    await userEvent.selectOptions(screen.getByLabelText('Role'), 'tourist')
    await waitFor(() => expect(api.admin.users.list).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'tourist', page: 1 }), expect.anything()))
  })

  it('details show the profile and activity; guides get their guide fields', async () => {
    api.admin.users.list.mockResolvedValue(page(users()))
    api.admin.users.get.mockResolvedValue({ user: { ...user({ _id: 'u2', name: 'Gita Guide', role: 'guide' }), location: 'Pune', speciality: 'Forts', experience: 8, pricePerDay: 2500, languages: ['Marathi', 'Hindi'], ratingAverage: 4.5, ratingCount: 2 }, activity: { bookingsAsTourist: 0, bookingsAsGuide: 7, reviewsWritten: 0, reviewsReceived: 2, favorites: 0 } })
    show()
    await userEvent.click(within(await screen.findByText('Gita Guide', { selector: 'p' }).then((p) => p.closest('tr'))).getByRole('button', { name: /Details/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Gita Guide' })
    expect(within(dialog).getByText('Pune')).toBeInTheDocument()
    expect(within(dialog).getByText('₹2,500 / day')).toBeInTheDocument()
    expect(within(dialog).getByText('4.5 from 2 reviews')).toBeInTheDocument()
    expect(within(dialog).getByText('Booking requests received').nextSibling).toHaveTextContent('7')
    expect(within(dialog).queryByText('Bookings made')).not.toBeInTheDocument()        // not relevant to a guide
    expect(api.admin.users.get).toHaveBeenCalledWith('u2', expect.anything())
  })

  it('deactivating a guide explains the consequences, then reports how many requests were declined', async () => {
    api.admin.users.list.mockResolvedValue(page(users()))
    api.admin.users.setStatus.mockResolvedValue({ user: {}, affectedBookings: 2 })
    show()
    await userEvent.click(within(await screen.findByText('Gita Guide', { selector: 'p' }).then((p) => p.closest('tr'))).getByRole('button', { name: /Deactivate/ }))
    const dialog = screen.getByRole('dialog', { name: 'Deactivate Gita Guide?' })
    expect(within(dialog).getByText(/pending booking requests are declined automatically/)).toBeInTheDocument()
    expect(api.admin.users.setStatus).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }))
    expect(api.admin.users.setStatus).toHaveBeenCalledWith('u2', false)
    expect(await screen.findByText('Gita Guide was deactivated. 2 open bookings declined.')).toBeInTheDocument()
  })

  it('deactivating a traveller says their bookings are cancelled; reactivating needs no confirmation', async () => {
    api.admin.users.list.mockResolvedValue(page(users()))
    api.admin.users.setStatus.mockResolvedValueOnce({ user: {}, affectedBookings: 1 }).mockResolvedValue({ user: {}, affectedBookings: 0 })
    show()
    await userEvent.click(within(await screen.findByText('Tina Tourist', { selector: 'p' }).then((p) => p.closest('tr'))).getByRole('button', { name: /Deactivate/ }))
    expect(screen.getByText(/upcoming pending and accepted bookings are cancelled/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Tina Tourist was deactivated. 1 open booking cancelled.')).toBeInTheDocument()
    await userEvent.click(within(row('Old Timer')).getByRole('button', { name: /Reactivate/ }))
    expect(api.admin.users.setStatus).toHaveBeenLastCalledWith('u4', true)
    expect(await screen.findByText('Old Timer can log in again.')).toBeInTheDocument()
  })

  it('a refusal from the server stays visible in the dialog', async () => {
    api.admin.users.list.mockResolvedValue(page(users()))
    api.admin.users.setStatus.mockRejectedValue(httpError(403, 'Admin accounts cannot be deactivated here'))
    show()
    await userEvent.click(within(await screen.findByText('Tina Tourist', { selector: 'p' }).then((p) => p.closest('tr'))).getByRole('button', { name: /Deactivate/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Admin accounts cannot be deactivated here')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('empty results offer to clear the filters', async () => {
    api.admin.users.list.mockResolvedValue(page([]))
    show('/admin/users?role=guide')
    expect(await screen.findByText('No users match')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })
})

// ----------------------------------------------------------------------------------------- destinations
const dest = (over = {}) => ({ ...destination(), _id: 'd1', isActive: true, images: ['https://x.com/a.jpg'], ...over })

describe('Admin: destinations list', () => {
  const show = (route = '/admin/destinations') => renderAt(<AdminDestinations />, { path: '/admin/destinations', route })
  const row = (name) => screen.getByText(name, { selector: 'p.font-semibold' }).closest('tr')

  it('shows visibility, featured and missing-photo badges; View only for visible ones', async () => {
    api.admin.destinations.list.mockResolvedValue(page([dest(), dest({ _id: 'd2', name: 'Secret Cove', slug: 'secret-cove', isActive: false, isFeatured: false, images: [] })]))
    show()
    await screen.findByText('Secret Cove', { selector: 'p.font-semibold' })
    expect(within(row('Raigad Fort')).getByText('Visible')).toBeInTheDocument()
    expect(within(row('Raigad Fort')).getByText('★ Featured')).toBeInTheDocument()
    expect(within(row('Raigad Fort')).getByRole('link', { name: /View/ })).toHaveAttribute('href', '/destinations/raigad-fort')
    expect(within(row('Secret Cove')).getByText('Hidden')).toBeInTheDocument()
    expect(within(row('Secret Cove')).getByText('No photo')).toBeInTheDocument()
    expect(within(row('Secret Cove')).queryByRole('link', { name: /View/ })).not.toBeInTheDocument()
    expect(within(row('Secret Cove')).getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/admin/destinations/d2/edit')
  })

  it('hide / show changes only visibility; delete asks first', async () => {
    api.admin.destinations.list.mockResolvedValue(page([dest()]))
    api.admin.destinations.update.mockResolvedValue({})
    api.admin.destinations.remove.mockResolvedValue({})
    show()
    await screen.findByText('Raigad Fort', { selector: 'p.font-semibold' })
    await userEvent.click(within(row('Raigad Fort')).getByRole('button', { name: /Hide/ }))
    expect(api.admin.destinations.update).toHaveBeenCalledWith('d1', { isActive: false })
    expect(await screen.findByText('Raigad Fort is now hidden from the public.')).toBeInTheDocument()
    await userEvent.click(within(row('Raigad Fort')).getByRole('button', { name: /Delete/ }))
    expect(screen.getByRole('dialog', { name: 'Delete Raigad Fort?' })).toBeInTheDocument()
    expect(api.admin.destinations.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(api.admin.destinations.remove).toHaveBeenCalledWith('d1')
    expect(await screen.findByText('Raigad Fort was deleted.')).toBeInTheDocument()
  })

  it('filters go to the server; a message passed from the editor is shown; empty states differ', async () => {
    api.admin.destinations.list.mockResolvedValue(page([dest()]))
    const first = show({ pathname: '/admin/destinations', search: '?category=fort&featured=true', state: { flash: 'Raigad Fort was updated.' } })
    expect(await screen.findByText('Raigad Fort was updated.')).toBeInTheDocument()
    expect(api.admin.destinations.list).toHaveBeenCalledWith({ search: '', category: 'fort', region: '', featured: 'true', page: 1, limit: 20 }, expect.anything())
    first.unmount()
    api.admin.destinations.list.mockResolvedValue(page([]))
    show()
    expect(await screen.findByText('No destinations yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a destination' })).toHaveAttribute('href', '/admin/destinations/new')
  })
})

describe('Admin: destination editor', () => {
  const stored = (over = {}) => dest({ entryFee: 0, tips: ['Carry water'], images: ['https://x.com/a.jpg'], lat: 18.2, lng: 73.4, ...over })
  const newOne = () => renderAt(<DestinationEditor />, { path: '/admin/destinations/new', extraRoutes: <Route path="/admin/destinations" element={<p>list page</p>} /> })
  const edit = (id = 'd1') => renderAt(<DestinationEditor />, { path: '/admin/destinations/:id/edit', route: `/admin/destinations/${id}/edit`, extraRoutes: <Route path="/admin/destinations" element={<p>list page</p>} /> })
  const fillRequired = async () => {
    await userEvent.type(screen.getByLabelText('Name'), 'Tarkarli Beach')
    await userEvent.type(screen.getByLabelText('Short description'), 'Clear water.')
    await userEvent.type(screen.getByLabelText('Description'), 'A Konkan beach.')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'beach')
    await userEvent.selectOptions(screen.getByLabelText('Region'), 'Konkan')
    await userEvent.type(screen.getByLabelText('District'), 'Sindhudurg')
  }

  it('an empty form shows every missing required field and sends nothing', async () => {
    newOne()
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    for (const msg of ['Name must be 2-100 characters', 'Add a short description', 'Add a description', 'Choose a category', 'Choose a region', 'Add the district']) expect(screen.getByText(msg)).toBeInTheDocument()
    expect(screen.getByText('6 problems to fix before this can be saved.')).toBeInTheDocument()
    expect(api.admin.destinations.create).not.toHaveBeenCalled()
  })

  it('creates a destination (tips and images as lists, blank fee = unknown) and returns to the list with a message', async () => {
    api.admin.destinations.create.mockResolvedValue({ _id: 'n', name: 'Tarkarli Beach' })
    newOne()
    await fillRequired()
    await userEvent.click(screen.getByLabelText('Winter'))
    await userEvent.click(screen.getByRole('button', { name: /Add a tip/ }))
    await userEvent.type(screen.getByLabelText('Tip 1'), 'Water sports close in monsoon')
    await userEvent.click(screen.getByRole('button', { name: /Add an image/ }))
    await userEvent.type(screen.getByLabelText('Image address 1'), 'https://x.com/beach.jpg')
    await userEvent.click(screen.getByRole('button', { name: /Add an image/ }))
    await userEvent.click(screen.getByRole('button', { name: /Remove image address 2/ }))
    await userEvent.click(screen.getByLabelText('Featured on the home page'))
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    expect(api.admin.destinations.create).toHaveBeenCalledWith({
      name: 'Tarkarli Beach', shortDescription: 'Clear water.', description: 'A Konkan beach.', category: 'beach', region: 'Konkan', district: 'Sindhudurg',
      bestSeason: ['winter'], entryFee: null, timings: '', tips: ['Water sports close in monsoon'], images: ['https://x.com/beach.jpg'], lat: null, lng: null, isFeatured: true, isActive: true,
    })
    expect(await screen.findByText('list page')).toBeInTheDocument()
  })

  it('list rows are limited (tips 15, images 10); bad web addresses and half a coordinate are caught per field', async () => {
    newOne()
    await fillRequired()
    for (let i = 0; i < 10; i += 1) await userEvent.click(screen.getByRole('button', { name: /Add an image/ }))
    expect(screen.getByRole('button', { name: /Add an image/ })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Image address 1'), 'not a url')
    await userEvent.type(screen.getByLabelText('Latitude'), '18.2')
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    expect(screen.getByText('Enter a full web address starting with https://')).toBeInTheDocument()
    expect(screen.getByText('Give both latitude and longitude, or neither')).toBeInTheDocument()
    expect(api.admin.destinations.create).not.toHaveBeenCalled()
  })

  it('server answers are shown: a duplicate name, and field-level problems', async () => {
    api.admin.destinations.create.mockRejectedValueOnce(httpError(409, 'A record with that value already exists'))
    newOne()
    await fillRequired()
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    expect(await screen.findByText('A record with that value already exists')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add destination' })).toBeEnabled()

    api.admin.destinations.create.mockRejectedValueOnce(httpError(400, 'Name is taken in a different form', [{ field: 'name', message: 'Name is taken in a different form' }]))
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true'))
  })

  it('editing loads the destination (also a hidden one), keeps "free" distinct from "unknown", and saves with its id', async () => {
    api.admin.destinations.get.mockResolvedValue(stored({ isActive: false }))
    api.admin.destinations.update.mockResolvedValue({ _id: 'd1', name: 'Raigad Fort' })
    edit()
    expect(await screen.findByLabelText('Name')).toHaveValue('Raigad Fort')
    expect(api.admin.destinations.get).toHaveBeenCalledWith('d1', expect.anything())
    expect(screen.getByLabelText('Entry fee (₹)')).toHaveValue(0)
    expect(screen.getByLabelText('Tip 1')).toHaveValue('Carry water')
    expect(screen.getByLabelText('Visible to the public')).not.toBeChecked()
    await userEvent.click(screen.getByLabelText('Visible to the public'))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.admin.destinations.update).toHaveBeenCalledWith('d1', expect.objectContaining({ name: 'Raigad Fort', entryFee: 0, isActive: true, tips: ['Carry water'], lat: 18.2, lng: 73.4 }))
    expect(await screen.findByText('list page')).toBeInTheDocument()
  })

  it('an unknown destination shows "not found", and a network failure can be retried', async () => {
    api.admin.destinations.get.mockRejectedValue(httpError(404, 'Destination not found'))
    const first = edit('zzz')
    expect(await screen.findByText('Destination not found', { selector: 'h3' })).toBeInTheDocument()
    first.unmount()
    api.admin.destinations.get.mockReset()
    api.admin.destinations.get.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue(stored())
    edit()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Name')).toBeInTheDocument()
  })
})

// ----------------------------------------------------------------------------------------- itineraries (moderation)
const adminItin = (over = {}) => ({
  _id: 'i1', title: 'Fort weekend', status: 'published', hiddenByAdmin: false, moderationReason: '', durationDays: 2, updatedAt: '2026-12-01T10:00:00Z',
  guide: { _id: 'g1', name: 'Rohan Patil', email: 'r@t.com', isActive: true }, ...over,
})

describe('Admin: itineraries', () => {
  const show = (route = '/admin/itineraries') => renderAt(<AdminItineraries />, { path: '/admin/itineraries', route })
  const row = (title) => screen.getByText(title, { selector: 'p.font-semibold' }).closest('tr')

  it('lists plans with guide, status, hidden reason and a deactivated-guide warning', async () => {
    api.admin.itineraries.list.mockResolvedValue(page([
      adminItin(),
      adminItin({ _id: 'i2', title: 'Bad plan', hiddenByAdmin: true, moderationReason: 'Sells phones', guide: { _id: 'g2', name: 'Gone Guide', email: 'g@t.com', isActive: false } }),
      adminItin({ _id: 'i3', title: 'Draft plan', status: 'draft' }),
    ]))
    show()
    await screen.findByText('Bad plan', { selector: 'p.font-semibold' })
    expect(within(row('Fort weekend')).getByText('Published')).toBeInTheDocument()
    expect(within(row('Fort weekend')).getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/itineraries/i1')
    expect(within(row('Bad plan')).getByText('Hidden by admin')).toBeInTheDocument()
    expect(within(row('Bad plan')).getByText('Reason: Sells phones')).toBeInTheDocument()
    expect(within(row('Bad plan')).getByText('Guide deactivated')).toBeInTheDocument()
    expect(within(row('Draft plan')).getByText('Draft')).toBeInTheDocument()
    expect(within(row('Bad plan')).getByRole('button', { name: /Restore/ })).toBeInTheDocument()
    expect(within(row('Bad plan')).queryByRole('button', { name: /Hide/ })).not.toBeInTheDocument()
    expect(within(row('Fort weekend')).getByRole('button', { name: /Hide/ })).toBeInTheDocument()
  })

  it('Hide needs a reason of at least 3 characters, sends it, and confirms', async () => {
    api.admin.itineraries.list.mockResolvedValue(page([adminItin()]))
    api.admin.itineraries.moderate.mockResolvedValue({})
    show()
    await screen.findByText('Fort weekend', { selector: 'p.font-semibold' })
    await userEvent.click(within(row('Fort weekend')).getByRole('button', { name: /Hide/ }))
    const dialog = screen.getByRole('dialog', { name: 'Hide this itinerary' })
    await userEvent.type(within(dialog).getByLabelText(/Reason shown to the guide/), 'ab')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hide itinerary' }))
    expect(within(dialog).getByText(/at least 3 characters/)).toBeInTheDocument()
    expect(api.admin.itineraries.moderate).not.toHaveBeenCalled()
    await userEvent.type(within(dialog).getByLabelText(/Reason shown to the guide/), 'c: not about tourism')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Hide itinerary' }))
    expect(api.admin.itineraries.moderate).toHaveBeenCalledWith('i1', { hidden: true, reason: 'abc: not about tourism' })
    expect(await screen.findByText('"Fort weekend" is now hidden from travellers.')).toBeInTheDocument()
  })

  it('Restore needs no reason; Delete asks first; failures are shown', async () => {
    api.admin.itineraries.list.mockResolvedValue(page([adminItin({ hiddenByAdmin: true, moderationReason: 'x y z' })]))
    api.admin.itineraries.moderate.mockResolvedValueOnce({}).mockRejectedValueOnce(httpError(404, 'Itinerary not found'))
    api.admin.itineraries.remove.mockResolvedValue({})
    show()
    await screen.findByText('Fort weekend', { selector: 'p.font-semibold' })
    await userEvent.click(within(row('Fort weekend')).getByRole('button', { name: /Restore/ }))
    expect(api.admin.itineraries.moderate).toHaveBeenCalledWith('i1', { hidden: false })
    expect(await screen.findByText(/visible to travellers again/)).toBeInTheDocument()
    await userEvent.click(within(row('Fort weekend')).getByRole('button', { name: /Restore/ }))
    expect(await screen.findByText('Itinerary not found')).toBeInTheDocument()

    await userEvent.click(within(row('Fort weekend')).getByRole('button', { name: /Delete/ }))
    expect(api.admin.itineraries.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(api.admin.itineraries.remove).toHaveBeenCalledWith('i1')
  })

  it('filters (status, hidden) go to the server', async () => {
    api.admin.itineraries.list.mockResolvedValue(page([]))
    show('/admin/itineraries?hidden=true&status=published')
    expect(await screen.findByText('No itineraries match')).toBeInTheDocument()
    expect(api.admin.itineraries.list).toHaveBeenCalledWith({ status: 'published', hidden: 'true', page: 1, limit: 20 }, expect.anything())
  })
})

// ----------------------------------------------------------------------------------------- reviews + bookings
describe('Admin: reviews and bookings', () => {
  it('reviews: lists them, filters by rating, and deleting asks first and mentions the rating', async () => {
    api.admin.reviews.list.mockResolvedValue(page([{ _id: 'r1', rating: 2, comment: 'Terrible', createdAt: '2026-11-02T10:00:00Z', guide: { _id: 'g1', name: 'Rohan Patil' }, tourist: { _id: 't1', name: 'Tina', email: 'tina@t.com' } }]))
    api.admin.reviews.remove.mockResolvedValue({})
    renderAt(<AdminReviews />, { path: '/admin/reviews', route: '/admin/reviews?rating=2' })
    expect(await screen.findByText('Terrible')).toBeInTheDocument()
    expect(api.admin.reviews.list).toHaveBeenCalledWith({ rating: '2', page: 1, limit: 20 }, expect.anything())
    expect(screen.getByRole('link', { name: 'Rohan Patil' })).toHaveAttribute('href', '/guides/g1')
    expect(screen.getByRole('img', { name: '2 out of 5 stars' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Delete/ }))
    expect(api.admin.reviews.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(api.admin.reviews.remove).toHaveBeenCalledWith('r1')
    expect(await screen.findByText('The review of Rohan Patil was deleted and their rating was updated.')).toBeInTheDocument()
  })

  it('bookings: a read-only list with plain status names; no action buttons', async () => {
    api.admin.bookings.list.mockResolvedValue(page([
      { _id: 'b1', status: 'rejected', date: '2026-12-10T00:00:00.000Z', location: 'Pune', itineraryTitle: 'Fort weekend', tourist: { name: 'Tina', email: 't@t.com' }, guide: { name: 'Rohan', email: 'r@t.com' } },
      { _id: 'b2', status: 'pending', date: '2026-12-12T00:00:00.000Z', location: 'Mumbai', itineraryTitle: '', tourist: { name: 'Tom', email: 'tom@t.com' }, guide: { name: 'Gita', email: 'g@t.com' } },
    ]))
    renderAt(<AdminBookings />, { path: '/admin/bookings', route: '/admin/bookings?status=pending' })
    expect(await screen.findByText('Declined')).toBeInTheDocument()
    expect(screen.getByText('Pending', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('None')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete|Cancel|Accept/ })).not.toBeInTheDocument()
    expect(api.admin.bookings.list).toHaveBeenCalledWith({ status: 'pending', page: 1, limit: 20 }, expect.anything())
  })
})

// ----------------------------------------------------------------------------------------- reports queue
const report = (over = {}) => ({
  _id: 'r1', source: 'user', status: 'open', targetType: 'itinerary', targetId: 'i1', targetLabel: 'Cheap phones', reason: 'not_tourism', details: 'Sells phones',
  reporter: { _id: 't1', name: 'Tina', email: 'tina@t.com' }, openReportsOnTarget: 1, createdAt: '2026-12-02T10:00:00Z', ...over,
})
const aiReport = (over = {}) => report({ _id: 'r2', source: 'ai', reporter: null, targetLabel: 'Buy iPhones now', reason: 'spam', details: '', aiConfidence: 0.92, aiExplanation: 'Advertises phones.', ...over })

describe('Admin: reports queue', () => {
  const show = (route = '/admin/reports') => renderAt(<AdminReports />, { path: '/admin/reports', route })
  const card = (label) => screen.getByRole('heading', { name: label }).closest('li')

  it('opens on what needs attention; user reports and AI flags look different and say who/why', async () => {
    api.admin.reports.list.mockResolvedValue(page([report({ openReportsOnTarget: 3 }), aiReport(), report({ _id: 'r3', targetType: 'guide', targetId: 'g9', targetLabel: 'Gopal Guide', reason: 'other', details: 'Rude to me' })]))
    show()
    await screen.findByRole('heading', { name: 'Cheap phones' })
    expect(api.admin.reports.list).toHaveBeenCalledWith({ source: '', targetType: '', reason: '', status: 'open', page: 1, limit: 20 }, expect.anything())
    const user = card('Cheap phones')
    expect(within(user).getByText('👤 User report')).toBeInTheDocument()
    expect(within(user).getByText('3 open reports on this item')).toBeInTheDocument()
    expect(within(user).getByText('Not related to tourism')).toBeInTheDocument()
    expect(within(user).getByText('“Sells phones”')).toBeInTheDocument()
    expect(within(user).getByText(/Reported by Tina/)).toBeInTheDocument()
    expect(within(user).getByText('tina@t.com')).toBeInTheDocument()
    const ai = card('Buy iPhones now')
    expect(within(ai).getByText('🤖 AI flag')).toBeInTheDocument()
    expect(within(ai).getByText(/92% confident\. Advertises phones\./)).toBeInTheDocument()
    expect(within(ai).queryByText(/Reported by/)).not.toBeInTheDocument()
    expect(screen.getByText('3 reports')).toBeInTheDocument()
  })

  it('each kind of report offers the right action; resolved ones offer none and show the note', async () => {
    api.admin.reports.list.mockResolvedValue(page([
      report(), report({ _id: 'rg', targetType: 'guide', targetId: 'g9', targetLabel: 'Gopal Guide' }), report({ _id: 'rv', targetType: 'review', targetId: 'rev1', targetLabel: 'Review (1/5): Awful' }),
      report({ _id: 'rd', status: 'resolved', targetLabel: 'Old item', adminNote: 'Hidden by admin: Off topic', resolvedAt: '2026-12-03T10:00:00Z' }),
    ]))
    show('/admin/reports?status=all')
    await screen.findByRole('heading', { name: 'Cheap phones' })
    expect(within(card('Cheap phones')).getByRole('link', { name: 'Open itinerary' })).toHaveAttribute('href', '/itineraries/i1')
    expect(within(card('Cheap phones')).getByRole('button', { name: 'Hide itinerary…' })).toBeInTheDocument()
    expect(within(card('Gopal Guide')).getByRole('link', { name: 'Open guide page' })).toHaveAttribute('href', '/guides/g9')
    expect(within(card('Gopal Guide')).getByRole('button', { name: 'Deactivate guide…' })).toBeInTheDocument()
    expect(within(card('Review (1/5): Awful')).getByRole('button', { name: 'Delete review…' })).toBeInTheDocument()
    expect(within(card('Review (1/5): Awful')).queryByRole('link')).not.toBeInTheDocument()
    const done = card('Old item')
    expect(within(done).getByText(/Resolved on .*Note: Hidden by admin: Off topic/)).toBeInTheDocument()
    expect(within(done).queryByRole('button')).not.toBeInTheDocument()
    expect(api.admin.reports.list).toHaveBeenCalledWith(expect.not.objectContaining({ status: expect.anything() }), expect.anything())   // "Everything" sends no status
  })

  it('Dismiss: optional note; the "apply to all" box appears only when other open reports exist', async () => {
    api.admin.reports.list.mockResolvedValue(page([report({ openReportsOnTarget: 1 }), report({ _id: 'r4', targetLabel: 'Popular plan', openReportsOnTarget: 3 })]))
    api.admin.reports.resolve.mockResolvedValue({ report: {}, affected: 3 })
    show()
    await screen.findByRole('heading', { name: 'Cheap phones' })
    await userEvent.click(within(card('Cheap phones')).getByRole('button', { name: 'Dismiss…' }))
    expect(screen.queryByLabelText(/Apply to the/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await userEvent.click(within(card('Popular plan')).getByRole('button', { name: 'Dismiss…' }))
    await userEvent.type(screen.getByLabelText(/Note/), 'Looks fine to me')
    await userEvent.click(screen.getByLabelText('Apply to the 2 other open reports on this item too'))
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(api.admin.reports.resolve).toHaveBeenCalledWith('r4', { status: 'dismissed', note: 'Looks fine to me', applyToAll: true })
    expect(await screen.findByText('Dismissed 3 reports.')).toBeInTheDocument()
  })

  it('Mark resolved sends "resolved"; a single report says so in the singular', async () => {
    api.admin.reports.list.mockResolvedValue(page([report()]))
    api.admin.reports.resolve.mockResolvedValue({ report: {}, affected: 1 })
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Mark resolved…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    expect(api.admin.reports.resolve).toHaveBeenCalledWith('r1', { status: 'resolved', note: '' })
    expect(await screen.findByText('Marked 1 report as resolved.')).toBeInTheDocument()
  })

  it('Hide itinerary from a report: needs a reason, hides THAT itinerary, then refreshes the queue', async () => {
    api.admin.reports.list.mockResolvedValueOnce(page([report()])).mockResolvedValue(page([]))
    api.admin.itineraries.moderate.mockResolvedValue({})
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Hide itinerary…' }))
    await userEvent.type(screen.getByLabelText(/Reason shown to the guide/), 'Promotes a non-tourism business')
    await userEvent.click(screen.getByRole('button', { name: 'Hide itinerary' }))
    expect(api.admin.itineraries.moderate).toHaveBeenCalledWith('i1', { hidden: true, reason: 'Promotes a non-tourism business' })
    expect(await screen.findByText('"Cheap phones" is now hidden from travellers.')).toBeInTheDocument()
    expect(await screen.findByText('Nothing needs your attention')).toBeInTheDocument()
  })

  it('Deactivate guide and Delete review from a report ask first and act on the reported item', async () => {
    api.admin.reports.list.mockResolvedValue(page([report({ _id: 'rg', targetType: 'guide', targetId: 'g9', targetLabel: 'Gopal Guide' }), report({ _id: 'rv', targetType: 'review', targetId: 'rev1', targetLabel: 'Review (1/5): Awful' })]))
    api.admin.users.setStatus.mockResolvedValue({ user: {}, affectedBookings: 0 })
    api.admin.reviews.remove.mockResolvedValue({})
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate guide…' }))
    expect(screen.getByRole('dialog', { name: 'Deactivate Gopal Guide?' })).toBeInTheDocument()
    expect(api.admin.users.setStatus).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate guide' }))
    expect(api.admin.users.setStatus).toHaveBeenCalledWith('g9', false)
    expect(await screen.findByText('Gopal Guide was deactivated.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete review…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(api.admin.reviews.remove).toHaveBeenCalledWith('rev1')
  })

  it('an action refused by the server keeps the dialog open with the reason', async () => {
    api.admin.reports.list.mockResolvedValue(page([report({ targetType: 'review', targetId: 'gone', targetLabel: 'Review' })]))
    api.admin.reviews.remove.mockRejectedValue(httpError(404, 'Review not found'))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete review…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Review not found')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('filters reach the server (source, about, reason); empty queue celebrates; errors retry', async () => {
    api.admin.reports.list.mockResolvedValue(page([]))
    const view = show('/admin/reports?source=ai&targetType=itinerary&reason=spam&status=resolved')
    expect(await screen.findByText('No reports match')).toBeInTheDocument()
    expect(api.admin.reports.list).toHaveBeenCalledWith({ source: 'ai', targetType: 'itinerary', reason: 'spam', status: 'resolved', page: 1, limit: 20 }, expect.anything())
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument()
    view.unmount()
    const quiet = show()
    expect(await screen.findByText('Nothing needs your attention')).toBeInTheDocument()
    quiet.unmount()
    api.admin.reports.list.mockReset()
    api.admin.reports.list.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue(page([report()]))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Cheap phones' })).toBeInTheDocument()
  })
})

// ----------------------------------------------------------------------------------------- AI panel
const aiStatus = (over = {}) => ({ configured: true, enabled: false, active: false, provider: 'anthropic', model: 'claude-haiku-5-5', threshold: 0.7, dailyLimit: 500, scansLast24h: 12, openAiFlags: 2, totalAiFlags: 5, lastRunAt: '2026-12-02T10:00:00Z', lastError: null, lastErrorAt: null, ...over })

describe('Admin: AI flagging', () => {
  const show = () => renderAt(<AdminAI />, { path: '/admin/ai' })
  const sw = () => screen.getByRole('switch', { name: 'Automatic flagging' })

  it('with no API key: says it is not set up, explains what to do, and the switch cannot be turned on', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus({ configured: false }))
    show()
    expect(await screen.findByText('Not set up yet.')).toBeInTheDocument()
    expect(screen.getByText('ANTHROPIC_API_KEY')).toBeInTheDocument()
    expect(sw()).toBeDisabled()
    expect(sw()).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('No API key')).toBeInTheDocument()
    expect(screen.getByText('Off')).toBeInTheDocument()
  })

  it('with a key: shows usage, and the switch turns it on and off (asking the server each time)', async () => {
    api.admin.ai.status.mockResolvedValueOnce(aiStatus()).mockResolvedValueOnce(aiStatus({ enabled: true, active: true })).mockResolvedValue(aiStatus())
    api.admin.ai.update.mockResolvedValue({})
    show()
    expect(await screen.findByText('12 of 500')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '2' })).toHaveAttribute('href', '/admin/reports?source=ai')
    expect(screen.getByText('claude-haiku-5-5')).toBeInTheDocument()
    expect(screen.getByText('API key found')).toBeInTheDocument()
    await userEvent.click(sw())
    expect(api.admin.ai.update).toHaveBeenCalledWith({ enabled: true })
    await waitFor(() => expect(sw()).toHaveAttribute('aria-checked', 'true'))
    expect(screen.getByText('On: new content is checked automatically')).toBeInTheDocument()
    await userEvent.click(sw())
    expect(api.admin.ai.update).toHaveBeenLastCalledWith({ enabled: false })
    await waitFor(() => expect(sw()).toHaveAttribute('aria-checked', 'false'))
  })

  it('if the server refuses to switch it on, the reason is shown and nothing changes', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus())
    api.admin.ai.update.mockRejectedValue(httpError(409, 'AI flagging cannot be turned on yet: no API key is configured'))
    show()
    await userEvent.click(await screen.findByRole('switch'))
    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be turned on yet')
    expect(sw()).toHaveAttribute('aria-checked', 'false')
  })

  it('enabled but the key was removed: still can be turned off, and it says nothing is being checked', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus({ configured: false, enabled: true, active: false }))
    show()
    expect(await screen.findByText('On, but the server has no API key, so nothing is checked')).toBeInTheDocument()
    expect(sw()).toBeEnabled()
  })

  it('a failing provider is shown (and users are not affected)', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus({ lastError: 'AI provider returned HTTP 401', lastErrorAt: '2026-12-02T11:00:00Z' }))
    show()
    expect(await screen.findByText('The last check failed: AI provider returned HTTP 401')).toBeInTheDocument()
    expect(screen.getByText(/Users are not affected/)).toBeInTheDocument()
  })

  it('settings are validated, then sent as numbers', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus())
    api.admin.ai.update.mockResolvedValue({})
    show()
    const threshold = await screen.findByLabelText('Sensitivity threshold')
    expect(threshold).toHaveValue(0.7)
    await userEvent.clear(threshold); await userEvent.type(threshold, '0.3')
    await userEvent.clear(screen.getByLabelText(/Daily limit/)); await userEvent.type(screen.getByLabelText(/Daily limit/), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(screen.getByText('Choose a value between 0.5 and 0.95')).toBeInTheDocument()
    expect(screen.getByText('Enter a whole number from 1 to 10000')).toBeInTheDocument()
    expect(api.admin.ai.update).not.toHaveBeenCalled()
    await userEvent.clear(threshold); await userEvent.type(threshold, '0.85')
    await userEvent.clear(screen.getByLabelText(/Daily limit/)); await userEvent.type(screen.getByLabelText(/Daily limit/), '200')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(api.admin.ai.update).toHaveBeenCalledWith({ threshold: 0.85, dailyLimit: 200 })
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument()
  })

  it('"Check now": validates the id, and explains flagged / clean / skipped results', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus())
    show()
    const id = await screen.findByLabelText('Item id')
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(screen.getByText(/Paste the id from the address/)).toBeInTheDocument()
    expect(api.admin.ai.scan).not.toHaveBeenCalled()

    const goodId = '665f1c2ab3d4e5f6a7b8c9d0'
    await userEvent.type(id, ` ${goodId} `)
    api.admin.ai.scan.mockResolvedValueOnce({ result: 'flagged', category: 'not_tourism', confidence: 0.92, reason: 'Advertises phones', reportId: 'r9' })
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(api.admin.ai.scan).toHaveBeenCalledWith({ targetType: 'itinerary', targetId: goodId })
    expect(await screen.findByText('Flagged: Not related to tourism (92% sure). Advertises phones')).toBeInTheDocument()
    expect(screen.getByText(/Nothing was hidden or deleted/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'report queue' })).toHaveAttribute('href', '/admin/reports?source=ai')

    api.admin.ai.scan.mockResolvedValueOnce({ result: 'clean', confidence: 0.97, reason: 'A normal itinerary.' })
    await userEvent.selectOptions(screen.getByLabelText('What to check'), 'review')
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText('Looks fine (97% sure). A normal itinerary.')).toBeInTheDocument()
    expect(api.admin.ai.scan).toHaveBeenLastCalledWith({ targetType: 'review', targetId: goodId })
    expect(screen.queryByText(/Nothing was hidden/)).not.toBeInTheDocument()

    api.admin.ai.scan.mockResolvedValueOnce({ result: 'skipped', reason: 'no_text' })
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText('There is no text to check.')).toBeInTheDocument()
  })

  it('"Check now": server problems (no key, provider error, unknown item) are shown plainly', async () => {
    api.admin.ai.status.mockResolvedValue(aiStatus())
    show()
    await userEvent.type(await screen.findByLabelText('Item id'), '665f1c2ab3d4e5f6a7b8c9d0')
    for (const message of ['No API key is configured on the server (ANTHROPIC_API_KEY)', 'The AI provider could not check this: AI provider returned HTTP 401', 'Content not found']) {
      api.admin.ai.scan.mockRejectedValueOnce(httpError(409, message))
      await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
      expect(await screen.findByText(message)).toBeInTheDocument()
    }
  })
})

// ----------------------------------------------------------------------------------------- routing
describe('Admin: routing and navigation', () => {
  const app = (route) => render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider><FavoritesProvider><App /></FavoritesProvider></AuthProvider>
    </MemoryRouter>
  )
  const ROUTES = ['/admin', '/admin/reports', '/admin/users', '/admin/destinations', '/admin/destinations/new', '/admin/destinations/x/edit', '/admin/itineraries', '/admin/reviews', '/admin/bookings', '/admin/ai']

  it('every admin page is closed to visitors (log in) and to travellers and guides (not allowed, nothing fetched)', async () => {
    for (const route of ROUTES) {
      localStorage.clear()
      const visitor = app(route)
      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
      visitor.unmount()
      for (const u of [tourist, guideUser]) {
        localStorage.clear()
        loginAs(api, u)
        const other = app(route)
        expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
        other.unmount()
      }
    }
    expect(api.admin.stats).not.toHaveBeenCalled()
    expect(api.admin.users.list).not.toHaveBeenCalled()
    expect(api.admin.reports.list).not.toHaveBeenCalled()
    expect(api.admin.ai.status).not.toHaveBeenCalled()
  })

  it('an admin gets the section menu, with the current section marked; only admins see the "Admin" link', async () => {
    api.admin.stats.mockResolvedValue(stats())
    const adminView = app('/admin')
    const nav = await screen.findByRole('navigation', { name: 'Admin sections' })
    for (const [name, href] of [['Overview', '/admin'], ['Reports', '/admin/reports'], ['Users', '/admin/users'], ['Destinations', '/admin/destinations'], ['Itineraries', '/admin/itineraries'], ['Reviews', '/admin/reviews'], ['Bookings', '/admin/bookings'], ['AI flagging', '/admin/ai']]) {
      expect(within(nav).getByRole('link', { name })).toHaveAttribute('href', href)
    }
    expect(within(nav).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
    adminView.unmount()
    localStorage.clear()
    loginAs(api, tourist)
    api.destinations.list.mockResolvedValue(page([]))
    api.guides.list.mockResolvedValue(page([]))
    api.itineraries.list.mockResolvedValue(page([]))
    app('/')
    await screen.findByRole('link', { name: 'My bookings' })
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('logging in lands an admin on the dashboard', async () => {
    localStorage.clear()
    api.auth.login.mockResolvedValue({ token: 't', user: adminUser })
    api.admin.stats.mockResolvedValue(stats())
    app('/login')
    await userEvent.type(screen.getByLabelText('Email'), 'a@t.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rdX')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument()
  })
})
