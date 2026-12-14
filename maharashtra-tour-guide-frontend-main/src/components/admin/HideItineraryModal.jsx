import { useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Alert, TextAreaField } from '../ui/Field'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

// Hiding removes a plan from every public page (and from booking) without deleting anything.
// The guide sees the reason and can fix the plan; only an admin can restore it.
export default function HideItineraryModal({ itinerary, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setFormError('')
    const text = reason.trim()
    if (text.length < 3) return setError('Give the guide a reason (at least 3 characters)')
    setError('')
    setBusy(true)
    try {
      await api.admin.itineraries.moderate(itinerary._id, { hidden: true, reason: text })
      onDone(`"${itinerary.title || itinerary.targetLabel}" is now hidden from travellers.`)
    } catch (err) {
      setFormError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal title="Hide this itinerary" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <p className="text-teal-900/90">Travellers will no longer see or be able to book <span className="font-semibold">{itinerary.title || itinerary.targetLabel}</span>. Nothing is deleted. The guide is shown your reason, can fix the plan, and you can restore it later.</p>
        <TextAreaField label="Reason shown to the guide" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={error} maxLength={500} hint={`${reason.length}/500, e.g. “Not related to tourism”`} />
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy}>Hide itinerary</Button>
        </div>
      </form>
    </Modal>
  )
}
