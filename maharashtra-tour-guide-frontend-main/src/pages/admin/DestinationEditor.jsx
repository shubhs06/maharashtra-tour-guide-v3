import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errorMessage, fieldErrors } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { CATEGORY_LABELS, REGIONS, SEASON_LABELS } from '../../lib/format'
import { MAX, destinationToForm, emptyDestination, formToPayload, validateDestination } from '../../lib/destinationForm'
import { Button } from '../../components/ui/Button'
import { Alert, SelectField, TextAreaField, TextField } from '../../components/ui/Field'
import { Spinner } from '../../components/ui/Spinner'
import { ErrorState } from '../../components/ui/States'
import AdminTitle from '../../components/admin/AdminTitle'
import NotFound from '../NotFound'

// A list of text inputs with add/remove (used for tips and image addresses)
function ListEditor({ legend, items, max, addLabel, itemLabel, placeholder, onChange, errors, errorKey, hint, preview = false }) {
  const setItem = (i, value) => onChange(items.map((x, idx) => (idx === i ? value : x)))
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-teal-900">{legend} <span className="font-normal text-teal-800/70">({items.length}/{max})</span></legend>
      {hint && <p className="mb-2 text-xs text-teal-800/70">{hint}</p>}
      <ul className="space-y-2">
        {items.map((value, i) => (
          <li key={i} className="flex items-start gap-2">
            <div className="flex-1"><TextField label={`${itemLabel} ${i + 1}`} value={value} onChange={(e) => setItem(i, e.target.value)} error={errors[`${errorKey}[${i}]`]} placeholder={placeholder} /></div>
            {preview && value.trim() && !errors[`${errorKey}[${i}]`] && <img src={value.trim()} alt="" className="mt-7 h-10 w-14 rounded object-cover" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
            <Button variant="ghost" size="sm" className="mt-7" onClick={() => onChange(items.filter((_, idx) => idx !== i))}>Remove{' '}<span className="sr-only">{itemLabel.toLowerCase()} {i + 1}</span></Button>
          </li>
        ))}
      </ul>
      {errors[errorKey] && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{errors[errorKey]}</p>}
      <Button variant="outline" size="sm" className="mt-3" disabled={items.length >= max} onClick={() => onChange([...items, ''])}>＋ {addLabel}</Button>
    </fieldset>
  )
}

