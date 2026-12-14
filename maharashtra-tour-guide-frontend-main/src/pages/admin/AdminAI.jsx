import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, fieldErrors } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { formatDateTime } from '../../lib/format'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField, TextField } from '../../components/ui/Field'
import { Spinner } from '../../components/ui/Spinner'
import { ErrorState } from '../../components/ui/States'
import AdminTitle from '../../components/admin/AdminTitle'

const CATEGORY = { not_tourism: 'Not related to tourism', inappropriate: 'Offensive or inappropriate', spam: 'Spam or advertising', misleading: 'Misleading or a scam' }
const SKIPPED = { disabled: 'Automatic checking is off.', no_text: 'There is no text to check.', unchanged: 'This text was already checked.', daily_limit: 'The daily limit has been reached.' }

function Card({ title, children }) {
  return (
    <section className="rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-bold text-teal-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Settings({ status, onSaved }) {
  const [threshold, setThreshold] = useState(String(status.threshold))
  const [dailyLimit, setDailyLimit] = useState(String(status.dailyLimit))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const found = {}
    const t = Number(threshold)
    const d = Number(dailyLimit)
    if (!(t >= 0.5 && t <= 0.95)) found.threshold = 'Choose a value between 0.5 and 0.95'
    if (!(Number.isInteger(d) && d >= 1 && d <= 10000)) found.dailyLimit = 'Enter a whole number from 1 to 10000'
    setErrors(found); setFormError(''); setSaved(false)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await api.admin.ai.update({ threshold: t, dailyLimit: d })
      setSaved(true)
      onSaved()
    } catch (err) {
      setErrors(fieldErrors(err)); setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      {saved && <Alert tone="success">Settings saved.</Alert>}
      <TextField label="Sensitivity threshold" type="number" step="0.05" min="0.5" max="0.95" value={threshold} onChange={(e) => { setSaved(false); setThreshold(e.target.value) }} error={errors.threshold}
        hint="How sure the AI must be before it flags something. Higher means fewer, more certain flags. Start at 0.7." />
      <TextField label="Daily limit (checks per 24 hours)" type="number" min="1" max="10000" value={dailyLimit} onChange={(e) => { setSaved(false); setDailyLimit(e.target.value) }} error={errors.dailyLimit}
        hint="A safety cap on cost: once reached, new content is simply not checked until the count drops." />
      <Button type="submit" loading={busy}>Save settings</Button>
    </form>
  )
}

