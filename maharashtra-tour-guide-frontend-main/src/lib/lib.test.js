import { describe, expect, it } from 'vitest'
import { formatINR, initials, mapsLink, plural, seasonText } from './format'
import { optimizeImage } from './media'
import { buildRegisterPayload, passwordRules, validateLogin, validateRegistration } from './validation'
import { errorMessage, fieldErrors } from './api'

describe('format', () => {
  it('formatINR: unknown vs free vs amounts (Indian grouping)', () => {
    expect(formatINR(null)).toBeNull()
    expect(formatINR(undefined)).toBeNull()
    expect(formatINR(0)).toBe('Free')
    expect(formatINR(0, { zeroLabel: 'No charge' })).toBe('No charge')
    expect(formatINR(2500)).toBe('₹2,500')
    expect(formatINR(1234567)).toBe('₹12,34,567')
  })
  it('small helpers', () => {
    expect(plural(1, 'day')).toBe('1 day')
    expect(plural(3, 'day')).toBe('3 days')
    expect(plural(0, 'year')).toBe('0 years')
    expect(initials('Rohan Patil')).toBe('RP')
    expect(initials('  madonna ')).toBe('M')
    expect(initials('')).toBe('')
    expect(seasonText(['winter', 'all-year'])).toBe('Winter, All year')
    expect(seasonText([])).toBeNull()
    expect(mapsLink(18.2, 73.4)).toBe('https://www.google.com/maps/search/?api=1&query=18.2,73.4')
    expect(mapsLink(null, 73.4)).toBeNull()
    expect(mapsLink(0, 0)).toContain('query=0,0') // 0 is a valid coordinate
  })
})

describe('optimizeImage', () => {
  const url = 'https://res.cloudinary.com/demo/image/upload/v1/maharashtra-tour-guide/itineraries/u1/a.jpg'
  it('adds Cloudinary resize/format params to image URLs only', () => {
    expect(optimizeImage(url, 600)).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_600/v1/maharashtra-tour-guide/itineraries/u1/a.jpg')
    const video = 'https://res.cloudinary.com/demo/video/upload/v1/x/v.mp4'
    expect(optimizeImage(video)).toBe(video)
    expect(optimizeImage('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
    expect(optimizeImage(undefined)).toBeUndefined()
  })
})

describe('validation', () => {
  it('password rules', () => {
    expect(passwordRules('abc').map((r) => r.ok)).toEqual([false, true, false])
    expect(passwordRules('abcdefg1').every((r) => r.ok)).toBe(true)
    expect(passwordRules('12345678').map((r) => r.ok)).toEqual([true, false, true])
  })
  it('login', () => {
    expect(validateLogin({ email: 'nope', password: '' })).toEqual({ email: expect.any(String), password: expect.any(String) })
    expect(validateLogin({ email: ' a@b.co ', password: 'x' })).toEqual({})
  })
  const base = { role: 'tourist', name: 'Tina', email: 't@t.com', password: 'Passw0rdX', location: '', speciality: '', experience: '', languages: '', pricePerDay: '', bio: '' }
  it('registration: tourist needs only the basics', () => {
    expect(validateRegistration(base)).toEqual({})
    expect(Object.keys(validateRegistration({ ...base, name: 'T', email: 'x', password: 'short' })).sort()).toEqual(['email', 'name', 'password'])
    expect(validateRegistration({ ...base, password: 'a'.repeat(73) + '1' }).password).toBeTruthy()
  })
  it('registration: guides need location + speciality; numbers are range-checked', () => {
    const g = { ...base, role: 'guide' }
    expect(Object.keys(validateRegistration(g)).sort()).toEqual(['location', 'speciality'])
    expect(validateRegistration({ ...g, location: 'Pune', speciality: 'Forts', experience: '3', pricePerDay: '0' })).toEqual({})
    expect(validateRegistration({ ...g, location: 'P', speciality: 'F', experience: '61' }).experience).toBeTruthy()
    expect(validateRegistration({ ...g, location: 'P', speciality: 'F', experience: '2.5' }).experience).toBeTruthy()
    expect(validateRegistration({ ...g, location: 'P', speciality: 'F', pricePerDay: '-5' }).pricePerDay).toBeTruthy()
    expect(validateRegistration({ ...g, location: 'P', speciality: 'F', bio: 'x'.repeat(501) }).bio).toBeTruthy()
  })
  it('register payload: tourists send no guide fields; guides get trimmed numbers and a unique languages list', () => {
    expect(buildRegisterPayload({ ...base, name: ' Tina ', location: 'ignored', bio: 'ignored' })).toEqual({ name: 'Tina', email: 't@t.com', password: 'Passw0rdX', role: 'tourist' })
    const p = buildRegisterPayload({ ...base, role: 'guide', location: ' Pune ', speciality: 'Forts', experience: '8', pricePerDay: '2500', languages: 'Marathi, Hindi,, marathi ,Hindi', bio: ' hi ' })
    expect(p).toEqual({ name: 'Tina', email: 't@t.com', password: 'Passw0rdX', role: 'guide', location: 'Pune', speciality: 'Forts', bio: 'hi', languages: ['Marathi', 'Hindi', 'marathi'], experience: 8, pricePerDay: 2500 })
    const empty = buildRegisterPayload({ ...base, role: 'guide', location: 'P', speciality: 'F' })
    expect('experience' in empty).toBe(false)
    expect('pricePerDay' in empty).toBe(false)
  })
})

describe('error helpers', () => {
  it('errorMessage prefers the server message, then friendly fallbacks', () => {
    expect(errorMessage({ response: { data: { message: 'Invalid credentials' } } })).toBe('Invalid credentials')
    expect(errorMessage({ code: 'ERR_NETWORK', request: {} })).toMatch(/Cannot reach the server/)
    expect(errorMessage({ code: 'ECONNABORTED' })).toMatch(/waking up/)
    expect(errorMessage({ code: 'ERR_CANCELED' })).toBe('')
    expect(errorMessage(new Error('boom'))).toMatch(/Something went wrong/)
  })
  it('fieldErrors maps the first message per field', () => {
    const err = { response: { data: { errors: [{ field: 'email', message: 'Bad email' }, { field: 'email', message: 'second' }, { field: 'days[0].name', message: 'Required' }] } } }
    expect(fieldErrors(err)).toEqual({ email: 'Bad email', 'days[0].name': 'Required' })
    expect(fieldErrors({})).toEqual({})
  })
})
