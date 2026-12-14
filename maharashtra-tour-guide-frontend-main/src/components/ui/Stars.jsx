// Read-only rating. 0 reviews shows "New" so a brand-new guide is not shown as "0.0".
export function Stars({ rating = 0, count = 0, className = '' }) {
  if (!count) return <span className={`text-sm text-teal-800/70 ${className}`}>New · no reviews yet</span>
  const label = `Rated ${rating.toFixed(1)} out of 5 from ${count} review${count === 1 ? '' : 's'}`
  return (
    <span className={`inline-flex items-center gap-1 text-sm ${className}`} aria-label={label} role="img">
      <span aria-hidden="true" className="text-saffron-500">★</span>
      <span aria-hidden="true" className="font-semibold">{rating.toFixed(1)}</span>
      <span aria-hidden="true" className="text-teal-800/70">({count})</span>
    </span>
  )
}

export function StarsInline({ value }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="text-saffron-500">
      {'★'.repeat(value)}<span className="text-sand-300">{'★'.repeat(5 - value)}</span>
    </span>
  )
}
