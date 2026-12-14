import { describe, expect, it } from 'vitest'
import { MAX, destinationToForm, emptyDestination, formToPayload, validateDestination } from './destinationForm'

const valid = (over = {}) => ({ ...emptyDestination(), name: 'Raigad Fort', shortDescription: 'A hill fort.', description: 'Long text.', category: 'fort', region: 'Konkan', district: 'Raigad', ...over })

describe('destination form', () => {
  it('a new destination starts empty, visible and not featured', () => {
    expect(emptyDestination()).toMatchObject({ name: '', category: '', isActive: true, isFeatured: false, tips: [], images: [], entryFee: '' })
  })

  it('server -> form keeps "free" (0) different from "unknown" (blank)', () => {
    expect(destinationToForm({ entryFee: 0 }).entryFee).toBe('0')
    expect(destinationToForm({ entryFee: null }).entryFee).toBe('')
    expect(destinationToForm({ entryFee: 40, lat: 18.2, lng: 73.4, isActive: false, isFeatured: true })).toMatchObject({ entryFee: '40', lat: '18.2', lng: '73.4', isActive: false, isFeatured: true })
    expect(destinationToForm({}).isActive).toBe(true)                      // missing means visible
  })

  it('form -> payload: trims, blanks become null, empty list rows are dropped, 0 stays 0', () => {
    const p = formToPayload(valid({ name: '  Raigad Fort ', entryFee: '', lat: '', lng: '', timings: ' 9-5 ', tips: ['  Carry water ', '', '   '], images: ['', ' https://x.com/a.jpg '], bestSeason: ['winter'] }))
    expect(p).toMatchObject({ name: 'Raigad Fort', entryFee: null, lat: null, lng: null, timings: '9-5', tips: ['Carry water'], images: ['https://x.com/a.jpg'], bestSeason: ['winter'], isActive: true })
    expect(formToPayload(valid({ entryFee: '0', lat: '18.2', lng: '73.4' }))).toMatchObject({ entryFee: 0, lat: 18.2, lng: 73.4 })
  })

  it('a complete form is valid; every required field is checked', () => {
    expect(validateDestination(valid())).toEqual({})
    expect(Object.keys(validateDestination(emptyDestination())).sort()).toEqual(['category', 'description', 'district', 'name', 'region', 'shortDescription'])
  })

  it('limits and formats', () => {
    expect(validateDestination(valid({ name: 'A' })).name).toBeTruthy()
    expect(validateDestination(valid({ name: 'x'.repeat(101) })).name).toBeTruthy()
    expect(validateDestination(valid({ shortDescription: 'x'.repeat(201) })).shortDescription).toBeTruthy()
    expect(validateDestination(valid({ description: 'x'.repeat(5001) })).description).toBeTruthy()
    expect(validateDestination(valid({ district: 'x'.repeat(61) })).district).toBeTruthy()
    expect(validateDestination(valid({ category: 'spaceport' })).category).toBeTruthy()
    expect(validateDestination(valid({ region: 'Gujarat' })).region).toBeTruthy()
    expect(validateDestination(valid({ timings: 'x'.repeat(101) })).timings).toBeTruthy()
    expect(validateDestination(valid({ entryFee: '-1' })).entryFee).toBeTruthy()
    expect(validateDestination(valid({ entryFee: 'abc' })).entryFee).toBeTruthy()
    expect(validateDestination(valid({ entryFee: '0' })).entryFee).toBeUndefined()
  })

  it('coordinates: ranges, and both-or-neither', () => {
    expect(validateDestination(valid({ lat: '91', lng: '10' })).lat).toBeTruthy()
    expect(validateDestination(valid({ lat: '10', lng: '181' })).lng).toBeTruthy()
    expect(validateDestination(valid({ lat: '10' })).lng).toMatch(/both/)
    expect(validateDestination(valid({ lng: '10' })).lat).toMatch(/both/)
    expect(validateDestination(valid({ lat: '18.2', lng: '73.4' }))).toEqual({})
  })

  it('tips and images: counts, lengths and web addresses (reported per row)', () => {
    expect(validateDestination(valid({ tips: Array(MAX.tips + 1).fill('t') })).tips).toBeTruthy()
    expect(validateDestination(valid({ tips: ['ok', 'x'.repeat(301)] }))['tips[1]']).toBeTruthy()
    expect(validateDestination(valid({ images: Array(MAX.images + 1).fill('https://x.com/a.jpg') })).images).toBeTruthy()
    const e = validateDestination(valid({ images: ['https://x.com/a.jpg', 'javascript:alert(1)', 'not a url', 'ftp://x.com/a.jpg', ''] }))
    expect(Object.keys(e).sort()).toEqual(['images[1]', 'images[2]', 'images[3]'])    // blank rows are simply ignored
  })
})
