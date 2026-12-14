import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { Button, ButtonLink } from './ui/Button'
import BookingModal from './BookingModal'

// Shown to travellers (opens the booking form) and to visitors (asks them to log in). Hidden for guides/admins.
export default function BookButton({ guide, itineraries, itineraryId, label = 'Book this guide', className = '', size = 'lg' }) {
  const { user } = useAuth()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  if (user && user.role !== 'tourist') return null
  if (!user) {
    return <ButtonLink to="/login" state={{ from: location.pathname }} size={size} className={className}>Log in to book</ButtonLink>
  }
  return (
    <>
      <Button size={size} className={className} onClick={() => setOpen(true)}>{label}</Button>
      {open && <BookingModal guide={guide} itineraries={itineraries} defaultItineraryId={itineraryId} onClose={() => setOpen(false)} />}
    </>
  )
}
