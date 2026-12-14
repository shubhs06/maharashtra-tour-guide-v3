import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { errorMessage, fieldErrors } from '../lib/api'
import { buildRegisterPayload, passwordRules, validateRegistration } from '../lib/validation'
import { usePageTitle } from '../lib/usePageTitle'
import { homeFor } from '../lib/roleHome'
import { Button } from '../components/ui/Button'
import { Alert, TextAreaField, TextField } from '../components/ui/Field'

const EMPTY = { role: 'tourist', name: '', email: '', password: '', location: '', speciality: '', experience: '', languages: '', pricePerDay: '', bio: '' }

const ROLES = [
  { value: 'tourist', icon: '🧳', title: "I'm a traveller", text: 'Explore destinations and plan trips' },
  { value: 'guide', icon: '🧭', title: "I'm a local guide", text: 'Share itineraries and meet travellers' },
]

export default function Register() {
  usePageTitle('Sign up')
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={from || homeFor(user)} replace />

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const isGuide = form.role === 'guide'

  const submit = async (e) => {
    e.preventDefault()
    const found = validateRegistration(form)
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const created = await register(buildRegisterPayload(form))
      navigate(from || homeFor(created), { replace: true })
    } catch (err) {
      const fromServer = fieldErrors(err)
      setErrors(fromServer)
      setFormError(Object.keys(fromServer).length ? 'Please fix the highlighted fields.' : errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-14">
      <h1 className="text-3xl font-bold text-teal-900">Create your account</h1>
      <p className="mt-1 text-teal-800/80">It only takes a minute.</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
        {formError && <Alert>{formError}</Alert>}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-teal-900">I want to join as</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label key={r.value} className={`cursor-pointer rounded-xl border-2 p-4 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-saffron-500 ${form.role === r.value ? 'border-saffron-500 bg-saffron-50' : 'border-sand-200 hover:border-saffron-300'}`}>
                <input type="radio" name="role" value={r.value} checked={form.role === r.value} onChange={set('role')} className="sr-only" />
                <span className="text-2xl" aria-hidden="true">{r.icon}</span>
                <span className="mt-1 block font-bold text-teal-900">{r.title}</span>
                <span className="block text-sm text-teal-800/80">{r.text}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextField label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
        <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <div>
          <TextField label="Password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          <ul className="mt-2 space-y-0.5 text-sm" aria-label="Password requirements">
            {passwordRules(form.password).map((r) => (
              <li key={r.id} className={r.ok ? 'text-green-800' : 'text-teal-800/70'}>
                <span aria-hidden="true">{r.ok ? '✓' : '○'}</span> {r.label}{r.ok && <>{' '}<span className="sr-only">(done)</span></>}
              </li>
            ))}
          </ul>
        </div>

        {isGuide && (
          <div className="space-y-5 rounded-xl bg-sand-100 p-4">
            <h2 className="font-display text-lg font-bold text-teal-900">Your guide profile</h2>
            <TextField label="City or area you guide in" value={form.location} onChange={set('location')} error={errors.location} placeholder="e.g. Pune" />
            <TextField label="Speciality" value={form.speciality} onChange={set('speciality')} error={errors.speciality} placeholder="e.g. Forts & Maratha history" />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Years of experience" type="number" min="0" max="60" value={form.experience} onChange={set('experience')} error={errors.experience} />
              <TextField label="Price per day (₹)" type="number" min="0" value={form.pricePerDay} onChange={set('pricePerDay')} error={errors.pricePerDay} />
            </div>
            <TextField label="Languages you speak" hint="Separate with commas, e.g. Marathi, Hindi, English" value={form.languages} onChange={set('languages')} error={errors.languages} />
            <TextAreaField label="About you" hint={`${form.bio.length}/500`} value={form.bio} onChange={set('bio')} error={errors.bio} />
          </div>
        )}

        <Button type="submit" loading={busy} className="w-full" size="lg">Create account</Button>
      </form>

      <p className="mt-6 text-center text-teal-800">
        Already have an account? <Link to="/login" state={location.state} className="font-semibold text-teal-700 underline hover:text-saffron-700">Log in</Link>
      </p>
    </div>
  )
}
