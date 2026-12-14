// Mirrors the server's rules so people get instant feedback. The server still checks everything.
export const passwordRules = (password = '') => [
  { id: 'length', label: 'At least 8 characters', ok: password.length >= 8 },
  { id: 'letter', label: 'Contains a letter', ok: /[A-Za-z]/.test(password) },
  { id: 'number', label: 'Contains a number', ok: /\d/.test(password) },
]

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateLogin({ email, password }) {
  const errors = {}
  if (!EMAIL.test(email.trim())) errors.email = 'Enter a valid email address'
  if (!password) errors.password = 'Enter your password'
  return errors
}

export function validateRegistration(form) {
  const errors = {}
  const name = form.name.trim()
  if (name.length < 2 || name.length > 60) errors.name = 'Name must be 2-60 characters'
  if (!EMAIL.test(form.email.trim())) errors.email = 'Enter a valid email address'
  if (!passwordRules(form.password).every((r) => r.ok) || form.password.length > 72) {
    errors.password = 'Password needs 8+ characters with a letter and a number'
  }
  if (form.role === 'guide') {
    if (!form.location.trim()) errors.location = 'Tell travellers where you guide'
    if (!form.speciality.trim()) errors.speciality = 'Add your speciality, e.g. "Forts & history"'
    if (form.experience !== '' && !(Number.isInteger(Number(form.experience)) && Number(form.experience) >= 0 && Number(form.experience) <= 60)) {
      errors.experience = 'Enter whole years, from 0 to 60'
    }
    if (form.pricePerDay !== '' && !(Number(form.pricePerDay) >= 0)) errors.pricePerDay = 'Enter a price of 0 or more'
    if (form.bio.length > 500) errors.bio = 'Keep your bio under 500 characters'
  }
  return errors
}

export function buildRegisterPayload(form) {
  const base = { name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role }
  if (form.role !== 'guide') return base
  const languages = [...new Set(form.languages.split(',').map((l) => l.trim()).filter(Boolean))].slice(0, 10)
  return {
    ...base,
    location: form.location.trim(),
    speciality: form.speciality.trim(),
    bio: form.bio.trim(),
    languages,
    ...(form.experience !== '' && { experience: Number(form.experience) }),
    ...(form.pricePerDay !== '' && { pricePerDay: Number(form.pricePerDay) }),
  }
}
