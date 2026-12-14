import { useState } from 'react'
import { useAuth } from '../context/useAuth'
import { api, errorMessage } from '../lib/api'
import { Alert, SelectField, TextAreaField } from './ui/Field'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

const REASONS = [
  { value: 'not_tourism', label: 'Not related to tourism' },
  { value: 'inappropriate', label: 'Offensive or inappropriate' },
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'misleading', label: 'Misleading or a scam' },
  { value: 'other', label: 'Something else' },
]
const NOUN = { itinerary: 'itinerary', review: 'review', guide: 'guide' }

function ReportModal({ targetType, targetId, onClose }) {
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    if (!reason) found.reason = 'Please choose what is wrong'
    if (reason === 'other' && details.trim().length < 3) found.details = 'Please describe the problem'
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await api.reports.create({ targetType, targetId, reason, ...(details.trim() && { details: details.trim() }) })
      setDone(true)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <Modal title="Report sent" onClose={onClose}>
        <p className="text-teal-900">Thank you. An admin will review this {NOUN[targetType]}. We never tell the owner who reported it.</p>
        <div className="mt-6 flex justify-end"><Button onClick={onClose}>Done</Button></div>
      </Modal>
    )
  }
  return (
    <Modal title={`Report this ${NOUN[targetType]}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <SelectField label="What is wrong?" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Choose a reason" options={REASONS} error={errors.reason} />
        <TextAreaField label={reason === 'other' ? 'Tell us more' : 'More details (optional)'} rows={3} value={details} onChange={(e) => setDetails(e.target.value)} error={errors.details} maxLength={500} hint={`${details.length}/500`} />
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy}>Send report</Button>
        </div>
      </form>
    </Modal>
  )
}

// Small "Report" link. Only travellers and guides can report, never their own content.
export default function ReportButton({ targetType, targetId, ownerId, label = 'Report', className = '' }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  if (!user || user.role === 'admin' || user.id === ownerId) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`text-sm font-semibold text-teal-800/70 underline hover:text-red-700 ${className}`}>
        <span aria-hidden="true">🚩 </span>{label}
      </button>
      {open && <ReportModal targetType={targetType} targetId={targetId} onClose={() => setOpen(false)} />}
    </>
  )
}
