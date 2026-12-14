import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AuthProvider } from './context/AuthProvider'
import { FavoritesProvider } from './context/FavoritesProvider'
import { api } from './lib/api'
import { bucketOf, canCancel, statusInfo, todayInputValue } from './lib/bookings'
import { formatDay } from './lib/format'
import { resetApi } from '../tests/apiMock.js'
import { renderAt, loginAs } from '../tests/render'
import { adminUser, booking, dayFromNow, destination, guide, guideUser, httpError, itinerary, itineraryCard, review, tourist } from '../tests/fixtures'
import BookButton from './components/BookButton'
import FavoriteButton from './components/FavoriteButton'
import ReportButton from './components/ReportButton'
import ReviewModal from './components/ReviewModal'
import Favorites from './pages/Favorites'
import GuideDetail from './pages/GuideDetail'
import ItineraryDetail from './pages/ItineraryDetail'
import MyBookings from './pages/MyBookings'

vi.mock('./lib/api', async () => (await import('../tests/apiMock.js')).apiModule())

const page = (items, total = items.length) => ({ items, total })
beforeEach(() => {
  resetApi(api)
  api.itineraries.list.mockResolvedValue(page([]))
})

// ------------------------------------------------------------------------------------------ helpers
describe('booking helpers', () => {
  const now = new Date(dayFromNow(0))
  it('buckets: cancelled/declined are closed; otherwise by whether the day has passed (today is still upcoming)', () => {
    expect(bucketOf({ status: 'cancelled', date: dayFromNow(5) }, now)).toBe('closed')
    expect(bucketOf({ status: 'rejected', date: dayFromNow(-5) }, now)).toBe('closed')
    expect(bucketOf({ status: 'pending', date: dayFromNow(1) }, now)).toBe('upcoming')
    expect(bucketOf({ status: 'accepted', date: dayFromNow(0) }, now)).toBe('upcoming')
    expect(bucketOf({ status: 'accepted', date: dayFromNow(-1) }, now)).toBe('past')
    expect(bucketOf({ status: 'pending', date: dayFromNow(-1) }, now)).toBe('past')
  })
  it('status wording', () => {
    expect(statusInfo({ status: 'pending', date: dayFromNow(2) }, now).label).toBe('Waiting for the guide')
    expect(statusInfo({ status: 'pending', date: dayFromNow(-2) }, now).label).toBe('Expired')
    expect(statusInfo({ status: 'accepted', date: dayFromNow(2) }, now).label).toBe('Confirmed')
    expect(statusInfo({ status: 'accepted', date: dayFromNow(-2) }, now).label).toBe('Completed')
    expect(statusInfo({ status: 'rejected', date: dayFromNow(2) }, now).label).toBe('Declined by the guide')
    expect(statusInfo({ status: 'cancelled', date: dayFromNow(2) }, now).label).toBe('Cancelled')
  })
  it('cancel rule matches the server: pending/accepted and not in the past', () => {
    expect(canCancel({ status: 'pending', date: dayFromNow(1) }, now)).toBe(true)
    expect(canCancel({ status: 'accepted', date: dayFromNow(0) }, now)).toBe(true)
    expect(canCancel({ status: 'accepted', date: dayFromNow(-1) }, now)).toBe(false)
    expect(canCancel({ status: 'rejected', date: dayFromNow(3) }, now)).toBe(false)
    expect(canCancel({ status: 'cancelled', date: dayFromNow(3) }, now)).toBe(false)
  })
  it('todayInputValue is YYYY-MM-DD in local time; formatDay shows the stored calendar day in any time zone', () => {
    expect(todayInputValue(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(todayInputValue(new Date(2026, 11, 31))).toBe('2026-12-31')
    expect(formatDay('2026-12-10T00:00:00.000Z')).toMatch(/10 Dec,? 2026/)
    expect(formatDay('')).toBe('')
  })
})

// ------------------------------------------------------------------------------------------ favourites
function Hearts() {
  return <><FavoriteButton destinationId="d1" name="Raigad Fort" /><FavoriteButton destinationId="d2" name="Tarkarli" /></>
}

describe('favourites', () => {
  it('visitors who are not logged in get a "log in to save" link (no requests made)', () => {
    renderAt(<Hearts />)
    expect(screen.getByRole('link', { name: 'Log in to save Raigad Fort' })).toHaveAttribute('href', '/login')
    expect(api.favorites.list).not.toHaveBeenCalled()
  })

  it('guides and admins see no heart and trigger no requests', async () => {
    for (const user of [guideUser, adminUser]) {
      loginAs(api, user)
      const { unmount } = renderAt(<Hearts />)
      await waitFor(() => expect(api.auth.me).toHaveBeenCalled())
      await screen.findByText((_, el) => el?.tagName === 'DIV' && false).catch(() => {})
      expect(screen.queryByRole('button', { name: /favourites/ })).not.toBeInTheDocument()
      expect(api.favorites.list).not.toHaveBeenCalled()
      unmount()
      localStorage.clear()
    }
  })

  it('a traveller sees saved hearts, and toggling saves/removes with the server', async () => {
    loginAs(api, tourist)
    api.favorites.list.mockResolvedValue([destination({ _id: 'd1' })])
    api.favorites.add.mockResolvedValue({ favorited: true })
    api.favorites.remove.mockResolvedValue({ favorited: false })
    renderAt(<Hearts />)
    const saved = await screen.findByRole('button', { name: 'Remove Raigad Fort from favourites' })
    expect(saved).toHaveAttribute('aria-pressed', 'true')
    const other = screen.getByRole('button', { name: 'Save Tarkarli to favourites' })
    expect(other).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(other)
    expect(api.favorites.add).toHaveBeenCalledWith('d2')
    expect(await screen.findByRole('button', { name: 'Remove Tarkarli from favourites' })).toBeInTheDocument()
    await userEvent.click(saved)
    expect(api.favorites.remove).toHaveBeenCalledWith('d1')
    expect(await screen.findByRole('button', { name: 'Save Raigad Fort to favourites' })).toBeInTheDocument()
  })

  it('the heart flips at once; if the server refuses it flips back and says so', async () => {
    loginAs(api, tourist)
    let fail
    api.favorites.add.mockImplementation(() => new Promise((_, reject) => (fail = reject)))
    renderAt(<Hearts />)
    await userEvent.click(await screen.findByRole('button', { name: 'Save Tarkarli to favourites' }))
    expect(screen.getByRole('button', { name: 'Remove Tarkarli from favourites' })).toBeInTheDocument()   // optimistic
    fail(httpError(500, 'boom'))
    expect(await screen.findByRole('button', { name: 'Save Tarkarli to favourites' })).toBeInTheDocument() // rolled back
    expect(screen.getAllByRole('status').map((n) => n.textContent).join(' ')).toMatch(/could not update your favourites/i)
  })

  it('Favourites page: lists saved destinations; un-saving one removes it at once; empty state', async () => {
    loginAs(api, tourist)
    api.favorites.list.mockResolvedValue([destination({ _id: 'd1' }), destination({ _id: 'd2', name: 'Tarkarli Beach', slug: 'tarkarli' })])
    api.favorites.remove.mockResolvedValue({ favorited: false })
    renderAt(<Favorites />)
    expect(await screen.findByText('Tarkarli Beach')).toBeInTheDocument()
    expect(screen.getByText('Raigad Fort')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Tarkarli Beach from favourites' }))
    await waitFor(() => expect(screen.queryByText('Tarkarli Beach')).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Remove Raigad Fort from favourites' }))
    expect(await screen.findByText('No favourites yet')).toBeInTheDocument()
  })
})

// ------------------------------------------------------------------------------------------ booking
const bookButton = (user, props = {}) => {
  if (user) loginAs(api, user)
  return renderAt(<BookButton guide={{ _id: 'g1', name: 'Rohan Patil' }} {...props} />)
}

describe('BookButton', () => {
  it('visitor: asked to log in; guide/admin: nothing; traveller: a button', async () => {
    bookButton(null)
    expect(screen.getByRole('link', { name: 'Log in to book' })).toHaveAttribute('href', '/login')
  })
  it('guides and admins cannot book', async () => {
    for (const user of [guideUser, adminUser]) {
      const { unmount } = bookButton(user)
      await waitFor(() => expect(api.auth.me).toHaveBeenCalled())
      expect(screen.queryByRole('button', { name: /book/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /book/i })).not.toBeInTheDocument()
      unmount()
      localStorage.clear()
    }
  })
  it('traveller: opens the booking form', async () => {
    bookButton(tourist)
    await userEvent.click(await screen.findByRole('button', { name: 'Book this guide' }))
    expect(screen.getByRole('dialog', { name: 'Book Rohan Patil' })).toBeInTheDocument()
  })
})

describe('Booking form', () => {
  const open = async (props) => {
    bookButton(tourist, props)
    await userEvent.click(await screen.findByRole('button', { name: /Book this/ }))
    return screen.getByRole('dialog')
  }
  const fillValid = async (date = '2099-01-15') => {
    fireEvent.change(screen.getByLabelText('Tour date'), { target: { value: date } })
    await userEvent.type(screen.getByLabelText('Where should the guide meet you?'), 'Pune railway station')
  }

  it('date cannot be earlier than today (min attribute) and everything required is checked before sending', async () => {
    await open()
    expect(screen.getByLabelText('Tour date')).toHaveAttribute('min', todayInputValue())
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(screen.getByText('Choose the day you want the tour')).toBeInTheDocument()
    expect(screen.getByText(/Tell the guide where to meet you/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tour date'), { target: { value: '2000-01-01' } })
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(screen.getByText('The tour date cannot be in the past')).toBeInTheDocument()
    expect(api.bookings.create).not.toHaveBeenCalled()
  })

  it('sends the request (optional message left out when empty), then shows a success screen with a link', async () => {
    api.bookings.create.mockResolvedValue({ _id: 'b1' })
    await open()
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(api.bookings.create).toHaveBeenCalledWith({ guideId: 'g1', date: '2099-01-15', location: 'Pune railway station' })
    expect(await screen.findByText('Rohan Patil has your request.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/my-bookings')
  })

  it('includes a trimmed message and the chosen itinerary', async () => {
    api.bookings.create.mockResolvedValue({ _id: 'b1' })
    await open({ itineraries: [{ _id: 'i1', title: 'Fort weekend', durationDays: 2 }, { _id: 'i2', title: 'Beach day', durationDays: 1 }] })
    await userEvent.selectOptions(screen.getByLabelText('Itinerary (optional)'), 'i2')
    await fillValid()
    await userEvent.type(screen.getByLabelText(/Message to the guide/), '  Two adults  ')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(api.bookings.create).toHaveBeenCalledWith({ guideId: 'g1', date: '2099-01-15', location: 'Pune railway station', message: 'Two adults', itineraryId: 'i2' })
  })

  it('"Book this itinerary" arrives with that itinerary already selected', async () => {
    await open({ itineraries: [{ _id: 'i1', title: 'Fort weekend', durationDays: 2 }], itineraryId: 'i1', label: 'Book this itinerary' })
    expect(screen.getByLabelText('Itinerary (optional)')).toHaveValue('i1')
  })

  it('server refusals are explained and the form stays open to fix them', async () => {
    api.bookings.create.mockRejectedValue(httpError(409, 'You already have a booking with this guide on that date'))
    await open()
    await fillValid()
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already have a booking')
    expect(screen.getByRole('button', { name: 'Send request' })).toBeEnabled()

    api.bookings.create.mockRejectedValue(httpError(400, 'Tour date cannot be in the past', [{ field: 'date', message: 'Tour date cannot be in the past' }]))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(screen.getByLabelText('Tour date')).toHaveAttribute('aria-invalid', 'true'))
  })
})

// ------------------------------------------------------------------------------------------ my bookings
const sample = () => [
  booking({ _id: 'up1', status: 'pending', date: dayFromNow(5) }),
  booking({ _id: 'up2', status: 'accepted', date: dayFromNow(10), itinerary: { _id: 'i1', title: 'Fort weekend', durationDays: 2 }, itineraryTitle: 'Fort weekend' }),
  booking({ _id: 'past1', status: 'accepted', date: dayFromNow(-5), canReview: true }),
  booking({ _id: 'past2', status: 'accepted', date: dayFromNow(-9), reviewed: true }),
  booking({ _id: 'past3', status: 'pending', date: dayFromNow(-2) }),
  booking({ _id: 'cl1', status: 'rejected', date: dayFromNow(3) }),
  booking({ _id: 'cl2', status: 'cancelled', date: dayFromNow(4), itinerary: null, itineraryTitle: 'Deleted plan' }),
]

describe('My bookings', () => {
  const show = () => { loginAs(api, tourist); return renderAt(<MyBookings />) }

  it('opens on Upcoming, with counts, statuses and actions that match each booking', async () => {
    api.bookings.mine.mockResolvedValue(sample())
    show()
    expect(await screen.findByRole('tab', { name: /Upcoming \(2\)/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /Past \(3\)/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Cancelled & declined \(2\)/ })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByText('Waiting for the guide')).toBeInTheDocument()          // soonest first
    expect(within(items[1]).getByText('Confirmed')).toBeInTheDocument()
    expect(within(items[1]).getByRole('link', { name: 'Fort weekend' })).toHaveAttribute('href', '/itineraries/i1')
    expect(within(items[1]).getByRole('link', { name: 'Rohan Patil' })).toHaveAttribute('href', '/guides/g1')
    expect(screen.getAllByRole('button', { name: 'Cancel booking' })).toHaveLength(2)
  })

  it('Past: completed tours can be reviewed once; expired requests have no actions', async () => {
    api.bookings.mine.mockResolvedValue(sample())
    show()
    await userEvent.click(await screen.findByRole('tab', { name: /Past/ }))
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    // most recent first: expired request (-2 days), completed tour (-5), completed + already reviewed (-9)
    expect(within(items[0]).getByText('Expired')).toBeInTheDocument()
    expect(within(items[0]).queryByRole('button')).not.toBeInTheDocument()
    expect(within(items[1]).getByText('Completed')).toBeInTheDocument()
    expect(within(items[1]).getByRole('button', { name: '★ Write a review' })).toBeInTheDocument()
    expect(within(items[2]).getByText('You reviewed this tour')).toBeInTheDocument()
    expect(within(items[2]).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()  // past tours cannot be cancelled
  })

  it('Cancelled & declined: no actions; a deleted itinerary still shows its saved title', async () => {
    api.bookings.mine.mockResolvedValue(sample())
    show()
    await userEvent.click(await screen.findByRole('tab', { name: /Cancelled/ }))
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(screen.getByText('Declined by the guide')).toBeInTheDocument()
    expect(screen.getByText('Deleted plan')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Deleted plan' })).not.toBeInTheDocument()
    for (const li of items) expect(within(li).queryByRole('button')).not.toBeInTheDocument()
  })

  it('if nothing is upcoming it opens on the first tab that has bookings', async () => {
    api.bookings.mine.mockResolvedValue([booking({ _id: 'x', status: 'cancelled' })])
    show()
    expect(await screen.findByRole('tab', { name: /Cancelled/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('cancelling asks first, then cancels and refreshes the list', async () => {
    api.bookings.mine.mockResolvedValueOnce([booking({ _id: 'up1' })]).mockResolvedValue([booking({ _id: 'up1', status: 'cancelled' })])
    api.bookings.cancel.mockResolvedValue({})
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    expect(screen.getByRole('dialog', { name: 'Cancel this booking?' })).toBeInTheDocument()
    expect(api.bookings.cancel).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
    expect(api.bookings.cancel).toHaveBeenCalledWith('up1')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // nothing is upcoming any more, so the page moves to the tab that now holds the cancelled booking
    expect(await screen.findByRole('tab', { name: /Cancelled & declined \(1\)/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Cancelled', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Upcoming \(0\)/ })).toBeInTheDocument()
  })

  it('"Keep it" does nothing; a server failure shows the reason and keeps the booking', async () => {
    api.bookings.mine.mockResolvedValue([booking({ _id: 'up1' })])
    api.bookings.cancel.mockRejectedValue(httpError(409, 'A past tour cannot be cancelled'))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.bookings.cancel).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel booking' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A past tour cannot be cancelled')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('writing a review: needs stars, posts to the right guide, then the booking shows as reviewed', async () => {
    api.bookings.mine.mockResolvedValueOnce([booking({ _id: 'p', status: 'accepted', date: dayFromNow(-3), canReview: true })])
      .mockResolvedValue([booking({ _id: 'p', status: 'accepted', date: dayFromNow(-3), reviewed: true })])
    api.reviews.create.mockResolvedValue({})
    show()
    await userEvent.click(await screen.findByRole('button', { name: '★ Write a review' }))
    expect(screen.getByRole('dialog', { name: 'Review Rohan Patil' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
    expect(screen.getByText('Choose a rating from 1 to 5 stars')).toBeInTheDocument()
    expect(api.reviews.create).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }))
    await userEvent.type(screen.getByLabelText(/Your experience/), '  Wonderful day  ')
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
    expect(api.reviews.create).toHaveBeenCalledWith('g1', { rating: 5, comment: 'Wonderful day' })
    expect(await screen.findByText('You reviewed this tour')).toBeInTheDocument()
  })

  it('empty account, server error with retry', async () => {
    api.bookings.mine.mockResolvedValueOnce([])
    const first = show()
    expect(await screen.findByText("You haven't booked a tour yet")).toBeInTheDocument()
    first.unmount()
    api.bookings.mine.mockRejectedValueOnce({ code: 'ERR_NETWORK', request: {} }).mockResolvedValue([booking()])
    renderAt(<MyBookings />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Waiting for the guide')).toBeInTheDocument()
  })
})

// ------------------------------------------------------------------------------------------ reviews + guide page
describe('ReviewModal', () => {
  it('editing sends the changes to that review and reports success', async () => {
    api.reviews.update.mockResolvedValue({})
    const onSaved = vi.fn()
    renderAt(<ReviewModal guide={{ _id: 'g1', name: 'Rohan' }} review={review()} onClose={() => {}} onSaved={onSaved} />)
    expect(screen.getByRole('dialog', { name: 'Edit your review' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '4 stars' })).toBeChecked()
    expect(screen.getByLabelText(/Your experience/)).toHaveValue('Great trek!')
    await userEvent.click(screen.getByRole('radio', { name: '2 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.reviews.update).toHaveBeenCalledWith('r1', { rating: 2, comment: 'Great trek!' })
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })
  it('server refusal (e.g. not eligible) is shown and nothing is reported as saved', async () => {
    api.reviews.create.mockRejectedValue(httpError(403, 'You can review a guide only after completing an accepted tour with them'))
    const onSaved = vi.fn()
    renderAt(<ReviewModal guide={{ _id: 'g1', name: 'Rohan' }} onClose={() => {}} onSaved={onSaved} />)
    await userEvent.click(screen.getByRole('radio', { name: '3 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('only after completing')
    expect(onSaved).not.toHaveBeenCalled()
  })
})

describe('Guide page for travellers', () => {
  const at = () => renderAt(<GuideDetail />, { path: '/guides/:id', route: '/guides/g1' })
  beforeEach(() => {
    api.guides.get.mockResolvedValue(guide())
    api.itineraries.list.mockResolvedValue(page([itineraryCard()]))
    api.guides.reviews.mockResolvedValue(page([review(), review({ _id: 'r2', tourist: { _id: 'u2', name: 'Tom' }, comment: 'Fine' })], 2))
  })

  it('a traveller can book, offering that guide\'s itineraries as choices', async () => {
    loginAs(api, tourist)
    at()
    await userEvent.click(await screen.findByRole('button', { name: 'Book this guide' }))
    const select = screen.getByLabelText('Itinerary (optional)')
    expect(within(select).getByRole('option', { name: /Two days in the Sahyadris \(2 days\)/ })).toBeInTheDocument()
  })

  it('a visitor is asked to log in; the guide themself sees no booking button', async () => {
    const visitor = at()
    expect(await screen.findByRole('link', { name: 'Log in to book' })).toBeInTheDocument()
    visitor.unmount()
    loginAs(api, guideUser)
    at()
    await screen.findByRole('heading', { level: 1, name: 'Rohan Patil' })
    expect(screen.queryByRole('button', { name: /Book this guide/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Log in to book' })).not.toBeInTheDocument()
  })

  it('own review: Edit/Delete; other travellers\' reviews: Report', async () => {
    loginAs(api, tourist)
    at()
    const mine = (await screen.findByText('Great trek!')).closest('li')
    expect(within(mine).getByText('You')).toBeInTheDocument()
    expect(within(mine).getByRole('button', { name: /Edit/ })).toBeInTheDocument()
    expect(within(mine).queryByRole('button', { name: /Report/ })).not.toBeInTheDocument()
    const theirs = screen.getByText('Fine').closest('li')
    expect(within(theirs).getByRole('button', { name: /Report review/ })).toBeInTheDocument()
    expect(within(theirs).queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
  })

  it('editing your review refreshes the reviews and the guide\'s rating', async () => {
    loginAs(api, tourist)
    api.reviews.update.mockResolvedValue({})
    at()
    const mine = (await screen.findByText('Great trek!')).closest('li')
    await userEvent.click(within(mine).getByRole('button', { name: /Edit/ }))
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }))
    const guideCalls = api.guides.get.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api.reviews.update).toHaveBeenCalledWith('r1', { rating: 5, comment: 'Great trek!' })
    await waitFor(() => expect(api.guides.get.mock.calls.length).toBe(guideCalls + 1))
  })

  it('deleting your review asks first, then removes it and refreshes', async () => {
    loginAs(api, tourist)
    api.reviews.remove.mockResolvedValue({})
    at()
    const mine = (await screen.findByText('Great trek!')).closest('li')
    await userEvent.click(within(mine).getByRole('button', { name: /Delete/ }))
    expect(api.reviews.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(api.reviews.remove).toHaveBeenCalledWith('r1')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

// ------------------------------------------------------------------------------------------ reporting
describe('ReportButton', () => {
  const show = (props = {}) => renderAt(<ReportButton targetType="itinerary" targetId="i1" ownerId="g1" label="Report this itinerary" {...props} />)

  it('is hidden from visitors, admins, and the owner of the content', async () => {
    show()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    for (const user of [adminUser, guideUser]) {                  // guideUser (id g1) owns it
      localStorage.clear()
      loginAs(api, user)
      const { unmount } = show()
      await waitFor(() => expect(api.auth.me).toHaveBeenCalled())
      expect(screen.queryByRole('button', { name: /Report/ })).not.toBeInTheDocument()
      unmount()
    }
  })

  it('travellers and other guides can report', async () => {
    loginAs(api, { ...guideUser, id: 'someone-else' })
    show()
    expect(await screen.findByRole('button', { name: /Report this itinerary/ })).toBeInTheDocument()
  })

  it('needs a reason ("other" also needs words), sends it, and thanks the reporter', async () => {
    loginAs(api, tourist)
    api.reports.create.mockResolvedValue({})
    show()
    await userEvent.click(await screen.findByRole('button', { name: /Report this itinerary/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(screen.getByText('Please choose what is wrong')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('What is wrong?'), 'other')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(screen.getByText('Please describe the problem')).toBeInTheDocument()
    expect(api.reports.create).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Tell us more'), ' Sells phones ')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(api.reports.create).toHaveBeenCalledWith({ targetType: 'itinerary', targetId: 'i1', reason: 'other', details: 'Sells phones' })
    expect(await screen.findByText(/An admin will review this itinerary/)).toBeInTheDocument()
  })

  it('shows the reason when the server refuses (e.g. already reported)', async () => {
    loginAs(api, tourist)
    api.reports.create.mockRejectedValue(httpError(409, 'You have already reported this'))
    show({ targetType: 'review', label: 'Report review' })
    await userEvent.click(await screen.findByRole('button', { name: /Report review/ }))
    await userEvent.selectOptions(screen.getByLabelText('What is wrong?'), 'spam')
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already reported')
    expect(api.reports.create).toHaveBeenCalledWith({ targetType: 'review', targetId: 'i1', reason: 'spam' })
  })
})

// ------------------------------------------------------------------------------------------ itinerary page + routing
describe('Itinerary page for travellers', () => {
  const at = () => renderAt(<ItineraryDetail />, { path: '/itineraries/:id', route: '/itineraries/i1' })

  it('"Book this itinerary" sends the request for that itinerary to its guide', async () => {
    loginAs(api, tourist)
    api.itineraries.get.mockResolvedValue(itinerary())
    api.bookings.create.mockResolvedValue({})
    at()
    await userEvent.click(await screen.findByRole('button', { name: 'Book this itinerary' }))
    expect(screen.getByLabelText('Itinerary (optional)')).toHaveValue('i1')
    fireEvent.change(screen.getByLabelText('Tour date'), { target: { value: '2099-03-01' } })
    await userEvent.type(screen.getByLabelText('Where should the guide meet you?'), 'Mumbai CST')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(api.bookings.create).toHaveBeenCalledWith({ guideId: 'g1', date: '2099-03-01', location: 'Mumbai CST', itineraryId: 'i1' })
    expect(await screen.findByText('Rohan Patil has your request.')).toBeInTheDocument()
  })

  it('drafts and admin-hidden plans cannot be booked or reported', async () => {
    loginAs(api, tourist)
    api.itineraries.get.mockResolvedValue(itinerary({ status: 'draft' }))
    const draft = at()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'Book this itinerary' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Report/ })).not.toBeInTheDocument()
    draft.unmount()
    api.itineraries.get.mockResolvedValue(itinerary({ hiddenByAdmin: true }))
    at()
    await screen.findByText('Hidden by an admin')
    expect(screen.queryByRole('button', { name: 'Book this itinerary' })).not.toBeInTheDocument()
  })

  it('travellers can report a published itinerary', async () => {
    loginAs(api, tourist)
    api.itineraries.get.mockResolvedValue(itinerary())
    at()
    expect(await screen.findByRole('button', { name: /Report this itinerary/ })).toBeInTheDocument()
  })
})

describe('routing and navigation', () => {
  const app = (route) => render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <FavoritesProvider>
          <App />
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>
  )

  it('My bookings and Favourites need a login: visitors are sent to log in', async () => {
    for (const route of ['/my-bookings', '/favorites']) {
      const { unmount } = app(route)
      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
      unmount()
    }
  })

  it('guides and admins are told these pages are not for them (and nothing is fetched)', async () => {
    for (const user of [guideUser, adminUser]) {
      localStorage.clear()
      loginAs(api, user)
      const { unmount } = app('/my-bookings')
      expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
      expect(api.bookings.mine).not.toHaveBeenCalled()
      unmount()
    }
  })

  it('travellers see the extra menu links; guides and visitors do not', async () => {
    api.destinations.list.mockResolvedValue(page([]))
    api.guides.list.mockResolvedValue(page([]))
    const visitor = app('/')
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument()
    visitor.unmount()
    loginAs(api, tourist)
    app('/')
    expect(await screen.findByRole('link', { name: 'My bookings' })).toHaveAttribute('href', '/my-bookings')
    expect(screen.getByRole('link', { name: 'Favourites' })).toHaveAttribute('href', '/favorites')
  })
})
