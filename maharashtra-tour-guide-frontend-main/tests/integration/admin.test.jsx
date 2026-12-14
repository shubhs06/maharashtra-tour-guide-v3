// Admin features against the REAL backend (see vitest.integration.config.js).
// The AI tests need the backend started with tests/integration/fake-ai-provider.cjs and INTEGRATION_AI=fake.
import { render, screen, waitFor, within } from '@testing-library/react'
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
const AI_FAKE = process.env.INTEGRATION_AI === 'fake'
const run = Date.now().toString(36)
const PASSWORD = 'Passw0rdX'
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

const http = axios.create({ baseURL: API })
const auth = (t) => ({ headers: { Authorization: `Bearer ${t}` } })
const post = (url, body, token) => http.post(url, body, token && auth(token)).then((r) => r.data)
const put = (url, body, token) => http.put(url, body, auth(token)).then((r) => r.data)
const patch = (url, body, token) => http.patch(url, body, auth(token)).then((r) => r.data)
const get = (url, token) => http.get(url, token && auth(token)).then((r) => r.data)

const signIn = (s) => { localStorage.setItem(TOKEN_KEY, s.token); localStorage.setItem('mtg_user', JSON.stringify(s.user)) }
const renderApp = (route) => render(
  <MemoryRouter initialEntries={[route]}>
    <AuthProvider><FavoritesProvider><App /></FavoritesProvider></AuthProvider>
  </MemoryRouter>
)
const register = (name, extra = {}) => post('/auth/register', { name, email: `${name.toLowerCase().replace(/\W+/g, '')}-${run}@test.local`, password: PASSWORD, ...extra })
const plan = (title, text = '') => ({ title, summary: text, status: 'published', days: [{ title: 'Day', stops: [{ type: 'place', name: 'Fort', description: text }] }] })

let admin, guide, guide2, tina, tom, goodPlan, badPlan, mongo

