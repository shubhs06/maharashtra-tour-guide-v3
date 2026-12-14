import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useApi } from './useApi'

const deferred = () => {
  let resolve, reject
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)))
  return { promise, resolve, reject }
}

describe('useApi', () => {
  it('loads data, then reloads on demand', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('one').mockResolvedValueOnce('two')
    const { result } = renderHook(() => useApi(['k'], fetcher))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toBe('one'))
    expect(result.current.loading).toBe(false)
    act(() => result.current.reload())
    await waitFor(() => expect(result.current.data).toBe('two'))
  })

  it('waits while key is null, then loads when it becomes known', async () => {
    const fetcher = vi.fn().mockResolvedValue('x')
    const { result, rerender } = renderHook(({ k }) => useApi(k, fetcher), { initialProps: { k: null } })
    expect(result.current.loading).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
    rerender({ k: ['ready'] })
    await waitFor(() => expect(result.current.data).toBe('x'))
  })

  it('reports the message and HTTP status of a failure', async () => {
    const err = { response: { status: 404, data: { message: 'Not here' } } }
    const { result } = renderHook(() => useApi(['k'], () => Promise.reject(err)))
    await waitFor(() => expect(result.current.error).toBe('Not here'))
    expect(result.current.status).toBe(404)
    expect(result.current.loading).toBe(false)
  })

  it('a slow, outdated request can never overwrite newer data (and is aborted)', async () => {
    const slow = deferred()
    const signals = []
    const fetcher = vi.fn((signal) => {
      signals.push(signal)
      return signals.length === 1 ? slow.promise : Promise.resolve('fresh')
    })
    const { result, rerender } = renderHook(({ k }) => useApi(k, fetcher), { initialProps: { k: ['a'] } })
    rerender({ k: ['b'] })
    await waitFor(() => expect(result.current.data).toBe('fresh'))
    expect(signals[0].aborted).toBe(true)
    await act(async () => slow.resolve('stale'))
    expect(result.current.data).toBe('fresh')
  })

  it('a cancelled request is not shown as an error', async () => {
    const fetcher = vi.fn().mockRejectedValue({ code: 'ERR_CANCELED' })
    const { result } = renderHook(() => useApi(['k'], fetcher))
    await act(async () => {})
    expect(result.current.error).toBe('')
  })
})
