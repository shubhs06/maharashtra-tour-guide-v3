import { useId } from 'react'

// 1-5 star picker built from radio buttons: works with a mouse, touch and the arrow keys.
export function RatingInput({ value, onChange, error }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-teal-900">Your rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-saffron-500 rounded">
            <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
            <span className="sr-only">{n} star{n === 1 ? '' : 's'}</span>
            <span aria-hidden="true" className={`text-4xl transition-colors ${n <= value ? 'text-saffron-500' : 'text-sand-300 hover:text-saffron-300'}`}>★</span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}
    </fieldset>
  )
}
