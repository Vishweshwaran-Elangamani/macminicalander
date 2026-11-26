import {
  RefreshCw,
  Search,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

type AuditLog = {
  audit_id: string
  timestamp: string
  actor_email: string | null
  actor_role: string | null
  action: string
  entity_type: string | null
  result: string
  reason: string | null
  error_details: string | null
  host_account: string | null
}

type Response = {
  auditLogs?: AuditLog[]
  detail?: string
}


async function readResponse(
  response: globalThis.Response,
): Promise<Response> {
  const body = await response.text()

  if (!body.trim()) {
    return {}
  }

  try {
    return JSON.parse(body) as Response
  } catch {
    return {
      detail:
        body.trim()
        || `Request failed with HTTP ${response.status}`,
    }
  }
}

export function AuditLogsPage() {
  const [logs, setLogs] =
    useState<AuditLog[]>([])

  const [search, setSearch] =
    useState('')

  const [result, setResult] =
    useState('ALL')

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const loadLogs = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const query = new URLSearchParams({
        search,
        result,
        limit: '500',
      })

      const response = await fetch(
        `/api/superadmin/audit-logs?${query}`,
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          data.detail ||
            'Unable to load audit logs.',
        )
      }

      setLogs(data.auditLogs || [])
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load audit logs.',
      )
    } finally {
      setLoading(false)
    }
  }, [search, result])

  useEffect(() => {
    const timer = window.setTimeout(
      loadLogs,
      250,
    )

    return () =>
      window.clearTimeout(timer)
  }, [loadLogs])

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

          <input
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
            className="h-11 w-full rounded-lg border border-slate-300 pl-10 pr-4"
            placeholder="Search actor, action, or reason"
          />
        </div>

        <select
          value={result}
          onChange={event =>
            setResult(event.target.value)
          }
          className="h-11 rounded-lg border border-slate-300 px-4"
        >
          <option value="ALL">
            All results
          </option>
          <option value="SUCCESS">
            Success
          </option>
          <option value="FAILED">
            Failed
          </option>
          <option value="REJECTED">
            Rejected
          </option>
        </select>

        <button
          type="button"
          onClick={loadLogs}
          className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="m-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] border-collapse">
          <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">
                Time
              </th>
              <th className="px-5 py-3">
                Actor
              </th>
              <th className="px-5 py-3">
                Action
              </th>
              <th className="px-5 py-3">
                Entity
              </th>
              <th className="px-5 py-3">
                Result
              </th>
              <th className="px-5 py-3">
                Reason / Error
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-slate-500"
                >
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-slate-500"
                >
                  No audit records found.
                </td>
              </tr>
            ) : (
              logs.map(log => (
                <tr
                  key={log.audit_id}
                  className="align-top hover:bg-slate-50"
                >
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {new Date(
                      log.timestamp,
                    ).toLocaleString()}
                  </td>

                  <td className="px-5 py-4">
                    <p className="text-sm font-bold text-slate-900">
                      {log.actor_email ||
                        'SYSTEM'}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {log.actor_role ||
                        log.host_account ||
                        'UNKNOWN'}
                    </p>
                  </td>

                  <td className="px-5 py-4 text-sm font-bold text-slate-800">
                    {log.action}
                  </td>

                  <td className="px-5 py-4 text-sm text-slate-600">
                    {log.entity_type || '-'}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={[
                        'rounded-full px-2.5 py-1 text-xs font-bold',
                        log.result === 'SUCCESS'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800',
                      ].join(' ')}
                    >
                      {log.result}
                    </span>
                  </td>

                  <td className="max-w-md px-5 py-4 text-sm leading-6 text-slate-600">
                    {log.reason ||
                      log.error_details ||
                      '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
