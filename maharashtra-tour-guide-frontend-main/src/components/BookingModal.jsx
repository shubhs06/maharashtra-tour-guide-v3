import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, fieldErrors } from '../lib/api'
import { todayInputValue } from '../lib/bookings'
import { Alert, SelectField, TextAreaField, TextField } from './ui/Field'
import { Button, ButtonLink } from './ui/Button'
import { Modal } from './ui/Modal'

// Asks a guide to take the traveller on a tour on a given day (optionally following one of their itineraries).
export default function BookingModal({ guide, itineraries = [], defaultItineraryId = '', onClose }) {
  const [form, setForm] = useState({ date: '', location: '', message: '', itineraryId: defaultItineraryId })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (!form.date) found.date = 'Choose the day you want the tour'
    else if (form.date < todayInputValue()) found.date = 'The tour date cannot be in the past'
    if (form.location.trim().length < 2) found.location = 'Tell the guide where to meet you (at least 2 characters)'
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return

    setBusy(true)
    try {
      await api.bookings.create({
        guideId: guide._id,
        date: form.date,
        location: form.location.trim(),
        ...(form.message.trim() && { message: form.message.trim() }),
        ...(form.itineraryId && { itineraryId: form.itineraryId }),
      })
      setSent(true)
    } catch (err) {
      const fromServer = fieldErrors(err)
      setErrors({ date: fromServer.date, location: fromServer.location, message: fromServer.message })
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <Modal title="Request sent" onClose={onClose}>
        <div className="text-center">
          <div className="text-5xl" aria-hidden="true">🎉</div>
          <p className="mt-3 text-lg font-semibold text-teal-900">{guide.name} has your request.</p>
          <p className="mt-1 text-teal-800/80">You'll see their answer in My bookings. You can cancel anytime before the tour.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="ghost" onClick={onClose}>Done</Button>
            <ButtonLink to="/my-bookings">View my bookings</ButtonLink>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={`Book ${guide.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        {itineraries.length > 0 && (
          <SelectField label="Itinerary (optional)" value={form.itineraryId} onChange={set('itineraryId')} placeholder="No set itinerary: plan it with the guide"
            options={itineraries.map((it) => ({ value: it._id, label: `${it.title} (${it.durationDays} day${it.durationDays === 1 ? '' : 's'})` }))} />
        )}
        <TextField label="Tour date" type="date" min={todayInputValue()} value={form.date} onChange={set('date')} error={errors.date} />
        <TextField label="Where should the guide meet you?" value={form.location} onChange={set('location')} error={errors.location} placeholder="e.g. Pune railway station" />
        <TextAreaField label="Message to the guide (optional)" rows={3} value={form.message} onChange={set('message')} error={errors.message} hint={`${form.message.length}/500`} maxLength={500} />
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Send request</Button>
        </div>
        <p className="text-xs text-teal-800/70">Sending a request is free. The guide will accept or decline it. See <Link to="/my-bookings" className="underline" onClick={onClose}>My bookings</Link> for the answer.</p>
      </form>
    </Modal>
  )
}
