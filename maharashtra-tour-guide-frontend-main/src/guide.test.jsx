import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import { FavoritesProvider } from './context/FavoritesProvider'
import { api } from './lib/api'
import { uploadMedia } from './lib/upload'
import { resetApi } from '../tests/apiMock.js'
import { loginAs, renderAt } from '../tests/render'
import { adminUser, booking, dayFromNow, destination, guideUser, httpError, itinerary, itineraryCard, tourist } from '../tests/fixtures'
import GuideDashboard from './pages/guide/GuideDashboard'
import GuideItineraries from './pages/guide/GuideItineraries'
import GuideProfile from './pages/guide/GuideProfile'
import GuideRequests from './pages/guide/GuideRequests'
import ItineraryEditor from './pages/guide/ItineraryEditor'

vi.mock('./lib/api', async () => (await import('../tests/apiMock.js')).apiModule())
vi.mock('./lib/upload', async (orig) => ({ ...(await orig()), uploadMedia: vi.fn() }))

const page = (items, total = items.length) => ({ items, total })
const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej }); return { promise, resolve, reject } }

beforeEach(() => {
  resetApi(api)
  vi.mocked(uploadMedia).mockReset()
  loginAs(api, guideUser)
})

// ---------------------------------------------------------------------------------------- requests
const request = (over = {}) => booking({ tourist: { _id: 't1', name: 'Tina Tourist', email: 'tina@t.com' }, guide: undefined, ...over })
const requests = () => [
  request({ _id: 'p2', status: 'pending', date: dayFromNow(9), message: 'Two adults' }),
  request({ _id: 'p1', status: 'pending', date: dayFromNow(3), itinerary: { _id: 'i1', title: 'Fort weekend', durationDays: 2 }, itineraryTitle: 'Fort weekend' }),
  request({ _id: 'u1', status: 'accepted', date: dayFromNow(6) }),
  request({ _id: 'h1', status: 'accepted', date: dayFromNow(-4) }),
  request({ _id: 'h2', status: 'pending', date: dayFromNow(-1) }),
  request({ _id: 'h3', status: 'rejected', date: dayFromNow(5) }),
  request({ _id: 'h4', status: 'cancelled', date: dayFromNow(5) }),
]

