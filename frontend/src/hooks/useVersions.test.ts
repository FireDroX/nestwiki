import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listVersions } from '#api/versions'
import { useVersions } from './useVersions'

vi.mock('#api/versions', () => ({ listVersions: vi.fn() }))

const listVersionsMock = vi.mocked(listVersions)

describe('useVersions', () => {
  beforeEach(() => {
    listVersionsMock.mockReset()
    listVersionsMock.mockResolvedValue({ items: [{ id: 'v1' }], total: 1 } as never)
  })

  it('loads on first render then becomes ready', async () => {
    const { result } = renderHook(() => useVersions('page-1'))

    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.items).toHaveLength(1)
  })

  it('goes back to loading when the page changes and keeps previous items meanwhile', async () => {
    const { result } = renderHook(() => useVersions('page-1'))
    await waitFor(() => expect(result.current.status).toBe('success'))

    listVersionsMock.mockReturnValue(new Promise(() => {}))
    act(() => result.current.setPage(2))

    expect(result.current.status).toBe('loading')
    expect(result.current.items).toHaveLength(1)
  })
})
