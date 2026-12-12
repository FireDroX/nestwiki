import { useCallback, useEffect, useState } from 'react'
import { listVersions, type VersionSummary } from '#api/versions'

export type VersionsStatus = 'loading' | 'success' | 'error'

export interface UseVersionsResult {
  status: VersionsStatus
  items: VersionSummary[]
  total: number
  page: number
  limit: number
  setPage: (page: number) => void
  refresh: () => void
}

const LIMIT = 20

export function useVersions(pageId: string | undefined): UseVersionsResult {
  const [outcome, setOutcome] = useState<{ key: string; status: 'success' | 'error' } | null>(null)
  const [items, setItems] = useState<VersionSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)

  const requestKey = `${pageId}:${page}:${reloadToken}`
  const status: VersionsStatus = outcome?.key === requestKey ? outcome.status : 'loading'

  const refresh = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    if (!pageId) {
      return
    }

    let cancelled = false

    listVersions(pageId, page, LIMIT)
      .then((result) => {
        if (cancelled) return
        setItems(result.items)
        setTotal(result.total)
        setOutcome({ key: requestKey, status: 'success' })
      })
      .catch(() => {
        if (cancelled) return
        setOutcome({ key: requestKey, status: 'error' })
      })

    return () => {
      cancelled = true
    }
  }, [pageId, page, reloadToken, requestKey])

  return { status, items, total, page, limit: LIMIT, setPage, refresh }
}
