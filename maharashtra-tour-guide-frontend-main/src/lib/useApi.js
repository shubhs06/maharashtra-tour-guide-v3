import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from './api'

// Loads data for a page. Returns { data, loading, error, status (HTTP status of a failure), reload }.
//   const { data, loading, error, reload } = useApi(['guides', params], (signal) => api.guides.list(params, signal))
// `key` decides WHEN to reload (any change reloads); the fetcher always uses the latest closure.
// Pass `key = null` to wait (e.g. until a parent value is known). In-flight requests are cancelled on change.
export function useApi(key, fetcher) {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const [state, setState] = useState({ data: null, loading: key !== null, error: '', status: 0 })
  const [tick, setTick] = useState(0)
  const serialized = key === null ? null : JSON.stringify(key)

  useEffect(() => {
    if (serialized === null) return undefined
    const controller = new AbortController()
    setState((s) => ({ ...s, loading: true, error: '', status: 0 }))
    fetcherRef.current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: '', status: 0 })   // ignore outdated responses
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        const message = errorMessage(err)
        if (message) setState((s) => ({ ...s, loading: false, error: message, status: err.response?.status ?? 0 })) // '' = cancelled: ignore
      })
    return () => controller.abort()
  }, [serialized, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
