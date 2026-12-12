import { useEffect, useState } from 'react'
import { listContributors, type Contributor } from '#api/versions'

export type ContributorsStatus = 'loading' | 'ready' | 'error'

export interface UseContributorsResult {
  contributors: Contributor[]
  status: ContributorsStatus
}

export function useContributors(pageId: string | undefined): UseContributorsResult {
  const [contributors, setContributors] = useState<Contributor[]>([])
  const [outcome, setOutcome] = useState<{
    pageId: string
    status: 'ready' | 'error'
  } | null>(null)

  useEffect(() => {
    if (!pageId) return
    let cancelled = false
    listContributors(pageId)
      .then((result) => {
        if (cancelled) return
        setContributors(result)
        setOutcome({ pageId, status: 'ready' })
      })
      .catch(() => {
        if (cancelled) return
        setOutcome({ pageId, status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [pageId])

  const status: ContributorsStatus = outcome !== null && outcome.pageId === pageId ? outcome.status : 'loading'

  return { contributors, status }
}
