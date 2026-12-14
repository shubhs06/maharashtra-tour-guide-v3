import { useSearchParams } from 'react-router-dom'

// Keeps filters + page number in the URL, so links can be shared and the Back button works.
//   const { values, page, update, setPage } = useFilters(['search', 'category'])
export function useFilters(keys) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? '']))
  const page = Math.max(1, Number(params.get('page')) || 1)

  const update = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page') // a filter change starts again from page 1
    setParams(next, { replace: true })
  }
  const setPage = (n) => update({ page: n > 1 ? String(n) : '' })
  const clear = () => setParams({}, { replace: true })
  const active = keys.some((k) => values[k])
  return { values, page, update, setPage, clear, active }
}