function TestPanel() {
  const [targetType, setTargetType] = useState('itinerary')
  const [targetId, setTargetId] = useState('')
  const [idError, setIdError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // { tone, text, flagged? }

  const run = async (e) => {
    e.preventDefault()
    setResult(null)
    if (!/^[0-9a-f]{24}$/i.test(targetId.trim())) return setIdError('Paste the id from the address of the page (24 letters and numbers)')
    setIdError('')
    setBusy(true)
    try {
      const r = await api.admin.ai.scan({ targetType, targetId: targetId.trim() })
      if (r.result === 'skipped') setResult({ tone: 'info', text: SKIPPED[r.reason] || `Skipped: ${r.reason}` })
      else if (r.result === 'flagged') setResult({ tone: 'error', text: `Flagged: ${CATEGORY[r.category] || r.category} (${Math.round(r.confidence * 100)}% sure). ${r.reason}`, queue: true })
      else setResult({ tone: 'success', text: `Looks fine (${Math.round(r.confidence * 100)}% sure). ${r.reason}` })
    } catch (err) {
      setResult({ tone: 'error', text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={run} noValidate className="space-y-4">
      <p className="text-sm text-teal-900/80">Try the AI on one item right now, before (or without) turning on automatic checking. This is also the quickest way to confirm your API key works.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="What to check" value={targetType} onChange={(e) => setTargetType(e.target.value)} options={[{ value: 'itinerary', label: 'An itinerary' }, { value: 'review', label: 'A review' }]} />
        <div className="sm:col-span-2"><TextField label="Item id" value={targetId} onChange={(e) => setTargetId(e.target.value)} error={idError} placeholder="e.g. 665f1c2ab3d4e5f6a7b8c9d0" hint="For an itinerary: the long code at the end of its page address." /></div>
      </div>
      <Button type="submit" variant="secondary" loading={busy}>Check now</Button>
      {result && (
        <div>
          <Alert tone={result.tone}>{result.text}</Alert>
          {result.queue && <p className="mt-2 text-sm">It was added to the <Link to="/admin/reports?source=ai" className="font-semibold underline">report queue</Link>. Nothing was hidden or deleted.</p>}
        </div>
      )}
    </form>
  )
}

export default function AdminAI() {
  usePageTitle('AI flagging')
  const { data: s, loading, error, reload } = useApi(['admin-ai'], (signal) => api.admin.ai.status(signal))
  const [switching, setSwitching] = useState(false)
  const [switchError, setSwitchError] = useState('')

  const toggle = async () => {
    setSwitching(true)
    setSwitchError('')
    try {
      await api.admin.ai.update({ enabled: !s.enabled })
      reload()
    } catch (err) {
      setSwitchError(errorMessage(err))
    } finally {
      setSwitching(false)
    }
  }

  if (loading && !s) return <Spinner label="Loading AI settings" className="py-20" />
  if (error && !s) return <ErrorState message={error} onRetry={reload} />

  const canTurnOn = s.configured || s.enabled
  return (
    <>
      <AdminTitle title="AI flagging" subtitle="An optional helper that reads new itineraries and review comments and adds suspicious ones to the report queue. It only suggests: it never hides or deletes anything." />
      <div className="space-y-6">
        <Card title="Automatic flagging">
          {!s.configured && (
            <div className="mb-4"><Alert tone="info">
              <p className="font-semibold">Not set up yet.</p>
              <p className="mt-1">There is no API key on the server, so the AI cannot run. When you are ready, add <code className="rounded bg-white px-1">ANTHROPIC_API_KEY</code> to the backend settings (on Render) and restart it. Then come back and turn this on.</p>
            </Alert></div>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" role="switch" aria-checked={s.enabled} aria-label="Automatic flagging" disabled={!canTurnOn || switching} onClick={toggle}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${s.enabled ? 'bg-saffron-500' : 'bg-sand-300'}`}>
              <span aria-hidden="true" className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${s.enabled ? 'translate-x-7' : 'translate-x-1'}`} />
            </button>
            <p className="font-semibold text-teal-900">{s.active ? 'On: new content is checked automatically' : s.enabled ? 'On, but the server has no API key, so nothing is checked' : 'Off'}</p>
          </div>
          {switchError && <div className="mt-3"><Alert>{switchError}</Alert></div>}
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="font-semibold text-teal-800/70">Checks in the last 24 hours</dt><dd className="text-teal-900">{s.scansLast24h} of {s.dailyLimit}</dd></div>
            <div><dt className="font-semibold text-teal-800/70">Open AI flags</dt><dd className="text-teal-900"><Link to="/admin/reports?source=ai" className="font-semibold underline">{s.openAiFlags}</Link> ({s.totalAiFlags} in total)</dd></div>
            <div><dt className="font-semibold text-teal-800/70">Last successful check</dt><dd className="text-teal-900">{s.lastRunAt ? formatDateTime(s.lastRunAt) : 'Never'}</dd></div>
            <div><dt className="font-semibold text-teal-800/70">Model</dt><dd className="break-all text-teal-900">{s.model}</dd></div>
          </dl>
          {s.lastError && (
            <div className="mt-4"><Alert><p className="font-semibold">The last check failed: {s.lastError}</p><p className="mt-1">{s.lastErrorAt && formatDateTime(s.lastErrorAt)}. Users are not affected; this only means that content was not checked.</p></Alert></div>
          )}
          <div className="mt-4 flex flex-wrap gap-2"><Badge tone={s.configured ? 'green' : 'neutral'}>{s.configured ? 'API key found' : 'No API key'}</Badge></div>
        </Card>

        <Card title="Settings"><Settings key={`${s.threshold}-${s.dailyLimit}`} status={s} onSaved={reload} /></Card>
        <Card title="Try it on one item"><TestPanel /></Card>

        <Card title="Good to know">
          <ul className="list-disc space-y-2 pl-5 text-sm text-teal-900/90">
            <li>It reads <span className="font-semibold">text only</span> (itinerary text and review comments). Photos and videos are not checked, so reports from users matter.</li>
            <li>The AI can be wrong. Treat every flag as a suggestion, and look at the content before acting.</li>
            <li>When it is on, the text of itineraries and review comments is sent to the AI provider. Mention this in your privacy policy.</li>
          </ul>
        </Card>
      </div>
    </>
  )
}