beforeAll(async () => {
  if (!API) throw new Error('Set INTEGRATION_API_URL, e.g. http://localhost:5000/api')
  const host = new URL(API).hostname
  if (!['localhost', '127.0.0.1'].includes(host) && !process.env.INTEGRATION_ALLOW_REMOTE) throw new Error(`Refusing to run against ${host}: use a local, throw-away backend`)
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (the seeded admin)')
  admin = await post('/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
  guide = await register('Ada Admintest', { role: 'guide', location: 'Pune', speciality: 'Forts' })
  guide2 = await register('Bea Guidetwo', { role: 'guide', location: 'Mumbai', speciality: 'Food' })
  tina = await register('Tina Adminsee')
  tom = await register('Tom Adminsee')
  goodPlan = await post('/itineraries', plan(`Az${run} Honest plan`, 'Fort and food'), guide.token)
  badPlan = await post('/itineraries', plan(`Az${run} Sketchy plan`, 'BUYPHONES wholesale'), guide.token)
  if (INTEGRATION_MONGO_URI) { mongo = new MongoClient(INTEGRATION_MONGO_URI); await mongo.connect() }
})
afterAll(async () => mongo?.close())

describe('admin: signing in and overview', () => {
  it('logs in through the form, lands on the overview, and shows real numbers', async () => {
    renderApp('/login')
    await userEvent.type(screen.getByLabelText('Email'), ADMIN_EMAIL)
    await userEvent.type(screen.getByLabelText('Password'), ADMIN_PASSWORD)
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument()
    const stats = await get('/admin/stats', admin.token)
    const people = (await screen.findByRole('heading', { name: 'People' })).closest('section')
    expect(within(people).getByText('Guides').nextSibling).toHaveTextContent(String(stats.users.guides))
    expect(screen.getByRole('link', { name: /deactivated users/ })).toHaveAttribute('href', '/admin/users?status=inactive')
    expect(screen.getByRole('navigation', { name: 'Admin sections' })).toBeInTheDocument()
  })

  it('non-admins are turned away by the page and by the server', async () => {
    signIn(guide)
    renderApp('/admin/users')
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
    for (const url of ['/admin/stats', '/admin/users', '/admin/reports', '/admin/moderation/ai']) {
      await expect(get(url, guide.token)).rejects.toMatchObject({ response: { status: 403 } })
      await expect(get(url, tina.token)).rejects.toMatchObject({ response: { status: 403 } })
    }
  })
})

describe('admin: users', () => {
  it('finds a user by search, shows details, deactivates (their login stops working) and reactivates', async () => {
    signIn(admin)
    renderApp('/admin/users')
    await userEvent.type(await screen.findByLabelText('Search name or email'), 'tomadminsee')
    const tomRow = (await screen.findByText('Tom Adminsee', { selector: 'p' })).closest('tr')
    expect(screen.queryByText('Tina Adminsee', { selector: 'p' })).not.toBeInTheDocument()
    await userEvent.click(within(tomRow).getByRole('button', { name: /Details/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Tom Adminsee' })
    expect(within(dialog).getByText('Bookings made').nextSibling).toHaveTextContent('0')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

    await userEvent.click(within(tomRow).getByRole('button', { name: /Deactivate/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Tom Adminsee was deactivated.')).toBeInTheDocument()
    await expect(get('/auth/me', tom.token)).rejects.toMatchObject({ response: { status: 401 } })        // locked out at once
    await expect(post('/auth/login', { email: `tomadminsee-${run}@test.local`, password: PASSWORD })).rejects.toMatchObject({ response: { status: 403 } })

    await userEvent.click(await screen.findByRole('button', { name: /Reactivate/ }))
    expect(await screen.findByText('Tom Adminsee can log in again.')).toBeInTheDocument()
    expect((await get('/auth/me', tom.token)).email).toContain('tomadminsee')
  })

  it('deactivating a guide declines their pending requests, and the page says how many', async () => {
    await post('/bookings', { guideId: guide2.user.id, date: day(9), location: 'Mumbai' }, tina.token)
    signIn(admin)
    renderApp('/admin/users')
    await userEvent.type(await screen.findByLabelText('Search name or email'), 'beaguidetwo')
    await userEvent.click(within((await screen.findByText('Bea Guidetwo', { selector: 'p' })).closest('tr')).getByRole('button', { name: /Deactivate/ }))
    expect(screen.getByText(/pending booking requests are declined automatically/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    expect(await screen.findByText('Bea Guidetwo was deactivated. 1 open booking declined.')).toBeInTheDocument()
    expect((await get('/bookings/my-bookings', tina.token))[0].status).toBe('rejected')
    expect((await get('/guides')).some((g) => g._id === guide2.user.id)).toBe(false)
  })

  it('admin accounts have no deactivate button (and the server refuses it anyway)', async () => {
    signIn(admin)
    renderApp('/admin/users')
    await userEvent.type(await screen.findByLabelText('Search name or email'), ADMIN_EMAIL.split('@')[0])
    const row = (await screen.findAllByText('Administrator', { selector: 'p' }))[0].closest('tr')
    expect(within(row).queryByRole('button', { name: /activate/i })).not.toBeInTheDocument()
    await expect(patch(`/admin/users/${admin.user.id}/status`, { isActive: false }, admin.token)).rejects.toMatchObject({ response: { status: 403 } })
  })
})

describe('admin: destinations', () => {
  const name = `Az${run} Cove`
  let created

  it('adds a destination through the form; it appears on the public site', async () => {
    signIn(admin)
    renderApp('/admin/destinations/new')
    await userEvent.type(await screen.findByLabelText('Name'), name)
    await userEvent.type(screen.getByLabelText('Short description'), 'A quiet cove.')
    await userEvent.type(screen.getByLabelText('Description'), 'Long text about the cove.')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'beach')
    await userEvent.selectOptions(screen.getByLabelText('Region'), 'Konkan')
    await userEvent.type(screen.getByLabelText('District'), 'Ratnagiri')
    await userEvent.click(screen.getByLabelText('Winter'))
    await userEvent.type(screen.getByLabelText('Entry fee (₹)'), '0')
    await userEvent.click(screen.getByRole('button', { name: /Add a tip/ }))
    await userEvent.type(screen.getByLabelText('Tip 1'), 'Go at sunset')
    await userEvent.click(screen.getByRole('button', { name: /Add an image/ }))
    await userEvent.type(screen.getByLabelText('Image address 1'), 'https://example.com/cove.jpg')
    await userEvent.type(screen.getByLabelText('Latitude'), '17.0')
    await userEvent.type(screen.getByLabelText('Longitude'), '73.3')
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    expect(await screen.findByText(`${name} was added.`)).toBeInTheDocument()            // back on the list, with the message
    const pub = await get(`/destinations?search=${encodeURIComponent(name)}`)
    created = pub[0]
    expect(created).toMatchObject({ category: 'beach', district: 'Ratnagiri', entryFee: 0, tips: ['Go at sunset'], images: ['https://example.com/cove.jpg'], bestSeason: ['winter'], lat: 17, lng: 73.3, isActive: true })
  })

  it('a duplicate name is refused by the server and explained', async () => {
    signIn(admin)
    renderApp('/admin/destinations/new')
    await userEvent.type(await screen.findByLabelText('Name'), name)
    await userEvent.type(screen.getByLabelText('Short description'), 's')
    await userEvent.type(screen.getByLabelText('Description'), 'd')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'fort')
    await userEvent.selectOptions(screen.getByLabelText('Region'), 'Konkan')
    await userEvent.type(screen.getByLabelText('District'), 'X')
    await userEvent.click(screen.getByRole('button', { name: 'Add destination' }))
    expect(await screen.findByText('A record with that value already exists')).toBeInTheDocument()
  })

  it('edits it, hides it (public 404, still editable by the admin), shows it again, then deletes it', async () => {
    signIn(admin)
    const edit = renderApp(`/admin/destinations/${created._id}/edit`)
    const nameField = await screen.findByLabelText('Name')
    expect(nameField).toHaveValue(name)
    expect(screen.getByLabelText('Entry fee (₹)')).toHaveValue(0)
    await userEvent.type(screen.getByLabelText('District'), ' East')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(`${name} was updated.`)).toBeInTheDocument()
    expect((await get(`/destinations/${created.slug}`)).district).toBe('Ratnagiri East')
    edit.unmount()

    renderApp(`/admin/destinations?search=${encodeURIComponent(name)}`)
    const row = () => screen.getByText(name, { selector: 'p.font-semibold' }).closest('tr')
    await screen.findByText(name, { selector: 'p.font-semibold' })
    await userEvent.click(within(row()).getByRole('button', { name: /Hide/ }))
    expect(await screen.findByText(`${name} is now hidden from the public.`)).toBeInTheDocument()
    await expect(get(`/destinations/${created.slug}`)).rejects.toMatchObject({ response: { status: 404 } })
    expect((await get(`/destinations/admin/${created._id}`, admin.token)).isActive).toBe(false)
    expect(await within(row()).findByText('Hidden')).toBeInTheDocument()
    await userEvent.click(within(row()).getByRole('button', { name: /Show/ }))
    await screen.findByText(`${name} is now visible to the public.`)
    expect((await get(`/destinations/${created.slug}`)).name).toBe(name)

    await userEvent.click(within(row()).getByRole('button', { name: /Delete/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(await screen.findByText(`${name} was deleted.`)).toBeInTheDocument()
    await expect(get(`/destinations/${created.slug}`)).rejects.toMatchObject({ response: { status: 404 } })
  })
})

describe('admin: itineraries and the report queue', () => {
  it('hides an itinerary with a reason (the guide can read it, the public cannot), then restores it', async () => {
    signIn(admin)
    renderApp('/admin/itineraries')
    const row = () => screen.getByText(`Az${run} Honest plan`, { selector: 'p.font-semibold' }).closest('tr')
    await screen.findByText(`Az${run} Honest plan`, { selector: 'p.font-semibold' })
    await userEvent.click(within(row()).getByRole('button', { name: /Hide/ }))
    await userEvent.type(screen.getByLabelText(/Reason shown to the guide/), 'Needs a clearer description')
    await userEvent.click(screen.getByRole('button', { name: 'Hide itinerary' }))
    expect(await screen.findByText(`"Az${run} Honest plan" is now hidden from travellers.`)).toBeInTheDocument()
    const mine = (await get('/itineraries/mine', guide.token)).find((i) => i._id === goodPlan._id)
    expect(mine).toMatchObject({ hiddenByAdmin: true, moderationReason: 'Needs a clearer description' })
    await expect(get(`/itineraries/${goodPlan._id}`)).rejects.toMatchObject({ response: { status: 404 } })
    expect(await within(row()).findByText('Reason: Needs a clearer description')).toBeInTheDocument()

    await userEvent.click(within(row()).getByRole('button', { name: /Restore/ }))
    await screen.findByText(/visible to travellers again/)
    expect((await get(`/itineraries/${goodPlan._id}`)).title).toBe(`Az${run} Honest plan`)
  })

  it('reports from two travellers show as one item with a count; hiding it from the card closes both reports', async () => {
    await post('/reports', { targetType: 'itinerary', targetId: badPlan._id, reason: 'not_tourism', details: 'Sells phones' }, tina.token)
    await post('/reports', { targetType: 'itinerary', targetId: badPlan._id, reason: 'spam' }, tom.token)
    signIn(admin)
    renderApp('/admin/reports')
    const card = () => screen.getByRole('heading', { name: `Az${run} Sketchy plan` }).closest('li')
    const first = (await screen.findAllByRole('heading', { name: `Az${run} Sketchy plan` }))[0].closest('li')
    expect(within(first).getByText('2 open reports on this item')).toBeInTheDocument()
    expect(within(first).getByText(/Reported by .*Adminsee/)).toBeInTheDocument()

    await userEvent.click(within(first).getByRole('button', { name: 'Hide itinerary…' }))
    await userEvent.type(screen.getByLabelText(/Reason shown to the guide/), 'Promotes a non-tourism business')
    await userEvent.click(screen.getByRole('button', { name: 'Hide itinerary' }))
    expect(await screen.findByText(`"Az${run} Sketchy plan" is now hidden from travellers.`)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('heading', { name: `Az${run} Sketchy plan` })).not.toBeInTheDocument())      // both are gone from the open queue
    await expect(get(`/itineraries/${badPlan._id}`)).rejects.toMatchObject({ response: { status: 404 } })
    const closed = (await get('/admin/reports?status=resolved', admin.token)).filter((r) => r.targetId === badPlan._id)
    expect(closed).toHaveLength(2)
    expect(closed.every((r) => /Hidden by admin: Promotes a non-tourism business/.test(r.adminNote))).toBe(true)
    expect(card).toBeTypeOf('function')
  })

  it('dismisses a report with a note, applying it to every open report on the item', async () => {
    await post('/reports', { targetType: 'itinerary', targetId: goodPlan._id, reason: 'misleading' }, tina.token)
    await post('/reports', { targetType: 'itinerary', targetId: goodPlan._id, reason: 'other', details: 'Not sure about this one' }, tom.token)
    signIn(admin)
    renderApp('/admin/reports')
    const card = (await screen.findAllByRole('heading', { name: `Az${run} Honest plan` }))[0].closest('li')      // one card per report
    await userEvent.click(within(card).getByRole('button', { name: 'Dismiss…' }))
    await userEvent.type(screen.getByLabelText(/Note/), 'Looks accurate to me')
    await userEvent.click(screen.getByLabelText('Apply to the 1 other open report on this item too'))
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(await screen.findByText('Dismissed 2 reports.')).toBeInTheDocument()
    const done = (await get('/admin/reports?status=dismissed', admin.token)).filter((r) => r.targetId === goodPlan._id)
    expect(done).toHaveLength(2)
    expect(done.every((r) => r.adminNote === 'Looks accurate to me')).toBe(true)
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'dismissed')
    expect((await screen.findAllByText(/Dismissed on .*Note: Looks accurate to me/)).length).toBe(2)
  })

  it('deactivating a reported guide from the card locks them out and closes the report', async () => {
    const victim = await register('Vic Reported', { role: 'guide', location: 'Pune', speciality: 'X' })
    await post('/reports', { targetType: 'guide', targetId: victim.user.id, reason: 'misleading', details: 'Asked me to pay outside' }, tina.token)
    signIn(admin)
    renderApp('/admin/reports?targetType=guide')
    const card = (await screen.findByRole('heading', { name: 'Vic Reported' })).closest('li')
    await userEvent.click(within(card).getByRole('button', { name: 'Deactivate guide…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate guide' }))
    expect(await screen.findByText('Vic Reported was deactivated.')).toBeInTheDocument()
    await expect(get('/auth/me', victim.token)).rejects.toMatchObject({ response: { status: 401 } })
    const [closed] = (await get('/admin/reports?status=resolved', admin.token)).filter((r) => r.targetId === victim.user.id)
    expect(closed.adminNote).toBe('Guide deactivated')
  })

  it.skipIf(!INTEGRATION_MONGO_URI)('deleting a reported review from the card removes it, updates the guide\'s rating, and closes the report', async () => {
    const b = await post('/bookings', { guideId: guide.user.id, date: day(3), location: 'Pune' }, tom.token)
    await put(`/bookings/${b._id}/status`, { status: 'accepted' }, guide.token)
    await mongo.db().collection('bookings').updateOne({ _id: new ObjectId(b._id) }, { $set: { date: new Date(Date.now() - 3 * 864e5) } })
    const rv = await post(`/guides/${guide.user.id}/reviews`, { rating: 1, comment: 'Awful, buy my crypto' }, tom.token)
    await post('/reports', { targetType: 'review', targetId: rv._id, reason: 'spam' }, tina.token)
    expect((await get(`/guides/${guide.user.id}`)).ratingCount).toBe(1)

    signIn(admin)
    renderApp('/admin/reports?targetType=review')
    const card = (await screen.findByText(/Review \(1\/5\): Awful/, { selector: 'h3' })).closest('li')
    await userEvent.click(within(card).getByRole('button', { name: 'Delete review…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    expect(await screen.findByText('The review was deleted.')).toBeInTheDocument()
    expect(await get(`/guides/${guide.user.id}`)).toMatchObject({ ratingCount: 0, ratingAverage: 0 })
    expect((await get('/admin/reports?status=resolved', admin.token)).find((r) => r.targetId === rv._id).adminNote).toBe('Review deleted')
  })

  it('the reviews and bookings pages show real records', async () => {
    signIn(admin)
    const bookings = renderApp('/admin/bookings')
    expect(await screen.findByText(/booking[s]? found/)).toBeInTheDocument()
    expect(screen.getAllByText('Tina Adminsee').length).toBeGreaterThan(0)
    bookings.unmount()
    renderApp('/admin/reviews')
    expect((await screen.findAllByText(/review[s]? found|No reviews/)).length).toBeGreaterThan(0)
  })
})

describe('admin: AI flagging panel', () => {
  let aiPlan
  beforeAll(async () => { aiPlan = await post('/itineraries', plan(`Az${run} AI target`, 'BUYPHONES wholesale'), guide.token) })

  it.skipIf(AI_FAKE)('without an API key on the server: says so, the switch is locked, and "check now" is refused by the server', async () => {
    signIn(admin)
    renderApp('/admin/ai')
    expect(await screen.findByText('Not set up yet.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Automatic flagging' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Item id'), goodPlan._id)
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText(/No API key is configured on the server/)).toBeInTheDocument()
    await expect(put('/admin/moderation/ai', { enabled: true }, admin.token)).rejects.toMatchObject({ response: { status: 409 } })
  })

  it.skipIf(!AI_FAKE)('with a key: "Check now" flags the off-topic plan into the queue and clears the honest one; nothing is hidden', async () => {
    signIn(admin)
    const panel = renderApp('/admin/ai')
    expect(await screen.findByText('API key found')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Automatic flagging' })).toBeEnabled()
    expect(screen.getByRole('switch', { name: 'Automatic flagging' })).toHaveAttribute('aria-checked', 'false')

    await userEvent.type(screen.getByLabelText('Item id'), aiPlan._id)
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText('Flagged: Not related to tourism (93% sure). Advertises phones, not tourism.')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Item id'))
    await userEvent.type(screen.getByLabelText('Item id'), goodPlan._id)
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await screen.findByText(/Looks fine \(97% sure\)/)).toBeInTheDocument()
    panel.unmount()

    const flags = (await get('/admin/reports?source=ai&status=open', admin.token)).filter((r) => r.targetId === aiPlan._id)
    expect(flags).toHaveLength(1)
    expect(flags[0]).toMatchObject({ reason: 'not_tourism', aiConfidence: 0.93 })
    renderApp('/admin/reports?source=ai')
    const card = (await screen.findAllByRole('heading', { name: `Az${run} AI target` }))[0].closest('li')
    expect(within(card).getByText('🤖 AI flag')).toBeInTheDocument()
    expect(within(card).getByText(/93% confident\. Advertises phones, not tourism\./)).toBeInTheDocument()
  })

  it.skipIf(!AI_FAKE)('turning it on through the switch makes new content get checked automatically; settings persist; it never hides anything', async () => {
    signIn(admin)
    const panel = renderApp('/admin/ai')
    await userEvent.click(await screen.findByRole('switch', { name: 'Automatic flagging' }))
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Automatic flagging' })).toHaveAttribute('aria-checked', 'true'))
    expect(await screen.findByText('On: new content is checked automatically')).toBeInTheDocument()
    expect((await get('/admin/moderation/ai', admin.token)).active).toBe(true)

    const threshold = screen.getByLabelText('Sensitivity threshold')
    await userEvent.clear(threshold); await userEvent.type(threshold, '0.85')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument()
    expect((await get('/admin/moderation/ai', admin.token)).threshold).toBe(0.85)

    // a guide publishes something off-topic: the AI notices on its own
    const newPlan = await post('/itineraries', plan(`Az${run} Auto-checked plan`, 'BUYPHONES again'), guide.token)
    await waitFor(async () => expect((await get('/admin/reports?source=ai&status=open', admin.token)).some((r) => r.targetId === newPlan._id)).toBe(true), { timeout: 8000 })
    expect((await get(`/itineraries/${newPlan._id}`)).title).toContain('Auto-checked')            // still public: the AI only suggests
    expect((await get(`/itineraries/${aiPlan._id}`)).title).toContain('AI target')                // ...and so is the one flagged earlier
    expect((await get('/admin/moderation/ai', admin.token)).openAiFlags).toBeGreaterThanOrEqual(2)

    await userEvent.click(screen.getByRole('switch', { name: 'Automatic flagging' }))             // and off again
    await waitFor(async () => expect((await get('/admin/moderation/ai', admin.token)).enabled).toBe(false))
    panel.unmount()
  })
})
