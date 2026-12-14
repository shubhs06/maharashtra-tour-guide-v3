import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDateTime } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField, TextAreaField } from '../../components/ui/Field'
import { DataView, EmptyState } from '../../components/ui/States'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Pagination'
import ConfirmDialog from '../../components/ConfirmDialog'
import AdminTitle from '../../components/admin/AdminTitle'
import HideItineraryModal from '../../components/admin/HideItineraryModal'

const LIMIT = 20
const REASONS = { not_tourism: 'Not related to tourism', inappropriate: 'Offensive or inappropriate', spam: 'Spam or advertising', misleading: 'Misleading or a scam', other: 'Something else' }
const TARGETS = { itinerary: 'Itinerary', review: 'Review', guide: 'Guide' }
const STATUS_TONE = { open: 'saffron', resolved: 'green', dismissed: 'neutral' }

function ResolveModal({ report, mode, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [applyToAll, setApplyToAll] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const others = report.openReportsOnTarget - 1
  const dismiss = mode === 'dismissed'

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { affected } = await api.admin.reports.resolve(report._id, { status: mode, note: note.trim(), ...(others > 0 && { applyToAll }) })
      onDone(dismiss ? `Dismissed ${affected} report${affected === 1 ? '' : 's'}.` : `Marked ${affected} report${affected === 1 ? '' : 's'} as resolved.`)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }
  return (
    <Modal title={dismiss ? 'Dismiss this report' : 'Mark as resolved'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <p className="text-teal-900/90">{dismiss ? 'Nothing is wrong with this content.' : 'It was a real problem and you have dealt with it.'}</p>
        <TextAreaField label="Note (optional, kept for your records)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {others > 0 && (
          <label className="flex items-center gap-2 text-sm font-semibold text-teal-900">
            <input type="checkbox" className="h-4 w-4 accent-saffron-500" checked={applyToAll} onChange={(e) => setApplyToAll(e.target.checked)} />
            Apply to the {others} other open report{others === 1 ? '' : 's'} on this item too
          </label>
        )}
        <div className="flex justify-end gap-3"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy} variant={dismiss ? 'secondary' : 'primary'}>{dismiss ? 'Dismiss' : 'Mark resolved'}</Button></div>
      </form>
    </Modal>
  )
}

function ReportCard({ report: r, onAction }) {
  const open = r.status === 'open'
  const ai = r.source === 'ai'
  return (
    <li className="rounded-2xl border border-sand-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={ai ? 'teal' : 'neutral'}>{ai ? '🤖 AI flag' : '👤 User report'}</Badge>
        <Badge tone="neutral">{TARGETS[r.targetType]}</Badge>
        <Badge tone={STATUS_TONE[r.status]} className="capitalize">{r.status}</Badge>
        {open && r.openReportsOnTarget > 1 && <Badge tone="red">{r.openReportsOnTarget} open reports on this item</Badge>}
        <span className="ml-auto text-xs text-teal-800/70">{formatDateTime(r.createdAt)}</span>
      </div>
      <h3 className="mt-2 text-lg font-bold text-teal-900">{r.targetLabel || 'Content no longer available'}</h3>
      <p className="font-semibold text-red-800">{REASONS[r.reason] || r.reason}</p>
      {r.details && <p className="mt-1 text-teal-900/90">“{r.details}”</p>}
      {ai ? (
        <p className="mt-1 text-sm text-teal-900/80">The AI was {Math.round((r.aiConfidence ?? 0) * 100)}% confident. {r.aiExplanation}</p>
      ) : (
        <p className="mt-1 text-sm text-teal-800/80">Reported by {r.reporter?.name || 'a user'}{r.reporter?.email && <> (<span className="break-all">{r.reporter.email}</span>)</>}</p>
      )}
      {!open && (
        <p className="mt-2 text-sm text-teal-800/80">{r.status === 'resolved' ? 'Resolved' : 'Dismissed'}{r.resolvedAt && ` on ${formatDateTime(r.resolvedAt)}`}{r.adminNote && `. Note: ${r.adminNote}`}</p>
      )}
      {open && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-sand-200 pt-4">
          {r.targetType === 'itinerary' && (
            <>
              <Link to={`/itineraries/${r.targetId}`} className="inline-flex items-center rounded-lg border border-teal-800 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">Open itinerary</Link>
              <Button size="sm" variant="danger" onClick={() => onAction({ type: 'hide', report: r })}>Hide itinerary…</Button>
            </>
          )}
          {r.targetType === 'guide' && (
            <>
              <Link to={`/guides/${r.targetId}`} className="inline-flex items-center rounded-lg border border-teal-800 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">Open guide page</Link>
              <Button size="sm" variant="danger" onClick={() => onAction({ type: 'deactivate', report: r })}>Deactivate guide…</Button>
            </>
          )}
          {r.targetType === 'review' && <Button size="sm" variant="danger" onClick={() => onAction({ type: 'deleteReview', report: r })}>Delete review…</Button>}
          <Button size="sm" variant="secondary" onClick={() => onAction({ type: 'resolved', report: r })}>Mark resolved…</Button>
          <Button size="sm" variant="outline" onClick={() => onAction({ type: 'dismissed', report: r })}>Dismiss…</Button>
        </div>
      )}
    </li>
  )
}

