import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

type SystemError = {
  error_id: string
  source: string
  severity: string
  error_type: string
  message: string
  technical_details: string | null
  status: string
  first_seen_at: string
  last_seen_at: string
  occurrence_count: number
  resolution_note: string | null
}

type ErrorResponse = {
  errors?: SystemError[]
  detail?: string
}

export function SystemErrorsPage() {
  const [errors, setErrors] =
    useState<SystemError[]>([])

  const [status, setStatus] =
    useState('ALL')

  const [severity, setSeverity] =
    useState('ALL')

  const [loading, setLoading] =
    useState(true)

  const [message, setMessage] =
    useState('')

  const loadErrors = useCallback(async () => {
    setLoading(true)
    setMessage('')

    try {
      const query = new URLSearchParams({
        status,
        severity,
      })

      const response = await fetch(
        `/api/superadmin/system-errors?${query}`,
        {
          credentials: 'include',
        },
      )

      const data =
        await response.json() as ErrorResponse

      if (!response.ok) {
        throw new Error(
          data.detail ||
            'Unable to load system errors.',
        )
      }

      setErrors(data.errors || [])
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load system errors.',
      )
    } finally {
      setLoading(false)
    }
  }, [status, severity])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadErrors()
      },
      0,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadErrors])

  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row">
        <select
          value={status}
          onChange={event =>
            setStatus(event.target.value)
          }
          className="h-11 rounded-lg border border-slate-300 px-4"
        >
          <option value="ALL">
            All statuses
          </option>
          <option value="OPEN">
            Open
          </option>
          <option value="ACKNOWLEDGED">
            Acknowledged
          </option>
          <option value="RESOLVED">
            Resolved
          </option>
        </select>

        <select
          value={severity}
          onChange={event =>
            setSeverity(event.target.value)
          }
          className="h-11 rounded-lg border border-slate-300 px-4"
        >
          <option value="ALL">
            All severities
          </option>
          <option value="CRITICAL">
            Critical
          </option>
          <option value="ERROR">
            Error
          </option>
          <option value="WARNING">
            Warning
          </option>
          <option value="INFO">
            Information
          </option>
        </select>

        <button
          type="button"
          onClick={loadErrors}
          className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </section>

      {message && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {message}
        </div>
      )}

      <section className="mt-6 space-y-4">
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">
            Loading system errors...
          </div>
        ) : errors.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />

            <h2 className="mt-4 text-lg font-bold text-emerald-900">
              No system errors found
            </h2>

            <p className="mt-2 text-sm text-emerald-800">
              No records match the selected filters.
            </p>
          </div>
        ) : (
          errors.map(item => (
            <article
              key={item.error_id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start gap-4">
                <AlertTriangle className="mt-1 h-6 w-6 shrink-0 text-amber-600" />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-950">
                      {item.error_type}
                    </h2>

                    <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">
                      {item.severity}
                    </span>

                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                      {item.status}
                    </span>
                  </div>

                  <p className="mt-3 leading-6 text-slate-700">
                    {item.message}
                  </p>

                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="font-bold text-slate-500">
                        Source
                      </dt>
                      <dd className="mt-1">
                        {item.source}
                      </dd>
                    </div>

                    <div>
                      <dt className="font-bold text-slate-500">
                        Occurrences
                      </dt>
                      <dd className="mt-1">
                        {item.occurrence_count}
                      </dd>
                    </div>

                    <div>
                      <dt className="font-bold text-slate-500">
                        Last seen
                      </dt>
                      <dd className="mt-1">
                        {new Date(
                          item.last_seen_at,
                        ).toLocaleString()}
                      </dd>
                    </div>
                  </dl>

                  {item.technical_details && (
                    <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs leading-5 text-slate-200">
                      {item.technical_details}
                    </pre>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </>
  )
}
