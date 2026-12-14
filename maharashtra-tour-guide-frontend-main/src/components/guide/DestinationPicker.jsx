import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { Button } from '../ui/Button'

// Optionally link a "place" stop to one of the site's destinations (so travellers can click through to it).
export default function DestinationPicker({ value, onChange }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const query = text.trim()
    if (query.length < 2) {
      setResults(null)
      return undefined
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      api.destinations
        .list({ search: query, limit: 6 }, controller.signal)
        .then(({ items }) => { setResults(items); setFailed(false) })
        .catch((err) => { if (err.code !== 'ERR_CANCELED') setFailed(true) })
    }, 300)
    return () => { clearTimeout(timer); controller.abort() }
  }, [text])

  if (value) {
    return (
      <div>
        <p className="mb-1.5 text-sm font-semibold text-teal-900">Linked destination</p>
        <p className="flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900">
          <span aria-hidden="true">📍</span> {value.name}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { onChange(null); setText('') }}>Unlink{' '}<span className="sr-only">{value.name}</span></Button>
        </p>
      </div>
    )
  }
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-teal-900">Link to a destination (optional)
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Start typing, e.g. Raigad"
          className="mt-1.5 block w-full rounded-lg border border-sand-300 bg-white px-3.5 py-2.5 font-normal shadow-sm placeholder:text-teal-800/40 focus:border-saffron-500 focus:outline-none focus:ring-2 focus:ring-saffron-500/40" />
      </label>
      <div aria-live="polite">
        {failed && <p className="mt-1 text-sm text-red-700">Could not search destinations right now.</p>}
        {results && !failed && results.length === 0 && <p className="mt-1 text-sm text-teal-800/70">No destination matches “{text.trim()}”. You can still add the stop without a link.</p>}
      </div>
      {results?.length > 0 && (
        <ul className="mt-1 divide-y divide-sand-200 overflow-hidden rounded-lg border border-sand-300 bg-white" aria-label="Matching destinations">
          {results.map((d) => (
            <li key={d._id}>
              <button type="button" onClick={() => { onChange({ _id: d._id, name: d.name }); setResults(null); setText('') }}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-teal-50">
                <span className="font-semibold text-teal-900">{d.name}</span>
                <span className="text-teal-800/70">{d.district}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
