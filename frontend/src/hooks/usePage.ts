import { useCallback, useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { getPageByPath, type PageDetail } from '#api/pages'

export type PageStatus = 'loading' | 'success' | 'notFound' | 'forbidden' | 'error'

export interface UsePageResult {
  status: PageStatus
  page: PageDetail | null
  refresh: () => Promise<void>
}

interface PageOutcome {
  key: string
  status: Exclude<PageStatus, 'loading'>
  page: PageDetail | null
}

export function usePage(pathSegments: string[]): UsePageResult {
  const [outcome, setOutcome] = useState<PageOutcome | null>(null)
  const pathKey = pathSegments.join('/')
  const requestIdRef = useRef(0)

  const load = useCallback((): Promise<void> => {
    const requestId = ++requestIdRef.current

    if (!pathKey) return Promise.resolve()

    return getPageByPath(pathKey.split('/'))
      .then((result) => {
        if (requestId !== requestIdRef.current) return
        setOutcome({ key: pathKey, status: 'success', page: result })
      })
      .catch((error: unknown) => {
        if (requestId !== requestIdRef.current) return
        const httpStatus = isAxiosError(error) ? error.response?.status : undefined
        const status = httpStatus === 404 ? 'notFound' : httpStatus === 403 ? 'forbidden' : 'error'
        setOutcome({ key: pathKey, status, page: null })
      })
  }, [pathKey])

  useEffect(() => {
    void load()
  }, [load])

  const refresh = useCallback(async () => {
    setOutcome(null)
    await load()
  }, [load])

  if (!pathKey) return { status: 'notFound', page: null, refresh }
  if (outcome?.key !== pathKey) return { status: 'loading', page: null, refresh }
  return { status: outcome.status, page: outcome.page, refresh }
}
