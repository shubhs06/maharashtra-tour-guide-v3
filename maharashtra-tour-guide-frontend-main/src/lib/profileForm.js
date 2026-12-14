// The guide profile form: initial values, validation and the data we send.
export const toForm = (me) => ({
  location: me.location || '', speciality: me.speciality || '', experience: String(me.experience ?? 0), pricePerDay: String(me.pricePerDay ?? 0),
  languages: (me.languages || []).join(', '), bio: me.bio || '',
})

export function validateProfile(f) {
  const e = {}
  if (!f.location.trim()) e.location = 'Tell travellers where you guide'
  if (!f.speciality.trim()) e.speciality = 'Add your speciality, e.g. "Forts & history"'
  if (f.experience.trim() !== '' && !(Number.isInteger(Number(f.experience)) && Number(f.experience) >= 0 && Number(f.experience) <= 60)) e.experience = 'Enter whole years, from 0 to 60'
  if (f.pricePerDay.trim() !== '' && !(Number(f.pricePerDay) >= 0)) e.pricePerDay = 'Enter a price of 0 or more'
  if (f.bio.length > 500) e.bio = 'Keep your bio under 500 characters'
  return e
}

export function profilePayload(f) {
  return {
    location: f.location.trim(),
    speciality: f.speciality.trim(),
    experience: f.experience.trim() === '' ? 0 : Number(f.experience),   // always a number: a blank means 0
    pricePerDay: f.pricePerDay.trim() === '' ? 0 : Number(f.pricePerDay),
    languages: [...new Set(f.languages.split(',').map((l) => l.trim()).filter(Boolean))].slice(0, 10),
    bio: f.bio.trim(),
  }
}

