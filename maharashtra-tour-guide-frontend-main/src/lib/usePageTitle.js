import { useEffect } from 'react'

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Maharashtra Tour Guide` : 'Maharashtra Tour Guide'
  }, [title])
}
