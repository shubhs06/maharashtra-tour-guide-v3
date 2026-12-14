import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

export default function ConfirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Keep it', danger = true, busy = false, error = '', onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-teal-900/90">{message}</p>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={busy}>{cancelLabel}</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
      </div>
    </Modal>
  )
}