function EditorForm({ initial, existing }) {
  const navigate = useNavigate()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const summary = useRef(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const problems = Object.keys(errors).length

  const showProblems = (found, message) => {
    setErrors(found)
    setFormError(message)
    setTimeout(() => { summary.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); summary.current?.focus?.() }, 0)
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = validateDestination(form)
    if (Object.keys(found).length) return showProblems(found, '')
    setErrors({}); setFormError(''); setBusy(true)
    try {
      const payload = formToPayload(form)
      const saved = existing ? await api.admin.destinations.update(existing._id, payload) : await api.admin.destinations.create(payload)
      navigate('/admin/destinations', { state: { flash: existing ? `${saved.name} was updated.` : `${saved.name} was added.` } })
    } catch (err) {
      showProblems(fieldErrors(err), errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-8">
      {(problems > 0 || formError) && (
        <div ref={summary} tabIndex={-1} className="outline-none">
          <Alert><p className="font-semibold">{formError || 'Please fix the highlighted fields.'}</p>{problems > 0 && <p className="mt-1">{problems} problem{problems === 1 ? '' : 's'} to fix before this can be saved.</p>}</Alert>
        </div>
      )}
      <section className="space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-teal-900">Basics</h2>
        <TextField label="Name" value={form.name} onChange={set('name')} error={errors.name} maxLength={100} />
        <TextField label="Short description" value={form.shortDescription} onChange={set('shortDescription')} error={errors.shortDescription} maxLength={200} hint={`${form.shortDescription.length}/200. Shown on the cards.`} />
        <TextAreaField label="Description" rows={6} value={form.description} onChange={set('description')} error={errors.description} maxLength={5000} hint={`${form.description.length}/5000`} />
        <div className="grid gap-5 sm:grid-cols-3">
          <SelectField label="Category" value={form.category} onChange={set('category')} error={errors.category} placeholder="Choose…" options={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))} />
          <SelectField label="Region" value={form.region} onChange={set('region')} error={errors.region} placeholder="Choose…" options={REGIONS.map((r) => ({ value: r, label: r }))} />
          <TextField label="District" value={form.district} onChange={set('district')} error={errors.district} maxLength={60} />
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-teal-900">Visiting</h2>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-teal-900">Best seasons</legend>
          <div className="flex flex-wrap gap-3">
            {Object.entries(SEASON_LABELS).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-sand-300 px-3 py-2 text-sm font-semibold text-teal-900 has-[:checked]:border-saffron-500 has-[:checked]:bg-saffron-50">
                <input type="checkbox" checked={form.bestSeason.includes(value)} onChange={() => setForm((f) => ({ ...f, bestSeason: f.bestSeason.includes(value) ? f.bestSeason.filter((s) => s !== value) : [...f.bestSeason, value] }))} className="h-4 w-4 accent-saffron-500" /> {label}
              </label>
            ))}
          </div>
          {errors.bestSeason && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{errors.bestSeason}</p>}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Entry fee (₹)" type="number" min="0" value={form.entryFee} onChange={set('entryFee')} error={errors.entryFee} hint="Blank = unknown. 0 = free. Please check official sources." />
          <TextField label="Timings" value={form.timings} onChange={set('timings')} error={errors.timings} maxLength={100} placeholder="e.g. 9am-5pm, closed Mondays" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Latitude" type="number" step="any" value={form.lat} onChange={set('lat')} error={errors.lat} hint="Used for the “Open in Google Maps” link" />
          <TextField label="Longitude" type="number" step="any" value={form.lng} onChange={set('lng')} error={errors.lng} />
        </div>
        <ListEditor legend="Travel tips" items={form.tips} max={MAX.tips} addLabel="Add a tip" itemLabel="Tip" placeholder="e.g. Carry water" errors={errors} errorKey="tips" onChange={(tips) => setForm((f) => ({ ...f, tips }))} />
      </section>

      <section className="space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-teal-900">Photos and visibility</h2>
        <ListEditor legend="Image addresses" items={form.images} max={MAX.images} addLabel="Add an image" itemLabel="Image address" placeholder="https://…" errors={errors} errorKey="images" preview
          hint="Paste the web address of each photo (https://…). Only use photos you have the right to use. The first one is the cover." onChange={(images) => setForm((f) => ({ ...f, images }))} />
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 font-semibold text-teal-900"><input type="checkbox" className="h-4 w-4 accent-saffron-500" checked={form.isFeatured} onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))} /> Featured on the home page</label>
          <label className="flex items-center gap-2 font-semibold text-teal-900"><input type="checkbox" className="h-4 w-4 accent-saffron-500" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} /> Visible to the public</label>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy}>{existing ? 'Save changes' : 'Add destination'}</Button>
        <Link to="/admin/destinations" className="font-semibold text-teal-700 underline hover:text-saffron-700">Cancel</Link>
      </div>
    </form>
  )
}

export default function DestinationEditor() {
  const { id } = useParams()
  const { data, loading, error, status, reload } = useApi(id ? ['admin-destination', id] : null, (s) => api.admin.destinations.get(id, s))
  usePageTitle(id ? 'Edit destination' : 'New destination')

  let body
  if (id && loading) body = <Spinner label="Loading destination" className="py-20" />
  else if (id && (status === 404 || status === 400)) body = <NotFound title="Destination not found" message="It may have been deleted." back={{ label: 'Back to destinations', to: '/admin/destinations' }} />
  else if (id && error) body = <ErrorState message={error} onRetry={reload} />
  else if (id && data) body = <EditorForm key={data._id} initial={destinationToForm(data)} existing={data} />
  else if (!id) body = <EditorForm key="new" initial={emptyDestination()} />

  return (
    <>
      <AdminTitle title={id ? 'Edit destination' : 'New destination'} subtitle="What travellers see on the destination pages." />
      {body}
    </>
  )
}
