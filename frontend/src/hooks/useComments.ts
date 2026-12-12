import { useCallback, useEffect, useRef, useState } from 'react'
import { createComment, deleteComment, listComments, updateComment, type Comment } from '#api/comments'
import { getRealtimeSocket } from '#lib/realtime-client'

export type CommentsStatus = 'loading' | 'ready' | 'error'

export interface UseCommentsResult {
  comments: Comment[]
  status: CommentsStatus
  addComment: (content: string, parentId?: string) => Promise<void>
  editComment: (commentId: string, content: string) => Promise<void>
  removeComment: (commentId: string) => Promise<void>
}

export function useComments(pageId: string | undefined): UseCommentsResult {
  const [comments, setComments] = useState<Comment[]>([])
  const [outcome, setOutcome] = useState<{ pageId: string; status: 'ready' | 'error' } | null>(
    null,
  )
  const [reloading, setReloading] = useState(false)

  const status: CommentsStatus =
    reloading || !pageId || outcome?.pageId !== pageId ? 'loading' : outcome.status

  const latestRequestRef = useRef(0)

  const fetchComments = useCallback((): Promise<void> => {
    if (!pageId) return Promise.resolve()
    const requestId = ++latestRequestRef.current
    const isLatest = () => requestId === latestRequestRef.current
    return listComments(pageId)
      .then((result) => {
        if (!isLatest()) return
        setComments(result)
        setOutcome({ pageId, status: 'ready' })
      })
      .catch(() => {
        if (isLatest()) setOutcome({ pageId, status: 'error' })
      })
      .finally(() => {
        if (isLatest()) setReloading(false)
      })
  }, [pageId])

  const reload = useCallback(async () => {
    if (!pageId) return
    setReloading(true)
    await fetchComments()
  }, [pageId, fetchComments])

  useEffect(() => {
    void fetchComments()
  }, [fetchComments])

  useEffect(() => {
    if (!pageId) return
    const socket = getRealtimeSocket()
    function handleCommentChanged(payload: { pageId: string }) {
      if (payload.pageId === pageId) {
        void reload()
      }
    }
    socket.on('comment:changed', handleCommentChanged)
    return () => {
      socket.off('comment:changed', handleCommentChanged)
    }
  }, [pageId, reload])

  async function addComment(content: string, parentId?: string): Promise<void> {
    if (!pageId) return
    await createComment(pageId, content, parentId)
    await reload()
  }

  async function editComment(commentId: string, content: string): Promise<void> {
    await updateComment(commentId, content)
    await reload()
  }

  async function removeComment(commentId: string): Promise<void> {
    await deleteComment(commentId)
    await reload()
  }

  return { comments, status, addComment, editComment, removeComment }
}
