// Same definition of "today" as the backend (UTC), so "past" and "can review" agree with the server.
const startOfTodayUTC = () => {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

// Which tab of "My bookings" does this booking belong to?
export function bucketOf(booking, now = startOfTodayUTC()) {
  if (booking.status === 'cancelled' || booking.status === 'rejected') return 'closed'
  return new Date(booking.date) < now ? 'past' : 'upcoming'
}

// What to show the traveller for each status
export function statusInfo(booking, now = startOfTodayUTC()) {
  const past = new Date(booking.date) < now
  switch (booking.status) {
    case 'accepted':
      return past ? { label: 'Completed', tone: 'green' } : { label: 'Confirmed', tone: 'green' }
    case 'pending':
      return past ? { label: 'Expired', tone: 'neutral' } : { label: 'Waiting for the guide', tone: 'saffron' }
    case 'rejected':
      return { label: 'Declined by the guide', tone: 'red' }
    case 'cancelled':
      return { label: 'Cancelled', tone: 'neutral' }
    default:
      return { label: booking.status, tone: 'neutral' }
  }
}

// A booking can be cancelled while it is pending/accepted and not yet in the past (same rule as the server)
export const canCancel = (booking, now = startOfTodayUTC()) =>
  (booking.status === 'pending' || booking.status === 'accepted') && new Date(booking.date) >= now

// Today as YYYY-MM-DD in the visitor's own calendar (for <input type="date" min=...>)
export function todayInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
