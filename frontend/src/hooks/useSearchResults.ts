import { useEffect, useState } from 'react'
import { search, type SearchResult } from '#api/search'

export type SearchResultsStatus = 'idle' | 'loading' | 'success' | 'error'

export interface UseSearchResultsResult {
  status: SearchResultsStatus
  items: SearchResult[]
  total: number
}

export const SEARCH_RESULTS_LIMIT = 20
const MIN_QUERY_LENGTH = 2

export function useSearchResults(q: string, page: number): UseSearchResultsResult {
  const trimmed = q.trim()
  const requestKey = `${trimmed}:${page}`
  const [outcome, setOutcome] = useState<{
    key: string
    status: 'success' | 'error'
    items: SearchResult[]
    total: number
  } | null>(null)

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) return

    let cancelled = false

    search(trimmed, page, SEARCH_RESULTS_LIMIT)
      .then((response) => {
        if (cancelled) return
        setOutcome({
          key: requestKey,
          status: 'success',
          items: response.results,
          total: response.total,
        })
      })
      .catch(() => {
        if (cancelled) return
        setOutcome({ key: requestKey, status: 'error', items: [], total: 0 })
      })

    return () => {
      cancelled = true
    }
  }, [trimmed, page, requestKey])

  if (trimmed.length < MIN_QUERY_LENGTH) {
    if (outcome !== null) setOutcome(null)
    return { status: 'idle', items: [], total: 0 }
  }
  if (outcome === null || outcome.key !== requestKey) {
    return { status: 'loading', items: outcome?.items ?? [], total: outcome?.total ?? 0 }
  }
  return { status: outcome.status, items: outcome.items, total: outcome.total }
}
