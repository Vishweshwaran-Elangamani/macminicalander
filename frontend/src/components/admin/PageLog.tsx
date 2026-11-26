import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useState,
} from 'react'

export type PageLogKey =
  | 'practices'
  | 'users'
  | 'streams'
  | 'approved-vms'
  | 'calendar'
  | 'calendar-configuration'
  | 'bookings'
  | 'conflicts'
  | 'vm-inventory'

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | {
      [key: string]: JsonValue
    }

type AuditLog = {
  auditId: string | null
  timestamp: string | null
  action: string | null
  result: string | null
  actorUserId: string | null
  actorEmail: string | null
  actorRole: string | null
  entityType: string | null
  entityId: string | null
  previousValue: JsonValue
  newValue: JsonValue
  reason: string | null
  errorDetails: string | null
}

type PageLogResponse = {
  pageKey?: string
  page?: number
  pageSize?: number
  total?: number
  totalPages?: number
  logs?: AuditLog[]
  detail?: string
}

type ActionsResponse = {
  actions?: string[]
  detail?: string
}

type PageLogProps = {
  pageKey: PageLogKey
  entityId?: string
  emptyText?: string
}

async function readResponse<T>(
  response: Response,
): Promise<T> {
  const body = await response.text()

  if (!body.trim()) {
    return {} as T
  }

  try {
    return JSON.parse(body) as T
  } catch {
    return {
      detail:
        body.trim()
        || `Request failed with HTTP ${response.status}`,
    } as T
  }
}

function resultStyle(
  result: string | null,
) {
  switch (
    result?.toUpperCase()
  ) {
    case 'SUCCESS':
      return (
        'bg-emerald-100 '
        + 'text-emerald-800'
      )

    case 'FAILURE':
    case 'DENIED':
    case 'VALIDATION_FAILED':
      return (
        'bg-red-100 '
        + 'text-red-800'
      )

    default:
      return (
        'bg-slate-100 '
        + 'text-slate-700'
      )
  }
}

function previewValue(
  value: JsonValue,
) {
  if (value === null) {
    return '-'
  }

  const text =
    typeof value === 'string'
      ? value
      : JSON.stringify(value)

  if (text.length <= 100) {
    return text
  }

  return `${text.slice(0, 100)}...`
}

function formatJson(
  value: JsonValue,
) {
  if (value === null) {
    return 'No value'
  }

  if (typeof value === 'string') {
    return value
  }

  return JSON.stringify(
    value,
    null,
    2,
  )
}

