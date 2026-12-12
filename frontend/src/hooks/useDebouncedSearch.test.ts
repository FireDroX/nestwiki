import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { search } from '#api/search'
import { useDebouncedSearch } from './useDebouncedSearch'

vi.mock('#api/search', () => ({ search: vi.fn() }))

const searchMock = vi.mocked(search)

describe('useDebouncedSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    searchMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays idle without calling the API when the query is too short', () => {
    const { result } = renderHook(() => useDebouncedSearch('a'))

    expect(result.current).toEqual({ status: 'idle', results: [], total: 0 })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(searchMock).not.toHaveBeenCalled()
  })

  it('is loading immediately then returns results after the debounce', async () => {
    searchMock.mockResolvedValue({ results: [{ pageId: 'p1' }], total: 1 } as never)
    const { result } = renderHook(() => useDebouncedSearch('wiki'))

    expect(result.current.status).toBe('loading')
    expect(searchMock).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })

    expect(searchMock).toHaveBeenCalledWith('wiki', 1, 8)
    expect(result.current.status).toBe('success')
    expect(result.current.total).toBe(1)
  })
})
