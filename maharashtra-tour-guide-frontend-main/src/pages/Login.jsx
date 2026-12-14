import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { errorMessage, fieldErrors } from '../lib/api'
import { validateLogin } from '../lib/validation'
import { homeFor } from '../lib/roleHome'
import { usePageTitle } from '../lib/usePageTitle'
import { Button } from '../components/ui/Button'
import { Alert, TextField } from '../components/ui/Field'

export default function Login() {
  usePageTitle('Log in')
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={from || homeFor(user)} replace />

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const found = validateLogin(form)
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const signedIn = await login(form.email.trim(), form.password)
      navigate(from || homeFor(signedIn), { replace: true })
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-3xl font-bold text-teal-900">Welcome back</h1>
      <p className="mt-1 text-teal-800/80">Log in to your Maharashtra Tour Guide account.</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5 rounded-2xl border border-sand-200 bg-white p-6 shadow-sm">
        {formError && <Alert>{formError}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} />
        <Button type="submit" loading={busy} className="w-full" size="lg">Log in</Button>
      </form>
      <p className="mt-6 text-center text-teal-800">
        New here? <Link to="/register" state={location.state} className="font-semibold text-teal-700 underline hover:text-saffron-700">Create an account</Link>
      </p>
    </div>
  )
}