describe('Guide: booking requests', () => {
  const show = () => renderAt(<GuideRequests />, { path: '/guide/requests' })

  it('opens on "Needs your answer", soonest first, with the itinerary, message and contact email', async () => {
    api.bookings.requests.mockResolvedValue(requests())
    show()
    expect(await screen.findByRole('tab', { name: /Needs your answer \(2\)/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /Upcoming tours \(1\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /History \(4\)/ })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByRole('link', { name: 'Fort weekend' })).toHaveAttribute('href', '/itineraries/i1')   // the day-3 request is first
    expect(within(items[1]).getByText('Two adults')).toBeInTheDocument()
    expect(within(items[0]).getByRole('link', { name: 'tina@t.com' })).toHaveAttribute('href', 'mailto:tina@t.com')
    expect(within(items[0]).getByText('Needs your answer')).toBeInTheDocument()
    expect(within(items[0]).getByRole('button', { name: /Accept/ })).toBeInTheDocument()
    expect(within(items[0]).getByRole('button', { name: /Decline/ })).toBeInTheDocument()
  })

  it('confirmed tours have contact details but no buttons; history has neither contact nor buttons', async () => {
    api.bookings.requests.mockResolvedValue(requests())
    show()
    await userEvent.click(await screen.findByRole('tab', { name: /Upcoming tours/ }))
    const up = screen.getByRole('listitem')
    expect(within(up).getByText('Confirmed')).toBeInTheDocument()
    expect(within(up).getByRole('link', { name: 'tina@t.com' })).toBeInTheDocument()
    expect(within(up).queryByRole('button')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: /History/ }))
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(4)
    expect(screen.getByText('Completed')).toBeInTheDocument()
    expect(screen.getByText('Expired (no answer)')).toBeInTheDocument()
    expect(screen.getByText('You declined')).toBeInTheDocument()
    expect(screen.getByText('Cancelled by the traveller')).toBeInTheDocument()
    for (const li of items) {
      expect(within(li).queryByRole('button')).not.toBeInTheDocument()
      expect(within(li).queryByRole('link', { name: 'tina@t.com' })).not.toBeInTheDocument()
    }
  })

  it('Accept sends the answer, confirms it, and refreshes the list', async () => {
    api.bookings.requests.mockResolvedValueOnce(requests()).mockResolvedValue(requests().filter((b) => b._id !== 'p1'))
    api.bookings.setStatus.mockResolvedValue({})
    show()
    await userEvent.click((await screen.findAllByRole('button', { name: /Accept/ }))[0])
    expect(api.bookings.setStatus).toHaveBeenCalledWith('p1', 'accepted')
    expect(await screen.findByText(/You accepted Tina Tourist's request/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('tab', { name: /Needs your answer \(1\)/ })).toBeInTheDocument())
  })

  it('Decline asks first, then declines', async () => {
    api.bookings.requests.mockResolvedValue(requests())
    api.bookings.setStatus.mockResolvedValue({})
    show()
    await userEvent.click((await screen.findAllByRole('button', { name: /Decline/ }))[0])
    expect(screen.getByRole('dialog', { name: 'Decline this request?' })).toBeInTheDocument()
    expect(api.bookings.setStatus).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expect(api.bookings.setStatus).not.toHaveBeenCalled()
    await userEvent.click((await screen.findAllByRole('button', { name: /Decline/ }))[0])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, decline' }))
    expect(api.bookings.setStatus).toHaveBeenCalledWith('p1', 'rejected')
    expect(await screen.findByText(/You declined Tina Tourist's request/)).toBeInTheDocument()
  })

  it('if the traveller cancelled meanwhile, the guide is told and the list refreshes', async () => {
    api.bookings.requests.mockResolvedValue(requests())
    api.bookings.setStatus.mockRejectedValue(httpError(409, 'Booking is already cancelled'))
    show()
    await userEvent.click((await screen.findAllByRole('button', { name: /Accept/ }))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Booking is already cancelled')
    await waitFor(() => expect(api.bookings.requests.mock.calls.length).toBe(2))
  })

  it('opens on the first tab that has something; empty and error states', async () => {
    api.bookings.requests.mockResolvedValueOnce([request({ _id: 'x', status: 'accepted', date: dayFromNow(4) })])
    const first = show()
    expect(await screen.findByRole('tab', { name: /Upcoming tours/ })).toHaveAttribute('aria-selected', 'true')
    first.unmount()
    api.bookings.requests.mockResolvedValueOnce([])
    const second = show()
    expect(await screen.findByText('No requests yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an itinerary' })).toHaveAttribute('href', '/guide/itineraries/new')
    second.unmount()
    api.bookings.requests.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue([request()])
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Needs your answer', { selector: 'span' })).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------------------- profile
const me = { _id: 'g1', name: 'Rohan Patil', email: 'r@t.com', role: 'guide', location: 'Pune', speciality: 'Forts', experience: 8, pricePerDay: 2500, languages: ['Marathi'], bio: 'Hi', ratingAverage: 4.5, ratingCount: 2 }

describe('Guide: profile', () => {
  const show = () => renderAt(<GuideProfile />, { path: '/guide/profile' })

  it('is prefilled; name and email are read-only text; links to the public page', async () => {
    api.auth.me.mockResolvedValue(me)
    show()
    expect(await screen.findByLabelText('City or area you guide in')).toHaveValue('Pune')
    expect(screen.getByLabelText('Years of experience')).toHaveValue(8)
    expect(screen.getByLabelText('Languages you speak')).toHaveValue('Marathi')
    expect(screen.getByText('r@t.com', { exact: false })).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View my public page' })).toHaveAttribute('href', '/guides/g1')
  })

  it('validates before saving', async () => {
    api.auth.me.mockResolvedValue(me)
    show()
    await userEvent.clear(await screen.findByLabelText('City or area you guide in'))
    await userEvent.clear(screen.getByLabelText('Speciality'))
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByText('Tell travellers where you guide')).toBeInTheDocument()
    expect(screen.getByText(/Add your speciality/)).toBeInTheDocument()
    expect(api.guideProfile.update).not.toHaveBeenCalled()
  })

  it('saves real numbers and a clean language list, and confirms', async () => {
    api.auth.me.mockResolvedValue(me)
    api.guideProfile.update.mockResolvedValue({ ...me, location: 'Nashik', experience: 0, languages: ['Marathi', 'Hindi'] })
    show()
    const city = await screen.findByLabelText('City or area you guide in')
    await userEvent.clear(city)
    await userEvent.type(city, ' Nashik ')
    await userEvent.clear(screen.getByLabelText('Years of experience'))
    await userEvent.clear(screen.getByLabelText('Languages you speak'))
    await userEvent.type(screen.getByLabelText('Languages you speak'), 'Marathi, Hindi, ,Marathi')
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(api.guideProfile.update).toHaveBeenCalledWith({ location: 'Nashik', speciality: 'Forts', experience: 0, pricePerDay: 2500, languages: ['Marathi', 'Hindi'], bio: 'Hi' })
    expect(await screen.findByText('Your profile has been saved.')).toBeInTheDocument()
    expect(screen.getByLabelText('Languages you speak')).toHaveValue('Marathi, Hindi')
  })

  it('shows the server message and field errors', async () => {
    api.auth.me.mockResolvedValue(me)
    api.guideProfile.update.mockRejectedValue(httpError(400, 'Bio must be 500 characters or fewer', [{ field: 'bio', message: 'Bio must be 500 characters or fewer' }]))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Save profile' }))
    expect(await screen.findAllByText('Bio must be 500 characters or fewer')).not.toHaveLength(0)
    expect(screen.getByLabelText('About you')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('Your profile has been saved.')).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------------------- my itineraries + dashboard
const mine = () => [
  itineraryCard({ _id: 'a', title: 'Published plan', status: 'published', hiddenByAdmin: false }),
  itineraryCard({ _id: 'b', title: 'Draft plan', status: 'draft', hiddenByAdmin: false, durationDays: 1, pricePerPerson: null }),
  itineraryCard({ _id: 'c', title: 'Hidden plan', status: 'published', hiddenByAdmin: true, moderationReason: 'Promotes a non-tourism business' }),
]

describe('Guide: my itineraries', () => {
  const show = (route = '/guide/itineraries') => renderAt(<GuideItineraries />, { path: '/guide/itineraries', route })
  const row = (title) => screen.getByRole('heading', { name: title }).closest('li')

  it('shows status badges, and explains an admin-hidden plan with the reason', async () => {
    api.myItineraries.list.mockResolvedValue(mine())
    show()
    await screen.findByRole('heading', { name: 'Published plan' })
    expect(within(row('Published plan')).getByText('Published')).toBeInTheDocument()
    expect(within(row('Draft plan')).getByText('Draft')).toBeInTheDocument()
    const hidden = row('Hidden plan')
    expect(within(hidden).getByText('Hidden by an admin')).toBeInTheDocument()
    expect(within(hidden).getByText(/Reason: Promotes a non-tourism business/)).toBeInTheDocument()
    expect(within(hidden).getByText(/Only an admin can make it visible again/)).toBeInTheDocument()
    expect(within(row('Published plan')).queryByText(/Reason:/)).not.toBeInTheDocument()
    expect(within(row('Draft plan')).getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/guide/itineraries/b/edit')
    expect(within(row('Draft plan')).getByRole('link', { name: /Preview/ })).toHaveAttribute('href', '/itineraries/b')
  })

  it('Publish / Unpublish changes only the status; failures explain what to fix', async () => {
    api.myItineraries.list.mockResolvedValue(mine())
    api.myItineraries.update.mockResolvedValue({})
    show()
    await screen.findByRole('heading', { name: 'Draft plan' })
    await userEvent.click(within(row('Draft plan')).getByRole('button', { name: /Publish/ }))
    expect(api.myItineraries.update).toHaveBeenCalledWith('b', { status: 'published' })
    expect(await screen.findByText('"Draft plan" is published.')).toBeInTheDocument()
    await userEvent.click(within(row('Published plan')).getByRole('button', { name: /Unpublish/ }))
    expect(api.myItineraries.update).toHaveBeenLastCalledWith('a', { status: 'draft' })

    api.myItineraries.update.mockRejectedValue(httpError(400, 'Add at least one day with one stop before publishing'))
    await userEvent.click(within(row('Draft plan')).getByRole('button', { name: /Publish/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Add at least one day with one stop.*Open "Draft plan" to fix it/)
  })

  it('Delete asks first, then deletes and refreshes', async () => {
    api.myItineraries.list.mockResolvedValueOnce(mine()).mockResolvedValue(mine().slice(0, 2))
    api.myItineraries.remove.mockResolvedValue({})
    show()
    await screen.findByRole('heading', { name: 'Hidden plan' })
    await userEvent.click(within(row('Hidden plan')).getByRole('button', { name: /Delete/ }))
    expect(screen.getByRole('dialog', { name: 'Delete this itinerary?' })).toBeInTheDocument()
    expect(api.myItineraries.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(api.myItineraries.remove).toHaveBeenCalledWith('c')
    expect(await screen.findByText('"Hidden plan" was deleted.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Hidden plan' })).not.toBeInTheDocument())
  })

  it('a failed delete keeps the dialog open with the reason', async () => {
    api.myItineraries.list.mockResolvedValue(mine())
    api.myItineraries.remove.mockRejectedValue(httpError(403, 'You can only delete your own itineraries'))
    show()
    await screen.findByRole('heading', { name: 'Hidden plan' })
    await userEvent.click(within(row('Hidden plan')).getByRole('button', { name: /Delete/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('only delete your own')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('empty state invites the first itinerary; a message passed from the editor is shown', async () => {
    api.myItineraries.list.mockResolvedValue([])
    const first = show()
    expect(await screen.findByText("You haven't created an itinerary yet")).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Create your first itinerary|New itinerary/ }).length).toBeGreaterThan(0)
    first.unmount()
    api.myItineraries.list.mockResolvedValue(mine())
    show({ pathname: '/guide/itineraries', state: { flash: '"Trip" is published. Travellers can find it now.' } })
    expect(await screen.findByText(/"Trip" is published/)).toBeInTheDocument()
  })
})

describe('Guide: dashboard', () => {
  it('counts what needs attention, and warns about hidden itineraries', async () => {
    api.bookings.requests.mockResolvedValue(requests())
    api.myItineraries.list.mockResolvedValue(mine())
    api.auth.me.mockResolvedValue(me)
    renderAt(<GuideDashboard />, { path: '/guide' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Rohan' })).toBeInTheDocument()
    expect(await screen.findByText('requests need your answer')).toBeInTheDocument()
    expect(screen.getByText('confirmed upcoming tour')).toBeInTheDocument()
    expect(screen.getByText('published itinerary')).toBeInTheDocument()                    // the hidden one is not counted as published
    expect(screen.getByText('1 draft not yet published')).toBeInTheDocument()
    expect(screen.getByText('4.5')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/One of your itineraries has been hidden by an admin/)
    expect(screen.getByRole('link', { name: /requests need your answer/ })).toHaveAttribute('href', '/guide/requests')
  })

  it('a brand-new guide sees how to start', async () => {
    api.bookings.requests.mockResolvedValue([])
    api.myItineraries.list.mockResolvedValue([])
    api.auth.me.mockResolvedValue({ ...me, ratingCount: 0, ratingAverage: 0 })
    renderAt(<GuideDashboard />, { path: '/guide' })
    expect(await screen.findByText('Create your first itinerary')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start an itinerary' })).toHaveAttribute('href', '/guide/itineraries/new')
    expect(screen.getByText('You are all caught up')).toBeInTheDocument()
    expect(screen.getByText('No reviews yet', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------------------- the editor
const newEditor = () => renderAt(<ItineraryEditor />, { path: '/guide/itineraries/new', extraRoutes: <Route path="/guide/itineraries/:id/edit" element={<p>edit page</p>} /> })
const editEditor = (id = 'i1') => renderAt(<ItineraryEditor />, { path: '/guide/itineraries/:id/edit', route: `/guide/itineraries/${id}/edit`, extraRoutes: <Route path="/guide/itineraries" element={<p>list page</p>} /> })
const addStop = async (type, day = 1) => userEvent.click(screen.getByRole('button', { name: `Add ${type} stop to day ${day}` }))
const stopBox = (day, n) => screen.getByRole('group', { name: `Day ${day}, stop ${n}` })

describe('Itinerary editor: creating', () => {
  it('a draft needs only a title; it is created as a draft and you land on its edit page', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'new1', title: 'Weekend', status: 'draft' })
    newEditor()
    await userEvent.type(screen.getByLabelText('Title'), '  Weekend trip  ')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(api.myItineraries.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Weekend trip', status: 'draft', pricePerPerson: null, days: [{ title: '', notes: '', stops: [] }], media: [] }))
    expect(await screen.findByText('edit page')).toBeInTheDocument()
  })

  it('shows problems instead of saving: missing title, and publishing an empty plan', async () => {
    newEditor()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(screen.getByText('Give your itinerary a title of 3-120 characters')).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(screen.getByLabelText('Title'), 'Weekend trip')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(screen.getAllByText('Add at least one stop to a day before publishing').length).toBeGreaterThan(0)
    expect(api.myItineraries.create).not.toHaveBeenCalled()
  })

  it('builds a plan with places, a hotel and food, then publishes it and lands on the list', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'new1', title: 'Fort trip', status: 'published' })
    api.destinations.list.mockResolvedValue(page([destination({ _id: 'd1', name: 'Raigad Fort' })]))
    const { container } = renderAt(<ItineraryEditor />, { path: '/guide/itineraries/new', extraRoutes: <Route path="/guide/itineraries" element={<p>list page</p>} /> })
    await userEvent.type(screen.getByLabelText('Title'), 'Fort trip')
    await userEvent.type(screen.getByLabelText('Price per person (₹)'), '4500')
    await userEvent.click(screen.getByLabelText('Monsoon'))
    await userEvent.click(screen.getByLabelText('Winter'))
    await userEvent.click(screen.getByLabelText('Winter'))        // toggled off again
    await userEvent.type(screen.getByLabelText('Day title (optional)'), 'Fort day')

    await addStop('place')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Name'), 'Raigad Fort')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Link to a destination (optional)'), 'raig')
    await userEvent.click(await screen.findByRole('button', { name: /Raigad Fort/ }))
    expect(api.destinations.list).toHaveBeenCalledWith({ search: 'raig', limit: 6 }, expect.anything())
    expect(within(stopBox(1, 1)).getByText('Raigad Fort', { selector: 'p' })).toBeInTheDocument()      // linked chip

    await addStop('food')
    await userEvent.type(within(stopBox(1, 2)).getByLabelText('Name'), 'Misal')
    await userEvent.type(within(stopBox(1, 2)).getByLabelText('Cost per person (₹)'), '150')
    await addStop('stay')
    await userEvent.type(within(stopBox(1, 3)).getByLabelText('Name'), 'Hill View Resort')
    await userEvent.type(within(stopBox(1, 3)).getByLabelText('Price per night (₹)'), '2500')
    expect(within(stopBox(1, 3)).queryByLabelText('Link to a destination (optional)')).not.toBeInTheDocument()   // only places can link
    expect(container.textContent).toMatch(/1 day, 3 stops/)

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(api.myItineraries.create).toHaveBeenCalledTimes(1)
    const sent = api.myItineraries.create.mock.calls[0][0]
    expect(sent).toMatchObject({ title: 'Fort trip', status: 'published', pricePerPerson: 4500, bestSeason: ['monsoon'] })
    expect(sent.days[0].title).toBe('Fort day')
    expect(sent.days[0].stops.map((s) => [s.type, s.name, s.priceEstimate, s.destination])).toEqual([
      ['place', 'Raigad Fort', null, 'd1'], ['food', 'Misal', 150, null], ['hotel', 'Hill View Resort', 2500, null],
    ])
    expect(await screen.findByText('list page')).toBeInTheDocument()
  })

  it('changing a place into another type drops its destination link', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'n', title: 'T', status: 'draft' })
    api.destinations.list.mockResolvedValue(page([destination({ _id: 'd1', name: 'Raigad Fort' })]))
    newEditor()
    await userEvent.type(screen.getByLabelText('Title'), 'Trip one')
    await addStop('place')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Name'), 'Somewhere')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Link to a destination (optional)'), 'raig')
    await userEvent.click(await screen.findByRole('button', { name: /Raigad Fort/ }))
    await userEvent.selectOptions(within(stopBox(1, 1)).getByLabelText('Type'), 'activity')
    expect(within(stopBox(1, 1)).getByLabelText('Cost per person (₹)')).toBeInTheDocument()
    expect(within(stopBox(1, 1)).queryByText('Raigad Fort')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(api.myItineraries.create.mock.calls[0][0].days[0].stops[0].destination).toBeNull()
  })

  it('switching a stop away from "place" and back does not bring the old link back', async () => {
    api.destinations.list.mockResolvedValue(page([destination({ _id: 'd1', name: 'Raigad Fort' })]))
    newEditor()
    await addStop('place')
    const box = () => within(stopBox(1, 1))
    await userEvent.type(box().getByLabelText('Link to a destination (optional)'), 'raig')
    await userEvent.click(await screen.findByRole('button', { name: /Raigad Fort/ }))
    expect(box().getByText('Raigad Fort', { selector: 'p' })).toBeInTheDocument()
    await userEvent.selectOptions(box().getByLabelText('Type'), 'food')
    await userEvent.selectOptions(box().getByLabelText('Type'), 'place')
    expect(box().getByLabelText('Link to a destination (optional)')).toBeInTheDocument()   // an empty picker, not the old chip
    expect(box().queryByText('Raigad Fort', { selector: 'p' })).not.toBeInTheDocument()
  })

  it('destination picker: shows "no match", can unlink, and a failed search is explained', async () => {
    api.destinations.list.mockResolvedValue(page([]))
    newEditor()
    await addStop('place')
    const box = within(stopBox(1, 1))
    await userEvent.type(box.getByLabelText('Link to a destination (optional)'), 'zzz')
    expect(await screen.findByText(/No destination matches “zzz”/)).toBeInTheDocument()
    api.destinations.list.mockResolvedValue(page([destination({ _id: 'd9', name: 'Zed Fort', district: 'Pune' })]))
    await userEvent.clear(box.getByLabelText('Link to a destination (optional)'))
    await userEvent.type(box.getByLabelText('Link to a destination (optional)'), 'zed')
    await userEvent.click(await screen.findByRole('button', { name: /Zed Fort/ }))
    await userEvent.click(box.getByRole('button', { name: /Unlink/ }))
    expect(box.getByLabelText('Link to a destination (optional)')).toHaveValue('')
    api.destinations.list.mockRejectedValue({ code: 'ERR_NETWORK', request: {} })
    await userEvent.type(box.getByLabelText('Link to a destination (optional)'), 'abc')
    expect(await screen.findByText('Could not search destinations right now.')).toBeInTheDocument()
  })

  it('days and stops can be reordered and removed; the saved order follows what you see', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'n', title: 'T', status: 'draft' })
    newEditor()
    await userEvent.type(screen.getByLabelText('Title'), 'Order test')
    await addStop('place')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Name'), 'First')
    await addStop('food')
    await userEvent.type(within(stopBox(1, 2)).getByLabelText('Name'), 'Second')
    await addStop('stay')
    await userEvent.type(within(stopBox(1, 3)).getByLabelText('Name'), 'Third')
    expect(screen.getByRole('button', { name: 'Move stop 1 of day 1 up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move stop 3 of day 1 down' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Move stop 3 of day 1 up' }))        // Third now second
    await userEvent.click(screen.getByRole('button', { name: 'Remove stop 1 of day 1' }))         // First gone
    expect(within(stopBox(1, 1)).getByLabelText('Name')).toHaveValue('Third')                     // typed text moved with its stop
    expect(within(stopBox(1, 2)).getByLabelText('Name')).toHaveValue('Second')

    await userEvent.click(screen.getByRole('button', { name: /Add day 2/ }))
    await userEvent.type(screen.getAllByLabelText('Day title (optional)')[1], 'Second day')
    await userEvent.click(screen.getByRole('button', { name: 'Move day 2 up' }))
    expect(screen.getAllByLabelText('Day title (optional)')[0]).toHaveValue('Second day')
    await userEvent.click(screen.getByRole('button', { name: 'Remove day 1' }))
    expect(screen.getByRole('region', { name: 'Day 1' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const days = api.myItineraries.create.mock.calls[0][0].days
    expect(days).toHaveLength(1)
    expect(days[0].stops.map((s) => s.name)).toEqual(['Third', 'Second'])
  })

  it('server-side problems appear under the exact field they belong to', async () => {
    api.myItineraries.create.mockRejectedValue(httpError(400, 'Stop name is required', [
      { field: 'days[0].stops[1].name', message: 'Stop name is required' }, { field: 'title', message: 'Title is too long' },
    ]))
    newEditor()
    await userEvent.type(screen.getByLabelText('Title'), 'Server test')
    await addStop('place')
    await userEvent.type(within(stopBox(1, 1)).getByLabelText('Name'), 'A')
    await addStop('food')
    await userEvent.type(within(stopBox(1, 2)).getByLabelText('Name'), 'B')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('2 problems to fix before this can be saved.')).toBeInTheDocument()
    expect(within(stopBox(1, 2)).getByText('Stop name is required', { selector: 'p#' + within(stopBox(1, 2)).getByLabelText('Name').id + '-error' })).toBeInTheDocument()
    expect(within(stopBox(1, 2)).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(within(stopBox(1, 1)).getByLabelText('Name')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Title is too long')).toBeInTheDocument()
  })

  it('after creating a draft, the edit page confirms it was saved', async () => {
    api.itineraries.get.mockResolvedValue(itinerary({ _id: 'new1', status: 'draft' }))
    renderAt(<ItineraryEditor />, { path: '/guide/itineraries/:id/edit', route: { pathname: '/guide/itineraries/new1/edit', state: { flash: 'Draft saved. You can keep working on it.' } } })
    expect(await screen.findByText(/Draft saved\. You can keep working on it\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Preview it' })).toHaveAttribute('href', '/itineraries/new1')
  })

  it('warns before closing the tab with unsaved changes, and stops warning once saved', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'n', title: 'T', status: 'draft' })
    newEditor()
    const attempt = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
    expect(attempt()).toBe(false)
    await userEvent.type(screen.getByLabelText('Title'), 'Unsaved')
    expect(await screen.findByText('Unsaved changes')).toBeInTheDocument()
    expect(attempt()).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('edit page')
    expect(attempt()).toBe(false)
  })
})

describe('Itinerary editor: editing', () => {
  const stored = (over = {}) => itinerary({ _id: 'i1', status: 'draft', ...over })

  it('loads the plan into the form (destinations linked, prices kept) and saves changes with the same status', async () => {
    api.itineraries.get.mockResolvedValue(stored({ status: 'published' }))
    api.myItineraries.update.mockResolvedValue({ ...stored(), status: 'published' })
    editEditor()
    expect(await screen.findByLabelText('Title')).toHaveValue('Two days in the Sahyadris')
    expect(api.itineraries.get).toHaveBeenCalledWith('i1', expect.anything())
    expect(screen.getByLabelText('Price per person (₹)')).toHaveValue(4500)
    expect(within(stopBox(1, 1)).getByLabelText('Name')).toHaveValue('Raigad Fort')
    expect(within(stopBox(1, 1)).getByText('Raigad Fort', { selector: 'p' })).toBeInTheDocument()
    expect(within(stopBox(1, 3)).getByLabelText('Price per night (₹)')).toHaveValue(2500)
    expect(screen.getByRole('button', { name: 'Unpublish (save as draft)' })).toBeInTheDocument()   // it is published
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Title'))
    await userEvent.type(screen.getByLabelText('Title'), 'Renamed')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.myItineraries.update).toHaveBeenCalledWith('i1', expect.objectContaining({ title: 'Renamed', status: 'published' }))
    expect(api.myItineraries.update.mock.calls[0][1].days[0].stops[0].destination).toBe('d1')
    expect(await screen.findByText(/Your changes are saved\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Preview it' })).toHaveAttribute('href', '/itineraries/i1')
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument()
  })

  it('a draft can be published; a published plan can be unpublished', async () => {
    api.itineraries.get.mockResolvedValue(stored())
    api.myItineraries.update.mockResolvedValue({ ...stored(), status: 'published' })
    const draft = editEditor()
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    expect(api.myItineraries.update).toHaveBeenCalledWith('i1', expect.objectContaining({ status: 'published' }))
    expect(await screen.findByText(/Published\. Travellers can find it now\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unpublish (save as draft)' })).toBeInTheDocument()   // the buttons follow the new status

    api.myItineraries.update.mockResolvedValue({ ...stored(), status: 'draft' })
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish (save as draft)' }))
    expect(api.myItineraries.update).toHaveBeenLastCalledWith('i1', expect.objectContaining({ status: 'draft' }))
    expect(await screen.findByText(/Saved as a draft\. Travellers can no longer see it\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument()
    draft.unmount()
  })

  it('saving again after publishing says "saved", not "published" again', async () => {
    api.itineraries.get.mockResolvedValue(stored())
    api.myItineraries.update.mockResolvedValue({ ...stored(), status: 'published' })
    editEditor()
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/Published\. Travellers can find it now\./)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Short summary'), ' more')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Your changes are saved\./)).toBeInTheDocument()
    expect(screen.queryByText(/Published\. Travellers can find it now\./)).not.toBeInTheDocument()
  })

  it('an admin-hidden plan shows why, can still be edited, and tells the guide only an admin can restore it', async () => {
    api.itineraries.get.mockResolvedValue(stored({ status: 'published', hiddenByAdmin: true, moderationReason: 'Off topic' }))
    editEditor()
    expect(await screen.findByText(/An admin has hidden this itinerary/)).toBeInTheDocument()
    expect(screen.getByText(/Reason: Off topic/)).toBeInTheDocument()
    expect(screen.getByText(/Only an admin can make it visible again/)).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toBeEnabled()
  })

  it('a plan that is missing, or belongs to someone else, shows "not found"', async () => {
    for (const status of [404, 400, 403]) {
      api.itineraries.get.mockRejectedValue(httpError(status, 'nope'))
      const { unmount } = editEditor('zzz')
      expect(await screen.findByText('Itinerary not found', { selector: 'h3' })).toBeInTheDocument()
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('a network failure offers a retry', async () => {
    api.itineraries.get.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue(stored())
    editEditor()
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Title')).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------------------- uploads inside the editor
const photo = (name = 'a.jpg', type = 'image/jpeg', size) => {
  const f = new File(['x'], name, { type })
  if (size) Object.defineProperty(f, 'size', { value: size })
  return f
}
const galleryInput = () => screen.getByLabelText('Itinerary gallery: choose files')

describe('Itinerary editor: photos and videos', () => {
  const items = () => within(screen.getByRole('heading', { name: 'Cover, photos and videos' }).closest('section'))

  it('uploads show progress, can finish together without losing each other, and the first one is the cover', async () => {
    const a = deferred(), b = deferred()
    vi.mocked(uploadMedia).mockImplementationOnce(() => a.promise).mockImplementationOnce(() => b.promise)
    newEditor()
    await userEvent.upload(galleryInput(), [photo('one.jpg'), photo('two.jpg')])
    expect(uploadMedia).toHaveBeenCalledTimes(2)
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)
    // while uploading, saving is blocked and the page says why
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
    expect(screen.getByText('Please wait for the uploads to finish.')).toBeInTheDocument()

    // both finish at the very same moment
    await waitFor(async () => { a.resolve({ type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/one.jpg' }); b.resolve({ type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/two.jpg' }) })
    await waitFor(() => expect(items().getAllByRole('img')).toHaveLength(2))                   // neither overwrote the other
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled())   // re-enabled once the last upload is done
    expect(items().getByText('Cover')).toBeInTheDocument()
    expect(items().getByText('(2/20)')).toBeInTheDocument()
  })

  it('reports progress from the upload', async () => {
    const d = deferred()
    vi.mocked(uploadMedia).mockImplementation((file, { onProgress }) => { onProgress(0.42); return d.promise })
    newEditor()
    await userEvent.upload(galleryInput(), photo('p.jpg'))
    expect(await screen.findByRole('progressbar', { name: 'Uploading p.jpg' })).toHaveAttribute('aria-valuenow', '42')
  })

  it('captions, make-cover and remove work; the saved payload has {type, url, caption} only', async () => {
    api.myItineraries.create.mockResolvedValue({ _id: 'n', title: 'T', status: 'draft' })
    vi.mocked(uploadMedia).mockResolvedValueOnce({ type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/one.jpg' })
      .mockResolvedValueOnce({ type: 'video', url: 'https://res.cloudinary.com/demo/video/upload/v1/f/two.mp4' })
      .mockResolvedValueOnce({ type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/three.jpg' })
    newEditor()
    await userEvent.type(screen.getByLabelText('Title'), 'Media test')
    await userEvent.upload(galleryInput(), photo('one.jpg'))
    await userEvent.upload(galleryInput(), photo('two.mp4', 'video/mp4'))
    await userEvent.upload(galleryInput(), photo('three.jpg'))
    await waitFor(() => expect(items().getByText('(3/20)')).toBeInTheDocument())
    await userEvent.type(items().getByLabelText('Caption for image 1'), 'Sunrise')
    await userEvent.click(items().getByRole('button', { name: /Make cover \(image 3\)/ }))         // third becomes first
    await userEvent.click(items().getByRole('button', { name: /Remove video 3/ }))                  // the video (now last) goes
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const media = api.myItineraries.create.mock.calls[0][0].media
    expect(media).toEqual([
      { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/three.jpg', caption: '' },
      { type: 'image', url: 'https://res.cloudinary.com/demo/image/upload/v1/f/one.jpg', caption: 'Sunrise' },
    ])
  })

  it('a failed upload shows its reason and can be dismissed; saving is not blocked by it', async () => {
    vi.mocked(uploadMedia).mockRejectedValue(Object.assign(new Error('x'), { response: { status: 503, data: { message: 'x' } } }))
    newEditor()
    await userEvent.upload(galleryInput(), photo('bad.jpg'))
    expect(await screen.findByText(/uploads are not set up on this site yet/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: /Dismiss/ }))
    expect(screen.queryByText(/not set up/)).not.toBeInTheDocument()
  })

  it('files that are not photos/videos, or are too large, are refused on the spot (nothing is uploaded)', async () => {
    const user = userEvent.setup({ applyAccept: false })
    newEditor()
    await user.upload(galleryInput(), [photo('notes.pdf', 'application/pdf'), photo('huge.jpg', 'image/jpeg', 11 * 1024 * 1024), photo('huge.mp4', 'video/mp4', 101 * 1024 * 1024)])
    expect(await screen.findByText('notes.pdf is not a photo or a video.')).toBeInTheDocument()
    expect(screen.getByText(/huge\.jpg is too large \(photos can be up to 10 MB\)/)).toBeInTheDocument()
    expect(screen.getByText(/huge\.mp4 is too large \(videos can be up to 100 MB\)/)).toBeInTheDocument()
    expect(uploadMedia).not.toHaveBeenCalled()
  })

  it('a stop holds at most 5 files: extra ones are refused, and the add button disables when full', async () => {
    vi.mocked(uploadMedia).mockImplementation(async (file) => ({ type: 'image', url: `https://res.cloudinary.com/demo/image/upload/v1/f/${file.name}` }))
    newEditor()
    await addStop('place')
    const box = within(stopBox(1, 1))
    await userEvent.upload(box.getByLabelText('Photos and videos for this stop: choose files'), ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'].map((n) => photo(n)))
    expect(uploadMedia).toHaveBeenCalledTimes(5)
    expect(await screen.findByText('6.jpg was not added: you can have at most 5 here.')).toBeInTheDocument()
    await waitFor(() => expect(box.getByText('(5/5)')).toBeInTheDocument())
    expect(box.getByRole('button', { name: /Add photos or videos/ })).toBeDisabled()
  })

  it('cancelling an upload aborts it; leaving the editor aborts unfinished uploads', async () => {
    const signals = []
    vi.mocked(uploadMedia).mockImplementation((file, { signal }) => { signals.push(signal); return new Promise(() => {}) })
    const view = newEditor()
    await userEvent.upload(galleryInput(), [photo('a.jpg'), photo('b.jpg')])
    await userEvent.click(screen.getByRole('button', { name: /Cancel a\.jpg/ }))
    expect(signals[0].aborted).toBe(true)
    expect(screen.queryByRole('progressbar', { name: 'Uploading a.jpg' })).not.toBeInTheDocument()
    expect(signals[1].aborted).toBe(false)
    view.unmount()
    expect(signals[1].aborted).toBe(true)
  })

  it('stop photos from an itinerary being edited are kept when saving', async () => {
    api.itineraries.get.mockResolvedValue(itinerary({ _id: 'i1', status: 'draft' }))
    api.myItineraries.update.mockResolvedValue({ ...itinerary(), status: 'draft' })
    editEditor()
    await screen.findByLabelText('Title')
    expect(within(stopBox(1, 3)).getByText('(1/5)')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const stops = api.myItineraries.update.mock.calls[0][1].days[0].stops
    expect(stops[2].media).toEqual([{ type: 'image', url: 'https://example.com/room.jpg', caption: 'Room' }])
  })
})

// ---------------------------------------------------------------------------------------- routing, nav, login landing
describe('Guide: routing and navigation', () => {
  const app = (route) => render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider><FavoritesProvider><App /></FavoritesProvider></AuthProvider>
    </MemoryRouter>
  )

  it('every guide page is closed to visitors (log in) and to travellers/admins (not allowed, nothing fetched)', async () => {
    for (const route of ['/guide', '/guide/requests', '/guide/profile', '/guide/itineraries', '/guide/itineraries/new', '/guide/itineraries/x/edit']) {
      localStorage.clear()
      const visitor = app(route)
      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
      visitor.unmount()
      for (const user of [tourist, adminUser]) {
        localStorage.clear()
        loginAs(api, user)
        const other = app(route)
        expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
        other.unmount()
      }
    }
    expect(api.bookings.requests).not.toHaveBeenCalled()
    expect(api.myItineraries.list).not.toHaveBeenCalled()
    expect(api.itineraries.get).not.toHaveBeenCalled()
  })

  it('a guide sees their menu (and travellers\' pages are closed to them)', async () => {
    api.bookings.requests.mockResolvedValue([])
    api.myItineraries.list.mockResolvedValue([])
    api.auth.me.mockResolvedValue(me)
    app('/guide')
    expect(await screen.findByRole('link', { name: 'Requests' })).toHaveAttribute('href', '/guide/requests')
    expect(screen.getByRole('link', { name: 'My itineraries' })).toHaveAttribute('href', '/guide/itineraries')
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/guide/profile')
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument()
  })

  it('logging in lands a guide on the dashboard and a traveller on the home page, unless they came from somewhere', async () => {
    localStorage.clear()
    api.auth.login.mockResolvedValue({ token: 't', user: guideUser })
    api.bookings.requests.mockResolvedValue([])
    api.myItineraries.list.mockResolvedValue([])
    api.auth.me.mockResolvedValue(me)
    const guideLogin = app('/login')
    await userEvent.type(screen.getByLabelText('Email'), 'r@t.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rdX')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Rohan' })).toBeInTheDocument()
    guideLogin.unmount()

    localStorage.clear()
    api.auth.login.mockResolvedValue({ token: 't', user: tourist })
    api.destinations.list.mockResolvedValue(page([]))
    api.guides.list.mockResolvedValue(page([]))
    api.itineraries.list.mockResolvedValue(page([]))
    app('/login')
    await userEvent.type(screen.getByLabelText('Email'), 't@t.com')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rdX')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Discover Maharashtra/ })).toBeInTheDocument()
  })
})
