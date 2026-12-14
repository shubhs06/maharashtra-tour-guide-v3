import { useState } from 'react'
import { api, errorMessage, fieldErrors } from '../lib/api'
import { Alert, TextAreaField } from './ui/Field'
import { RatingInput } from './ui/RatingInput'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

// Write a review (after a completed tour), or edit your own (pass `review`).
export default function ReviewModal({ guide, review, onClose, onSaved }) {
  const editing = Boolean(review)
  const [rating, setRating] = useState(review?.rating ?? 0)
  const [comment, setComment] = useState(review?.comment ?? '')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!rating) return setErrors({ rating: 'Choose a rating from 1 to 5 stars' })
    setErrors({})
    setBusy(true)
    try {
      const body = { rating, comment: comment.trim() }
      if (editing) await api.reviews.update(review._id, body)
      else await api.reviews.create(guide._id, body)
      onSaved()
    } catch (err) {
      const fromServer = fieldErrors(err)
      setErrors({ rating: fromServer.rating, comment: fromServer.comment })
      setFormError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Edit your review' : `Review ${guide.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}
        <RatingInput value={rating} onChange={setRating} error={errors.rating} />
        <TextAreaField label="Your experience (optional)" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} error={errors.comment}
          hint={`${comment.length}/1000. Help other travellers: what was great, and what could be better?`} maxLength={1000} />
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save changes' : 'Post review'}</Button>
        </div>
      </form>
    </Modal>
  )
}
