import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { FavoritesContext } from './FavoritesContext'
import { useAuth } from './useAuth'

// Knows which destinations the logged-in TOURIST has saved, so every heart button can show its state.
// Only tourists have favourites: for everyone else this stays empty and makes no requests.
export function FavoritesProvider({ children }) {
  const { user } = useAuth()
  const enabled = user?.role === 'tourist'
  const userId = user?.id
  const [ids, setIds] = useState(() => new Set())
  const idsRef = useRef(ids)
  idsRef.current = ids

  useEffect(() => {
    if (!enabled) {
      setIds(new Set())
      return undefined
    }
    const controller = new AbortController()
    api.favorites
      .list(controller.signal)
      .then((list) => setIds(new Set(list.map((d) => d._id))))
      .catch(() => {}) // hearts simply start empty if this fails; toggling still works
    return () => controller.abort()
  }, [enabled, userId])

  // Optimistic: the heart changes at once, and is put back if the server refuses.
  const toggle = useCallback(async (destinationId) => {
    const wasSaved = idsRef.current.has(destinationId)
    const apply = (saved) =>
      setIds((prev) => {
        const next = new Set(prev)
        if (saved) next.add(destinationId)
        else next.delete(destinationId)
        return next
      })
    apply(!wasSaved)
    try {
      if (wasSaved) await api.favorites.remove(destinationId)
      else await api.favorites.add(destinationId)
    } catch (err) {
      apply(wasSaved)
      throw err
    }
  }, [])

  const value = useMemo(
    () => ({ enabled, count: ids.size, isFavorite: (id) => ids.has(id), toggle }),
    [enabled, ids, toggle]
  )
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}
