import { useEffect, useState } from 'react'
import { search, type SearchResult } from '#api/search'

export type DebouncedSearchStatus = 'idle' | 'loading' | 'success' | 'error'

export interface UseDebouncedSearchResult {
  status: DebouncedSearchStatus
  results: SearchResult[]
  total: number
}

const DEBOUNCE_MS = 300
const MIN_QUERY_LENGTH = 2

interface SearchOutcome {
  key: string
  status: 'success' | 'error'
  results: SearchResult[]
  total: number
}

export function useDebouncedSearch(query: string, limit = 8): UseDebouncedSearchResult {
  const trimmed = query.trim()
  const requestKey = `${trimmed}:${limit}`
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null)

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) return

    let cancelled = false

    const timeout = setTimeout(() => {
      search(trimmed, 1, limit)
        .then((response) => {
          if (cancelled) return
          setOutcome({
            key: requestKey,
            status: 'success',
            results: response.results,
            total: response.total,
          })
        })
        .catch(() => {
          if (cancelled) return
          setOutcome({ key: requestKey, status: 'error', results: [], total: 0 })
        })
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [trimmed, limit, requestKey])

  if (trimmed.length < MIN_QUERY_LENGTH) {
    if (outcome !== null) setOutcome(null)
    return { status: 'idle', results: [], total: 0 }
  }
  if (outcome?.key !== requestKey) {
    return { status: 'loading', results: outcome?.results ?? [], total: outcome?.total ?? 0 }
  }
  return { status: outcome.status, results: outcome.results, total: outcome.total }
}
