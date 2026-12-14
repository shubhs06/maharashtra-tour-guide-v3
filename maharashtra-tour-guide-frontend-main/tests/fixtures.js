export const destination = (over = {}) => ({
  _id: 'd1', name: 'Raigad Fort', slug: 'raigad-fort', category: 'fort', region: 'Konkan', district: 'Raigad',
  shortDescription: 'The capital of Shivaji Maharaj.', description: 'A hill fort.\nSecond line.', bestSeason: ['winter', 'monsoon'],
  entryFee: null, timings: '', tips: ['Carry water'], images: [], lat: 18.2336, lng: 73.44, isFeatured: true, ...over,
})
export const guide = (over = {}) => ({
  _id: 'g1', name: 'Rohan Patil', location: 'Pune', speciality: 'Forts & history', experience: 8, bio: 'Trek and history walks.',
  languages: ['Marathi', 'English'], pricePerDay: 2500, ratingAverage: 4.5, ratingCount: 12, ...over,
})
export const itineraryCard = (over = {}) => ({
  _id: 'i1', title: 'Two days in the Sahyadris', summary: 'Forts and food.', durationDays: 2, bestSeason: ['monsoon'], pricePerPerson: 4500,
  media: [], guide: { _id: 'g1', name: 'Rohan Patil', location: 'Pune', ratingAverage: 4.5, ratingCount: 12 }, ...over,
})
export const itinerary = (over = {}) => ({
  ...itineraryCard(),
  description: 'A relaxed weekend.', status: 'published', hiddenByAdmin: false,
  media: [{ type: 'image', url: 'https://example.com/a.jpg', caption: 'Sunrise' }, { type: 'video', url: 'https://example.com/v.mp4', caption: '' }],
  days: [
    { _id: 'day1', title: 'Raigad', notes: 'Start early', stops: [
      { _id: 's1', type: 'place', name: 'Raigad Fort', time: '07:00', description: 'Ropeway or steps', address: '', priceEstimate: 0, destination: { _id: 'd1', name: 'Raigad Fort', slug: 'raigad-fort' }, media: [] },
      { _id: 's2', type: 'food', name: 'Misal at Mahad', time: '', description: '', address: '', priceEstimate: 150, destination: null, media: [] },
      { _id: 's3', type: 'hotel', name: 'Hill View Resort', time: '', description: '', address: 'Pachad', priceEstimate: 2500, destination: null, media: [{ type: 'image', url: 'https://example.com/room.jpg', caption: 'Room' }] },
    ] },
    { _id: 'day2', title: 'Sinhagad', notes: '', stops: [{ _id: 's4', type: 'transport', name: 'Cab to Pune', time: '', description: '', address: '', priceEstimate: null, destination: null, media: [] }] },
  ],
  ...over,
})
export const httpError = (status, message, errors) => Object.assign(new Error(message), { response: { status, data: { message, ...(errors && { errors }) } } })

// Tour dates are calendar days stored at midnight UTC, like the backend
export const dayFromNow = (n) => {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString()
}
export const booking = (over = {}) => ({
  _id: 'b1', status: 'pending', date: dayFromNow(5), location: 'Pune station', message: '', itinerary: null, itineraryTitle: '',
  guide: { _id: 'g1', name: 'Rohan Patil', email: 'r@t.com', location: 'Pune', speciality: 'Forts' },
  reviewed: false, canReview: false, createdAt: '2026-12-01T10:00:00Z', ...over,
})
export const review = (over = {}) => ({
  _id: 'r1', rating: 4, comment: 'Great trek!', createdAt: '2026-11-02T10:00:00Z', tourist: { _id: 'u1', name: 'Tina' }, ...over,
})
export const tourist = { id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' }
export const guideUser = { id: 'g1', name: 'Rohan Patil', email: 'r@t.com', role: 'guide' }
export const adminUser = { id: 'a1', name: 'Root', email: 'a@t.com', role: 'admin' }