export function PageLog({
  pageKey,
  entityId,
  emptyText = 'No activity recorded for this page.',
}: PageLogProps) {
  const [logs, setLogs] =
    useState<AuditLog[]>([])

  const [actions, setActions] =
    useState<string[]>([])

  const [selectedLog, setSelectedLog] =
    useState<AuditLog | null>(null)

  const [search, setSearch] =
    useState('')

  const [action, setAction] =
    useState('')

  const [result, setResult] =
    useState('')

  const [actorEmail, setActorEmail] =
    useState('')

  const [page, setPage] =
    useState(1)

  const [pageSize, setPageSize] =
    useState(25)

  const [total, setTotal] =
    useState(0)

  const [totalPages, setTotalPages] =
    useState(0)

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const loadActions = useCallback(
    async () => {
      const response = await fetch(
        `/api/admin/page-logs/${pageKey}/actions`,
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse<ActionsResponse>(
          response,
        )

      if (response.ok) {
        setActions(data.actions || [])
      }
    },
    [pageKey],
  )

  const loadLogs = useCallback(
    async () => {
      setLoading(true)
      setError('')

      try {
        const query =
          new URLSearchParams({
            page: String(page),
            page_size:
              String(pageSize),
          })

        if (entityId) {
          query.set(
            'entity_id',
            entityId,
          )
        }

        if (search.trim()) {
          query.set(
            'search',
            search.trim(),
          )
        }

        if (action) {
          query.set(
            'action',
            action,
          )
        }

        if (result) {
          query.set(
            'result',
            result,
          )
        }

        if (actorEmail.trim()) {
          query.set(
            'actor_email',
            actorEmail.trim(),
          )
        }

        const response = await fetch(
          (
            `/api/admin/page-logs/`
            + `${pageKey}?${query}`
          ),
          {
            credentials: 'include',
          },
        )

        const data =
          await readResponse<PageLogResponse>(
            response,
          )

        if (!response.ok) {
          throw new Error(
            data.detail
            || 'Unable to load Page Log.',
          )
        }

        setLogs(data.logs || [])
        setTotal(data.total || 0)

        setTotalPages(
          data.totalPages || 0,
        )

        await loadActions()
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load Page Log.',
        )
      } finally {
        setLoading(false)
      }
    },
    [
      action,
      actorEmail,
      entityId,
      loadActions,
      page,
      pageKey,
      pageSize,
      result,
      search,
    ],
  )

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadLogs()
      },
      150,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadLogs])

  function resetFilters() {
    setSearch('')
    setAction('')
    setResult('')
    setActorEmail('')
    setPage(1)
  }

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end">
            <label className="flex-1">
              <span className="text-xs font-bold uppercase text-slate-500">
                Search
              </span>

              <div className="relative mt-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <input
                  value={search}
                  onChange={event => {
                    setSearch(
                      event.target.value,
                    )
                    setPage(1)
                  }}
                  className="h-11 w-full rounded-lg border border-slate-300 pl-10 pr-4"
                  placeholder="Action, Admin email, reason, entity ID"
                />
              </div>
            </label>

            <label>
              <span className="text-xs font-bold uppercase text-slate-500">
                Action
              </span>

              <select
                value={action}
                onChange={event => {
                  setAction(
                    event.target.value,
                  )
                  setPage(1)
                }}
                className="mt-2 h-11 min-w-56 rounded-lg border border-slate-300 px-3"
              >
                <option value="">
                  All actions
                </option>

                {actions.map(item => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="text-xs font-bold uppercase text-slate-500">
                Result
              </span>

              <select
                value={result}
                onChange={event => {
                  setResult(
                    event.target.value,
                  )
                  setPage(1)
                }}
                className="mt-2 h-11 rounded-lg border border-slate-300 px-3"
              >
                <option value="">
                  All results
                </option>
                <option value="SUCCESS">
                  SUCCESS
                </option>
                <option value="FAILURE">
                  FAILURE
                </option>
                <option value="DENIED">
                  DENIED
                </option>
                <option value="VALIDATION_FAILED">
                  VALIDATION FAILED
                </option>
              </select>
            </label>

            <label>
              <span className="text-xs font-bold uppercase text-slate-500">
                Admin email
              </span>

              <input
                value={actorEmail}
                onChange={event => {
                  setActorEmail(
                    event.target.value,
                  )
                  setPage(1)
                }}
                className="mt-2 h-11 rounded-lg border border-slate-300 px-3"
                placeholder="admin@example.com"
              />
            </label>

            <button
              type="button"
              onClick={loadLogs}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>

            <button
              type="button"
              onClick={resetFilters}
              className="h-11 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
            >
              Clear
            </button>
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-500">
            Loading Page Log...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            {emptyText}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="p-4">
                    Date and time
                  </th>
                  <th className="p-4">
                    Performed by
                  </th>
                  <th className="p-4">
                    Action
                  </th>
                  <th className="p-4">
                    Target
                  </th>
                  <th className="p-4">
                    Previous
                  </th>
                  <th className="p-4">
                    New
                  </th>
                  <th className="p-4">
                    Reason
                  </th>
                  <th className="p-4">
                    Result
                  </th>
                  <th className="p-4">
                    Details
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {logs.map(
                  (
                    log,
                    index,
                  ) => (
                    <tr
                      key={
                        log.auditId
                        || `${log.timestamp}-${index}`
                      }
                      className="align-top hover:bg-slate-50"
                    >
                      <td className="p-4 whitespace-nowrap">
                        {log.timestamp || '-'}
                      </td>

                      <td className="p-4">
                        <p className="font-bold">
                          {log.actorEmail
                            || 'System'}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {log.actorRole || '-'}
                        </p>
                      </td>

                      <td className="p-4 font-semibold">
                        {log.action || '-'}
                      </td>

                      <td className="p-4">
                        <p className="font-semibold">
                          {log.entityType || '-'}
                        </p>

                        <p className="mt-1 max-w-48 break-all font-mono text-xs text-slate-500">
                          {log.entityId || '-'}
                        </p>
                      </td>

                      <td className="max-w-64 p-4 text-xs">
                        {previewValue(
                          log.previousValue,
                        )}
                      </td>

                      <td className="max-w-64 p-4 text-xs">
                        {previewValue(
                          log.newValue,
                        )}
                      </td>

                      <td className="max-w-64 p-4">
                        <p className="line-clamp-2">
                          {log.reason || '-'}
                        </p>
                      </td>

                      <td className="p-4">
                        <span
                          className={[
                            'rounded-full px-2.5 py-1 text-xs font-bold',
                            resultStyle(
                              log.result,
                            ),
                          ].join(' ')}
                        >
                          {log.result
                            || 'UNKNOWN'}
                        </span>
                      </td>

                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedLog(log)
                          }
                          className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-100"
                          title="View complete audit details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600">
            {total}
            {' '}
            audit record(s)
          </p>

          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={event => {
                setPageSize(
                  Number(
                    event.target.value,
                  ),
                )
                setPage(1)
              }}
              className="h-9 rounded-lg border border-slate-300 px-2 text-sm"
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>

            <button
              type="button"
              disabled={page <= 1}
              onClick={() =>
                setPage(current =>
                  Math.max(
                    1,
                    current - 1,
                  ),
                )
              }
              className="rounded-lg border border-slate-300 p-2 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="min-w-24 text-center text-sm">
              Page
              {' '}
              {page}
              {' '}
              of
              {' '}
              {Math.max(
                1,
                totalPages,
              )}
            </span>

            <button
              type="button"
              disabled={
                totalPages === 0
                || page >= totalPages
              }
              onClick={() =>
                setPage(current =>
                  current + 1,
                )
              }
              className="rounded-lg border border-slate-300 p-2 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <section className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  Audit Details
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {selectedLog.action}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSelectedLog(null)
                }
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Performed by
                  </p>

                  <p className="mt-1 font-bold">
                    {selectedLog.actorEmail
                      || 'System'}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    {selectedLog.actorRole
                      || '-'}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Date and time
                  </p>

                  <p className="mt-1 font-semibold">
                    {selectedLog.timestamp
                      || '-'}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Target
                  </p>

                  <p className="mt-1 font-semibold">
                    {selectedLog.entityType
                      || '-'}
                  </p>

                  <p className="mt-1 break-all font-mono text-xs text-slate-500">
                    {selectedLog.entityId
                      || '-'}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Result
                  </p>

                  <span
                    className={[
                      'mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold',
                      resultStyle(
                        selectedLog.result,
                      ),
                    ].join(' ')}
                  >
                    {selectedLog.result
                      || 'UNKNOWN'}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase text-slate-500">
                  Reason
                </p>

                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {selectedLog.reason
                    || 'No reason recorded'}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold uppercase text-slate-500">
                  Previous value
                </p>

                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
                  {formatJson(
                    selectedLog.previousValue,
                  )}
                </pre>
              </div>

              <div>
                <p className="text-xs font-bold uppercase text-slate-500">
                  New value
                </p>

                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
                  {formatJson(
                    selectedLog.newValue,
                  )}
                </pre>
              </div>

              {selectedLog.errorDetails && (
                <div>
                  <p className="text-xs font-bold uppercase text-red-600">
                    Error details
                  </p>

                  <pre className="mt-2 overflow-x-auto rounded-lg bg-red-950 p-4 text-xs text-red-100">
                    {selectedLog.errorDetails}
                  </pre>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
