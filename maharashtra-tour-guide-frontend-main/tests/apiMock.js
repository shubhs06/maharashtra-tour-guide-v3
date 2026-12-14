import { vi } from 'vitest'

// Replaces the endpoint functions with vi.fn() but keeps the real helpers (errorMessage, fieldErrors, TOKEN_KEY).
export async function apiModule() {
  const actual = await vi.importActual('../src/lib/api.js')
  return {
    ...actual,
    api: {
      auth: { login: vi.fn(), register: vi.fn(), me: vi.fn() },
      destinations: { list: vi.fn(), meta: vi.fn(), get: vi.fn() },
      guides: { list: vi.fn(), get: vi.fn(), reviews: vi.fn() },
      itineraries: { list: vi.fn(), get: vi.fn() },
      bookings: { create: vi.fn(), mine: vi.fn(), cancel: vi.fn(), requests: vi.fn(), setStatus: vi.fn() },
      reviews: { create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      favorites: { list: vi.fn(), add: vi.fn(), remove: vi.fn() },
      reports: { create: vi.fn() },
      guideProfile: { update: vi.fn() },
      myItineraries: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
      uploads: { sign: vi.fn() },
      admin: {
        stats: vi.fn(),
        users: { list: vi.fn(), get: vi.fn(), setStatus: vi.fn() },
        bookings: { list: vi.fn() },
        reviews: { list: vi.fn(), remove: vi.fn() },
        itineraries: { list: vi.fn(), moderate: vi.fn(), remove: vi.fn() },
        destinations: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
        reports: { list: vi.fn(), resolve: vi.fn() },
        ai: { status: vi.fn(), update: vi.fn(), scan: vi.fn() },
      },
    },
  }
}

// Use instead of vi.resetAllMocks(): clears every mock, then restores the defaults the app always needs
// (a logged-in traveller's favourites are fetched on every page).
export function resetApi(api) {
  vi.resetAllMocks()
  api.favorites.list.mockResolvedValue([])
}
