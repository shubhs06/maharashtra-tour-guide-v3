import { useEffect, useState } from 'react'

// Text search that waits for you to stop typing before it changes the results.
export function SearchBox({ value, onChange, label = 'Search', placeholder = 'Search…', delay = 400 }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  useEffect(() => {
    if (text.trim() === value) return undefined
    const t = setTimeout(() => onChange(text.trim()), delay)
    return () => clearTimeout(t)
  }, [text, value, onChange, delay])

  return (
    <div role="search">
      <label htmlFor="search-box" className="mb-1.5 block text-sm font-semibold text-teal-100">{label}</label>
      <input
        id="search-box"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="block w-full rounded-lg border-0 bg-white px-4 py-3 text-teal-950 shadow placeholder:text-teal-800/40 focus:outline-none focus:ring-2 focus:ring-saffron-500"
      />
    </div>
  )
}