export default function AdminReports() {
  usePageTitle('Reports')
  const { values, page, update, setPage, clear } = useFilters(['status', 'source', 'targetType', 'reason'])
  const status = values.status || 'open' // the queue opens on what still needs doing
  const params = { source: values.source, targetType: values.targetType, reason: values.reason, ...(status !== 'all' && { status }) }
  const { data, loading, error, reload } = useApi(['admin-reports', params, page], (s) => api.admin.reports.list({ ...params, page, limit: LIMIT }, s))
  const [action, setAction] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [notice, setNotice] = useState(null)

  const finish = (text) => { setAction(null); setNotice({ tone: 'success', text }); reload() }
  const run = async (fn, successText) => {
    setBusy(true)
    setDialogError('')
    try {
      await fn()
      finish(successText)
    } catch (err) {
      setDialogError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const r = action?.report

  return (
    <>
      <AdminTitle title="Reports" subtitle="Reports from travellers and guides, and flags from the AI helper, in one queue. Take action on the content, then close the report." />
      <h2 className="sr-only">Filters</h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <SelectField label="Show" value={status} onChange={(e) => update({ status: e.target.value === 'open' ? '' : e.target.value })} options={[{ value: 'open', label: 'Needs attention' }, { value: 'resolved', label: 'Resolved' }, { value: 'dismissed', label: 'Dismissed' }, { value: 'all', label: 'Everything' }]} />
        <SelectField label="From" value={values.source} onChange={(e) => update({ source: e.target.value })} placeholder="Users and AI" options={[{ value: 'user', label: 'Users' }, { value: 'ai', label: 'AI helper' }]} />
        <SelectField label="About" value={values.targetType} onChange={(e) => update({ targetType: e.target.value })} placeholder="Anything" options={Object.entries(TARGETS).map(([value, label]) => ({ value, label: `${label}s` }))} />
        <SelectField label="Reason" value={values.reason} onChange={(e) => update({ reason: e.target.value })} placeholder="Any reason" options={Object.entries(REASONS).map(([value, label]) => ({ value, label }))} />
      </div>
      {notice && <div className="mb-4"><Alert tone={notice.tone}>{notice.text}</Alert></div>}
      <h2 className="sr-only">Reports</h2>
      {data && !loading && <p className="mb-3 text-sm text-teal-800/80" aria-live="polite">{data.total} report{data.total === 1 ? '' : 's'}</p>}
      <DataView loading={loading && !data} error={error} onRetry={reload} isEmpty={!data?.items.length}
        empty={<EmptyState icon={status === 'open' ? '✅' : '🔎'} title={status === 'open' && !values.source && !values.targetType && !values.reason ? 'Nothing needs your attention' : 'No reports match'} message={status === 'open' ? 'New reports and AI flags appear here.' : 'Try a different filter.'}
          action={values.status || values.source || values.targetType || values.reason ? { label: 'Reset filters', onClick: clear } : undefined} />}>
        <ul className="space-y-4">{data?.items.map((rep) => <ReportCard key={rep._id} report={rep} onAction={(a) => { setDialogError(''); setAction(a) }} />)}</ul>
        <Pagination page={page} total={data?.total ?? 0} limit={LIMIT} onChange={setPage} />
      </DataView>

      {(action?.type === 'resolved' || action?.type === 'dismissed') && <ResolveModal report={r} mode={action.type} onClose={() => setAction(null)} onDone={finish} />}
      {action?.type === 'hide' && <HideItineraryModal itinerary={{ _id: r.targetId, title: r.targetLabel }} onClose={() => setAction(null)} onDone={finish} />}
      {action?.type === 'deactivate' && (
        <ConfirmDialog title={`Deactivate ${r.targetLabel}?`} confirmLabel="Deactivate guide" cancelLabel="Keep active" busy={busy} error={dialogError} onClose={() => setAction(null)}
          onConfirm={() => run(() => api.admin.users.setStatus(r.targetId, false), `${r.targetLabel} was deactivated.`)}
          message="They are locked out at once and disappear from the guide list. Their pending booking requests are declined. Reports about this guide are closed." />
      )}
      {action?.type === 'deleteReview' && (
        <ConfirmDialog title="Delete this review?" confirmLabel="Delete review" cancelLabel="Keep it" busy={busy} error={dialogError} onClose={() => setAction(null)}
          onConfirm={() => run(() => api.admin.reviews.remove(r.targetId), 'The review was deleted.')}
          message="The review is removed and the guide's rating is recalculated. Reports about it are closed." />
      )}
    </>
  )
}
