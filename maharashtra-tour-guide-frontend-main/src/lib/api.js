import axios from 'axios'

// Dev: "/api" (Vite proxies it to the local backend). Production: VITE_API_URL, or the original Render URL.
const baseURL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : 'https://maharashtra-tour-guide-v2.onrender.com/api')

export const TOKEN_KEY = 'mtg_token'

const http = axios.create({ baseURL, timeout: 60000 }) // free hosting can take ~30-60s to wake up

http.interceptors.request.use((req) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) req.headers.Authorization = `Bearer ${token}`
  return req
})

// A 401 while we hold a token means it expired or the account was deactivated: tell the app to log out.
http.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) {
      window.dispatchEvent(new Event('auth:expired'))
    }
    return Promise.reject(err)
  }
)

// ---- errors ----------------------------------------------------------------
export function errorMessage(err) {
  if (err?.code === 'ERR_CANCELED') return ''
  if (err?.response?.data?.message) return err.response.data.message
  if (err?.code === 'ECONNABORTED') return 'The server is taking too long to respond. It may be waking up, so please try again in a moment.'
  if (err?.request || err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your connection and try again.'
  return 'Something went wrong. Please try again.'
}

// Server validation errors look like [{ field: "password", message: "..." }, ...]
// Returns { password: "...", "days[0].stops[1].name": "..." }
export function fieldErrors(err) {
  const list = err?.response?.data?.errors
  if (!Array.isArray(list)) return {}
  const out = {}
  for (const e of list) if (e.field && !out[e.field]) out[e.field] = e.message
  return out
}

// ---- helpers ---------------------------------------------------------------
const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''))

// List endpoints return an array and put the total in X-Total-Count
async function list(url, params, signal) {
  const res = await http.get(url, { params: clean(params), signal })
  return { items: res.data, total: Number(res.headers['x-total-count'] ?? res.data.length) }
}
const get = (url, params, signal) => http.get(url, { params: clean(params), signal }).then((r) => r.data)

// ---- endpoints ---------------------------------------------------------------
export const api = {
  auth: {
    login: (body) => http.post('/auth/login', body).then((r) => r.data),
    register: (body) => http.post('/auth/register', body).then((r) => r.data),
    me: (signal) => get('/auth/me', undefined, signal),
  },
  destinations: {
    list: (params, signal) => list('/destinations', params, signal),
    meta: (signal) => get('/destinations/meta', undefined, signal),
    get: (idOrSlug, signal) => get(`/destinations/${encodeURIComponent(idOrSlug)}`, undefined, signal),
  },
  guides: {
    list: (params, signal) => list('/guides', params, signal),
    get: (id, signal) => get(`/guides/${id}`, undefined, signal),
    reviews: (id, params, signal) => list(`/guides/${id}/reviews`, params, signal),
  },
  itineraries: {
    list: (params, signal) => list('/itineraries', params, signal),
    get: (id, signal) => get(`/itineraries/${id}`, undefined, signal),
  },
  // ---- tourist features
  bookings: {
    requests: (signal) => get('/bookings/requests', undefined, signal), // guide: requests made to me
    setStatus: (id, status) => http.put(`/bookings/${id}/status`, { status }).then((r) => r.data), // guide: accepted | rejected
    create: (body) => http.post('/bookings', body).then((r) => r.data),
    mine: (signal) => get('/bookings/my-bookings', undefined, signal),
    cancel: (id) => http.put(`/bookings/${id}/cancel`).then((r) => r.data),
  },
  reviews: {
    create: (guideId, body) => http.post(`/guides/${guideId}/reviews`, body).then((r) => r.data),
    update: (id, body) => http.put(`/reviews/${id}`, body).then((r) => r.data),
    remove: (id) => http.delete(`/reviews/${id}`).then((r) => r.data),
  },
  favorites: {
    list: (signal) => get('/favorites', undefined, signal),
    add: (destinationId) => http.put(`/favorites/${destinationId}`).then((r) => r.data),
    remove: (destinationId) => http.delete(`/favorites/${destinationId}`).then((r) => r.data),
  },
  reports: {
    create: (body) => http.post('/reports', body).then((r) => r.data),
  },
  // ---- guide features
  guideProfile: {
    update: (body) => http.put('/guides/profile', body).then((r) => r.data),
  },
  myItineraries: {
    list: (signal) => get('/itineraries/mine', undefined, signal),
    create: (body) => http.post('/itineraries', body).then((r) => r.data),
    update: (id, body) => http.put(`/itineraries/${id}`, body).then((r) => r.data),
    remove: (id) => http.delete(`/itineraries/${id}`).then((r) => r.data),
  },
  uploads: {
    sign: (resourceType) => http.post('/uploads/sign', { resourceType }).then((r) => r.data),
  },
  // ---- admin features
  admin: {
    stats: (signal) => get('/admin/stats', undefined, signal),
    users: {
      list: (params, signal) => list('/admin/users', params, signal),
      get: (id, signal) => get(`/admin/users/${id}`, undefined, signal),
      setStatus: (id, isActive) => http.patch(`/admin/users/${id}/status`, { isActive }).then((r) => r.data),
    },
    bookings: { list: (params, signal) => list('/admin/bookings', params, signal) },
    reviews: {
      list: (params, signal) => list('/admin/reviews', params, signal),
      remove: (id) => http.delete(`/reviews/${id}`).then((r) => r.data),
    },
    itineraries: {
      list: (params, signal) => list('/admin/itineraries', params, signal),
      moderate: (id, body) => http.patch(`/admin/itineraries/${id}/moderation`, body).then((r) => r.data),
      remove: (id) => http.delete(`/itineraries/${id}`).then((r) => r.data),
    },
    destinations: {
      list: (params, signal) => list('/destinations/admin/all', params, signal),
      get: (id, signal) => get(`/destinations/admin/${id}`, undefined, signal),
      create: (body) => http.post('/destinations', body).then((r) => r.data),
      update: (id, body) => http.put(`/destinations/${id}`, body).then((r) => r.data),
      remove: (id) => http.delete(`/destinations/${id}`).then((r) => r.data),
    },
    reports: {
      list: (params, signal) => list('/admin/reports', params, signal),
      resolve: (id, body) => http.patch(`/admin/reports/${id}`, body).then((r) => r.data),
    },
    ai: {
      status: (signal) => get('/admin/moderation/ai', undefined, signal),
      update: (body) => http.put('/admin/moderation/ai', body).then((r) => r.data),
      scan: (body) => http.post('/admin/moderation/ai/scan', body).then((r) => r.data),
    },
  },
}

export default http
