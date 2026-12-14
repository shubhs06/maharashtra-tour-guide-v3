import { useState } from 'react'
import { api, errorMessage, fieldErrors } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { usePageTitle } from '../../lib/usePageTitle'
import { profilePayload, toForm, validateProfile } from '../../lib/profileForm'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Alert, TextAreaField, TextField } from '../../components/ui/Field'
import { PageHeader, Container } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { ErrorState } from '../../components/ui/States'
import { Stars } from '../../components/ui/Stars'

function ProfileForm({ me }) {
  const [form, setForm] = useState(() => toForm(me))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => { setSaved(false); setForm((f) => ({ ...f, [k]: e.target.value })) }

  const submit = async (e) => {
    e.preventDefault()
    const found = validateProfile(form)
    setErrors(found)
    setFormError('')
    setSaved(false)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const updated = await api.guideProfile.update(profilePayload(form))
      setForm(toForm(updated))
      setSaved(true)
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
      {formError && <Alert>{formError}</Alert>}
      {saved && <Alert tone="success">Your profile has been saved.</Alert>}
      <div className="rounded-lg bg-sand-100 px-4 py-3 text-sm text-teal-900">
        <p><span className="font-semibold">{me.name}</span> · {me.email}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-teal-800/80">Your name and email can't be changed here. <Stars rating={me.ratingAverage} count={me.ratingCount} /></p>
      </div>
      <TextField label="City or area you guide in" value={form.location} onChange={set('location')} error={errors.location} />
      <TextField label="Speciality" value={form.speciality} onChange={set('speciality')} error={errors.speciality} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Years of experience" type="number" min="0" max="60" value={form.experience} onChange={set('experience')} error={errors.experience} />
        <TextField label="Price per day (₹)" type="number" min="0" value={form.pricePerDay} onChange={set('pricePerDay')} error={errors.pricePerDay} hint="0 shows as “Ask the guide”" />
      </div>
      <TextField label="Languages you speak" hint="Separate with commas, e.g. Marathi, Hindi, English" value={form.languages} onChange={set('languages')} error={errors.languages} />
      <TextAreaField label="About you" rows={5} hint={`${form.bio.length}/500`} value={form.bio} onChange={set('bio')} error={errors.bio} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy}>Save profile</Button>
        <ButtonLink to={`/guides/${me._id}`} variant="ghost" size="lg">View my public page</ButtonLink>
      </div>
    </form>
  )
}

export default function GuideProfile() {
  usePageTitle('My profile')
  const { data: me, loading, error, reload } = useApi(['guide-me'], (s) => api.auth.me(s))
  return (
    <>
      <PageHeader title="My profile" subtitle="This is what travellers see on your public page." />
      <Container className="max-w-3xl">
        <h2 className="sr-only">Edit your profile</h2>
        {loading && <Spinner label="Loading your profile" className="py-16" />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {me && <ProfileForm me={me} />}
      </Container>
    </>
  )
}
