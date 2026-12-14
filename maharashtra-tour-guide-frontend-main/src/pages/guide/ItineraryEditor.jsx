import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, errorMessage, fieldErrors } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { SEASON_LABELS } from '../../lib/format'
import { LIMITS, emptyForm, fingerprint, formToPayload, itineraryToForm, move, newDay, removeAt, replaceAt, validateItinerary } from '../../lib/itineraryForm'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Alert, TextAreaField, TextField } from '../../components/ui/Field'
import { PageHeader, Container } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { ErrorState } from '../../components/ui/States'
import DayEditor from '../../components/guide/DayEditor'
import MediaUploader from '../../components/guide/MediaUploader'
import NotFound from '../NotFound'

function EditorForm({ initial, existing }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState(initial)
  const [status, setStatus] = useState(existing?.status ?? 'draft')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState(location.state?.flash ?? '') // e.g. "Draft saved" after creating a new itinerary
  const [saving, setSaving] = useState(null) // 'draft' | 'published' | null
  const [busyKeys, setBusyKeys] = useState(() => new Set()) // owners with uploads in progress
  const baseline = useRef(fingerprint(initial))
  const summaryRef = useRef(null)

  const uploading = busyKeys.size > 0
  const dirty = fingerprint(form) !== baseline.current
  const problems = Object.keys(errors).length
  const id = existing?._id

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty || saving) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, saving])

  const setBusy = (key, busy) =>
    setBusyKeys((prev) => {
      if (prev.has(key) === busy) return prev
      const next = new Set(prev)
      if (busy) next.add(key)
      else next.delete(key)
      return next
    })

  const edit = (changes) => { setSaved(''); setForm((f) => ({ ...f, ...changes })) }
  const updateDay = (i, fn) => { setSaved(''); setForm((f) => ({ ...f, days: replaceAt(f.days, i, fn(f.days[i])) })) }
  const toggleSeason = (season) => edit({ bestSeason: form.bestSeason.includes(season) ? form.bestSeason.filter((s) => s !== season) : [...form.bestSeason, season] })

  const showProblems = (found, message) => {
    setErrors(found)
    setFormError(message)
    setTimeout(() => { summaryRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); summaryRef.current?.focus?.() }, 0)
  }

  const save = async (target) => {
    setSaved('')
    setFormError('')
    const found = validateItinerary(form, { publishing: target === 'published' })
    if (Object.keys(found).length) return showProblems(found, '')
    setErrors({})
    const before = status // what the plan was BEFORE this save (the message depends on the change, not on how the page first loaded)
    setSaving(target)
    try {
      const payload = formToPayload(form, target)
      const result = id ? await api.myItineraries.update(id, payload) : await api.myItineraries.create(payload)
      baseline.current = fingerprint(form)
      if (!id && target === 'draft') return navigate(`/guide/itineraries/${result._id}/edit`, { replace: true, state: { flash: 'Draft saved. You can keep working on it.' } })
      if (!id) return navigate('/guide/itineraries', { replace: true, state: { flash: `"${result.title}" is published. Travellers can find it now.` } })
      setStatus(result.status)
      setSaved(target === 'published' && before !== 'published' ? 'Published. Travellers can find it now.' : target === 'draft' && before === 'published' ? 'Saved as a draft. Travellers can no longer see it.' : 'Your changes are saved.')
    } catch (err) {
      showProblems(fieldErrors(err), errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  const wait = uploading ? 'Please wait for the uploads to finish.' : null
  const publishedNow = status === 'published'

  return (
    <Container className="max-w-4xl">
      <h2 className="sr-only">Itinerary details</h2>
      {existing?.hiddenByAdmin && (
        <div className="mb-6"><Alert role="note">
          <p className="font-semibold">An admin has hidden this itinerary, so travellers can't see it or book it.</p>
          {existing.moderationReason && <p className="mt-1">Reason: {existing.moderationReason}</p>}
          <p className="mt-1">You can edit it to fix the problem. Only an admin can make it visible again.</p>
        </Alert></div>
      )}
      {saved && <div className="mb-6"><Alert tone="success">{saved} {id && <Link to={`/itineraries/${id}`} className="font-semibold underline">Preview it</Link>}</Alert></div>}
      {(problems > 0 || formError) && (
        <div ref={summaryRef} tabIndex={-1} className="mb-6 outline-none">
          <Alert>
            <p className="font-semibold">{formError || 'Please fix the highlighted fields.'}</p>
            {problems > 0 && <p className="mt-1">{problems} problem{problems === 1 ? '' : 's'} to fix before this can be saved.</p>}
          </Alert>
        </div>
      )}

      <form onSubmit={(e) => e.preventDefault()} noValidate className="space-y-10">
        <section aria-labelledby="basics" className="space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
          <h3 id="basics" className="text-2xl font-bold text-teal-900">The basics</h3>
          <TextField label="Title" value={form.title} onChange={(e) => edit({ title: e.target.value })} error={errors.title} maxLength={120} placeholder="e.g. Two days in the Sahyadris" />
          <TextField label="Short summary" value={form.summary} onChange={(e) => edit({ summary: e.target.value })} error={errors.summary} maxLength={300} hint={`${form.summary.length}/300. Shown on the itinerary cards.`} />
          <TextAreaField label="Overview" rows={5} value={form.description} onChange={(e) => edit({ description: e.target.value })} error={errors.description} maxLength={3000} hint={`${form.description.length}/3000`} />
          <TextField label="Price per person (₹)" type="number" min="0" value={form.pricePerPerson} onChange={(e) => edit({ pricePerPerson: e.target.value })} error={errors.pricePerPerson} hint="Leave blank to show “Ask the guide”" />
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-teal-900">Best seasons</legend>
            <div className="flex flex-wrap gap-3">
              {Object.entries(SEASON_LABELS).map(([value, label]) => (
                <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-sand-300 px-3 py-2 text-sm font-semibold text-teal-900 has-[:checked]:border-saffron-500 has-[:checked]:bg-saffron-50">
                  <input type="checkbox" checked={form.bestSeason.includes(value)} onChange={() => toggleSeason(value)} className="h-4 w-4 accent-saffron-500" /> {label}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section aria-labelledby="gallery" className="rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
          <h3 id="gallery" className="mb-4 text-2xl font-bold text-teal-900">Cover, photos and videos</h3>
          <MediaUploader label="Itinerary gallery" media={form.media} max={LIMITS.media} allowCover error={errors.media} onBusyChange={(b) => setBusy('gallery', b)}
            onChange={(fn) => { setSaved(''); setForm((f) => ({ ...f, media: fn(f.media) })) }} />
        </section>

        <section aria-labelledby="plan" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="plan" className="text-2xl font-bold text-teal-900">The plan</h3>
            <span className="text-sm text-teal-800/70">{form.days.length} day{form.days.length === 1 ? '' : 's'}, {form.days.reduce((n, d) => n + d.stops.length, 0)} stops</span>
          </div>
          {form.days.map((day, i) => (
            <DayEditor key={day.uid} day={day} index={i} total={form.days.length} errors={errors}
              onChange={(fn) => updateDay(i, fn)}
              onRemove={() => edit({ days: removeAt(form.days, i) })}
              onMove={(dir) => edit({ days: move(form.days, i, i + dir) })}
              setBusy={setBusy} />
          ))}
          {errors.days && <p role="alert" className="text-sm font-medium text-red-700">{errors.days}</p>}
          <Button variant="outline" disabled={form.days.length >= LIMITS.days} onClick={() => edit({ days: [...form.days, newDay()] })}>＋ Add day {form.days.length + 1}</Button>
        </section>

        <div className="sticky bottom-0 -mx-4 border-t border-sand-300 bg-sand-50/95 px-4 py-4 backdrop-blur">
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3">
            {publishedNow ? (
              <>
                <Button size="lg" loading={saving === 'published'} disabled={uploading || saving === 'draft'} onClick={() => save('published')}>Save changes</Button>
                <Button size="lg" variant="outline" loading={saving === 'draft'} disabled={uploading || saving === 'published'} onClick={() => save('draft')}>Unpublish (save as draft)</Button>
              </>
            ) : (
              <>
                <Button size="lg" variant="outline" loading={saving === 'draft'} disabled={uploading || saving === 'published'} onClick={() => save('draft')}>Save draft</Button>
                <Button size="lg" loading={saving === 'published'} disabled={uploading || saving === 'draft'} onClick={() => save('published')}>Publish</Button>
              </>
            )}
            <Link to="/guide/itineraries" className="font-semibold text-teal-700 underline hover:text-saffron-700">Back to my itineraries</Link>
            <span className="ml-auto flex items-center gap-2 text-sm" aria-live="polite">
              {wait && <span className="text-teal-800">{wait}</span>}
              {!wait && dirty && !saving && <Badge tone="saffron">Unsaved changes</Badge>}
              {!wait && !dirty && id && <Badge tone={publishedNow ? 'green' : 'neutral'}>{publishedNow ? 'Published' : 'Draft'}</Badge>}
            </span>
          </div>
        </div>
      </form>
    </Container>
  )
}

export default function ItineraryEditor() {
  const { id } = useParams()
  const { data, loading, error, status, reload } = useApi(id ? ['edit-itinerary', id] : null, (s) => api.itineraries.get(id, s))
  usePageTitle(id ? 'Edit itinerary' : 'New itinerary')

  let body
  if (id && loading) body = <Spinner label="Loading your itinerary" className="py-24" />
  else if (id && (status === 404 || status === 400 || status === 403)) body = <NotFound title="Itinerary not found" message="This itinerary doesn't exist, or it isn't yours to edit." back={{ label: 'Back to my itineraries', to: '/guide/itineraries' }} />
  else if (id && error) body = <ErrorState message={error} onRetry={reload} />
  else if (id && data) body = <EditorForm key={data._id} initial={itineraryToForm(data)} existing={data} />
  else if (!id) body = <EditorForm key="new" initial={emptyForm()} />

  return (
    <>
      <PageHeader title={id ? 'Edit itinerary' : 'New itinerary'} subtitle="Build a day-by-day plan. Save a draft any time, and publish when it's ready." />
      {body}
    </>
  )
}
