import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { AdminNav } from '#components/AdminNav'
import { Button } from '#components/ui/button'
import { UsersTable } from '#components/AdminUsers/UsersTable'
import { UsersFilters, type UsersFiltersValue } from '#components/AdminUsers/UsersFilters'
import { UsersBulkActionsBar } from '#components/AdminUsers/UsersBulkActionsBar'
import { CreateUserDialog } from '#components/AdminUsers/CreateUserDialog'
import { deleteUser, listUsers, type AdminUser } from '#api/users'
import { listGroups, type GroupSummary } from '#api/groups'
import { useAuth } from '#hooks/useAuth'
import { extractErrorMessage } from '#lib/api-errors'
import { PAGE_PADDING } from '#utils/page-layout'

type Status = 'loading' | 'ready' | 'error'
const PAGE_LIMIT = 20
const SEARCH_DEBOUNCE_MS = 300

export function AdminUsers() {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [groups, setGroups] = useState<GroupSummary[]>([])
  const [settled, setSettled] = useState<{ key: string; ok: boolean } | null>(null)
  const [pendingUserId, setPendingUserId] = useState<string | null>(null)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [filters, setFilters] = useState<UsersFiltersValue>({
    search: '',
    role: undefined,
    groupId: undefined,
    active: undefined,
  })
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    listGroups()
      .then(setGroups)
      .catch(() => setGroups([]))
  }, [reloadToken])

  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(filters.search), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timeout)
  }, [filters.search])

  const filterKey = [debouncedSearch, filters.role, filters.groupId, filters.active].join('\u0000')
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  const [prevPage, setPrevPage] = useState(page)
  const [prevFilters, setPrevFilters] = useState(filters)

  let effectivePage = page
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    effectivePage = 1
    setPage(1)
  }
  if (effectivePage !== prevPage || filters !== prevFilters) {
    setPrevPage(effectivePage)
    setPrevFilters(filters)
    setSelectedUserIds([])
  }

  const requestKey = [page, filterKey, reloadToken].join('\u0000')
  const status: Status = settled?.key !== requestKey ? 'loading' : settled.ok ? 'ready' : 'error'

  useEffect(() => {
    let cancelled = false
    listUsers({ page, limit: PAGE_LIMIT, search: debouncedSearch || undefined, role: filters.role, groupId: filters.groupId, active: filters.active })
      .then((result) => {
        if (cancelled) return
        setUsers(result.items)
        setTotal(result.total)
        setSettled({ key: requestKey, ok: true })
      })
      .catch(() => {
        if (!cancelled) setSettled({ key: requestKey, ok: false })
      })
    return () => {
      cancelled = true
    }
  }, [page, debouncedSearch, filters.role, filters.groupId, filters.active, reloadToken, requestKey])

  function reload() {
    setReloadToken((token) => token + 1)
  }

  async function handleDelete(user: AdminUser) {
    setPendingUserId(user.id)
    try {
      await deleteUser(user.id)
      toast.success(t('admin.users.userDeleted'))
      reload()
    } catch (error) {
      toast.error(extractErrorMessage(error, t('admin.users.userDeleteFailed')))
    } finally {
      setPendingUserId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT))

  return (
    <div className={PAGE_PADDING}>
      <AdminNav />
      <div className="mt-5 mb-4 flex flex-col-reverse items-start gap-3 lg:flex-row lg:justify-between">
        <UsersFilters value={filters} groups={groups} onChange={setFilters} />
        <CreateUserDialog onCreated={() => reload()} />
      </div>

      <div className="mb-4">
        <UsersBulkActionsBar
          selectedUserIds={selectedUserIds}
          onDone={() => {
            setSelectedUserIds([])
            reload()
          }}
        />
      </div>

      {status === 'loading' && <p className="text-sm text-muted-foreground">{t('common.loading')}</p>}
      {status === 'error' && <p className="text-sm text-destructive">{t('admin.users.loadError')}</p>}
      {status === 'ready' && users.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('admin.users.empty')}</p>
      )}
      {status === 'ready' && users.length > 0 && (
        <>
          <UsersTable
            users={users}
            currentUserId={currentUser?.id}
            pendingUserId={pendingUserId}
            selectedUserIds={selectedUserIds}
            onSelectedChange={setSelectedUserIds}
            onDelete={handleDelete}
          />
          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t('common.previous')}
              </Button>
              <span className="text-sm text-muted-foreground">{t('common.pageOf', { page, total: totalPages })}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                {t('common.next')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
