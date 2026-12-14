// Same "today" as the server (UTC)
const startOfTodayUTC = () => {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  return d
}

// Which tab of the guide's requests page: needs an answer / confirmed upcoming tours / everything else
export function requestBucket(b, now = startOfTodayUTC()) {
  const past = new Date(b.date) < now
  if (b.status === 'pending' && !past) return 'pending'
  if (b.status === 'accepted' && !past) return 'upcoming'
  return 'history'
}

export function requestStatus(b, now = startOfTodayUTC()) {
  const past = new Date(b.date) < now
  switch (b.status) {
    case 'pending': return past ? { label: 'Expired (no answer)', tone: 'neutral' } : { label: 'Needs your answer', tone: 'saffron' }
    case 'accepted': return past ? { label: 'Completed', tone: 'green' } : { label: 'Confirmed', tone: 'green' }
    case 'rejected': return { label: 'You declined', tone: 'red' }
    case 'cancelled': return { label: 'Cancelled by the traveller', tone: 'neutral' }
    default: return { label: b.status, tone: 'neutral' }
  }
}
