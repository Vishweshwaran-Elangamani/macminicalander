import {
  AlertTriangle,
  CheckCircle2,
  Power,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

type Prerequisite = {
  key: string
  label: string
  passed: boolean
  details: string
}

type Controller = {
  enabled: boolean
  monitoringEnabled: boolean
  notificationsEnabled: boolean
  terminalWarningsEnabled: boolean
  provisioningEnabled: boolean
  automaticDeletionEnabled: boolean
  enforcementMode: string
  firstActivationAt: string | null
  lastEnabledAt: string | null
  lastDisabledAt: string | null
  updatedAt: string | null
}

type ControlResponse = {
  controller: Controller
  prerequisites: Prerequisite[]
  activationAllowed: boolean
  detail?: string | {
    message?: string
  }
}

type ActionResponse = {
  message?: string
  detail?: string | {
    message?: string
  }
}

async function readResponse<T>(
  response: Response,
): Promise<T> {
  const text = await response.text()

  if (!text.trim()) {
    return {} as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    return {
      detail: text,
    } as T
  }
}

function errorMessage(
  data: ActionResponse,
  fallback: string,
) {
  if (typeof data.detail === 'string') {
    return data.detail
  }

  if (
    data.detail &&
    typeof data.detail === 'object'
  ) {
    return data.detail.message || fallback
  }

  return fallback
}

function StateCard({
  label,
  enabled,
}: {
  label: string
  enabled: boolean
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-slate-500">
        {label}
      </p>

      <p
        className={[
          'mt-2 text-xl font-bold',
          enabled
            ? 'text-emerald-700'
            : 'text-slate-700',
        ].join(' ')}
      >
        {enabled ? 'ON' : 'OFF'}
      </p>
    </article>
  )
}

export function SystemControlPage() {
  const [data, setData] =
    useState<ControlResponse | null>(null)

  const [loading, setLoading] =
    useState(true)

  const [submitting, setSubmitting] =
    useState(false)

  const [dialog, setDialog] =
    useState<'enable' | 'disable' | 'mode' | null>(
      null,
    )

  const [reason, setReason] =
    useState('')

  const [mode, setMode] =
    useState('MONITOR_ONLY')

  const [error, setError] =
    useState('')

  const [success, setSuccess] =
    useState('')

  const loadControl = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(
        '/api/superadmin/system-control',
        {
          credentials: 'include',
        },
      )

      const result =
        await readResponse<ControlResponse>(
          response,
        )

      if (!response.ok) {
        throw new Error(
          errorMessage(
            result,
            'Unable to load System Control.',
          ),
        )
      }

      setData(result)
      setMode(
        result.controller.enforcementMode === 'OFF'
          ? 'MONITOR_ONLY'
          : result.controller.enforcementMode,
      )
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load System Control.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadControl()
      },
      0,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadControl])

  function closeDialog() {
    setDialog(null)
    setReason('')
  }

  async function performAction() {
    if (!dialog) {
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')

    try {
      let endpoint = ''
      let body: Record<string, string> = {
        reason: reason.trim(),
      }

      if (dialog === 'enable') {
        endpoint =
          '/api/superadmin/system-control/enable'

        body = {
          ...body,
          enforcement_mode: mode,
        }
      }

      if (dialog === 'disable') {
        endpoint =
          '/api/superadmin/system-control/disable'
      }

      if (dialog === 'mode') {
        endpoint =
          '/api/superadmin/system-control/enforcement-mode'

        body = {
          ...body,
          enforcement_mode: mode,
        }
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      const result =
        await readResponse<ActionResponse>(
          response,
        )

      if (!response.ok) {
        throw new Error(
          errorMessage(
            result,
            'Unable to update System Control.',
          ),
        )
      }

      setSuccess(
        result.message ||
          'System Control updated.',
      )

      closeDialog()
      await loadControl()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update System Control.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        Loading System Control...
      </section>
    )
  }

  if (!data) {
    return (
      <section className="rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />

          <div>
            <h2 className="font-bold text-red-900">
              System Control unavailable
            </h2>

            <p className="mt-2 text-sm text-red-800">
              {error || 'Unable to load System Control.'}
            </p>

            <button
              type="button"
              onClick={loadControl}
              className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white"
            >
              Retry
            </button>
          </div>
        </div>
      </section>
    )
  }

  const controller = data.controller

  return (
    <>
      {error && (
        <div className="mb-5 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <XCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="mb-5 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {success}
        </div>
      )}

      <section
        className={[
          'rounded-xl border p-6 shadow-sm',
          controller.enabled
            ? 'border-emerald-200 bg-emerald-50'
            : 'border-amber-200 bg-amber-50',
        ].join(' ')}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-4">
            <div
              className={[
                'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
                controller.enabled
                  ? 'bg-emerald-700 text-white'
                  : 'bg-amber-700 text-white',
              ].join(' ')}
            >
              <Power className="h-6 w-6" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Fabric Controller
              </p>

              <h2 className="mt-1 text-2xl font-bold text-slate-950">
                {controller.enabled
                  ? 'Controller is ON'
                  : 'Controller is OFF'}
              </h2>

              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">
                {controller.enabled
                  ? 'System-level detection is active according to the selected enforcement mode.'
                  : 'No VM scanning, restriction, system notification, terminal warning, stopping, or deletion is running.'}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadControl}
              className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>

            {controller.enabled ? (
              <button
                type="button"
                onClick={() =>
                  setDialog('disable')
                }
                className="h-10 rounded-lg bg-red-700 px-5 text-sm font-bold text-white hover:bg-red-800"
              >
                Turn OFF
              </button>
            ) : (
              <button
                type="button"
                disabled={!data.activationAllowed}
                onClick={() =>
                  setDialog('enable')
                }
                className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Turn ON
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StateCard
          label="Monitoring"
          enabled={
            controller.monitoringEnabled
          }
        />

        <StateCard
          label="Native Notifications"
          enabled={
            controller.notificationsEnabled
          }
        />

        <StateCard
          label="Terminal Warnings"
          enabled={
            controller.terminalWarningsEnabled
          }
        />

        <StateCard
          label="Provisioning"
          enabled={
            controller.provisioningEnabled
          }
        />

        <StateCard
          label="Automatic Deletion"
          enabled={
            controller.automaticDeletionEnabled
          }
        />

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            Enforcement Mode
          </p>

          <p className="mt-2 text-lg font-bold text-slate-800">
            {controller.enforcementMode}
          </p>

          <button
            type="button"
            disabled={!controller.enabled}
            onClick={() => setDialog('mode')}
            className="mt-3 text-sm font-bold text-blue-700 disabled:text-slate-400"
          >
            Change mode
          </button>
        </article>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-5">
          <h2 className="text-lg font-bold text-slate-950">
            Activation prerequisites
          </h2>

          <p className="mt-2 text-sm text-slate-600">
            The controller cannot be enabled until
            every prerequisite passes.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {data.prerequisites.map(check => (
            <div
              key={check.key}
              className="flex items-start gap-4 p-5"
            >
              {check.passed ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}

              <div>
                <p className="font-bold text-slate-900">
                  {check.label}
                </p>

                <p className="mt-1 text-sm text-slate-600">
                  {check.details}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {!data.activationAllowed && (
        <section className="mt-6 flex gap-4 rounded-xl border border-blue-200 bg-blue-50 p-5 text-blue-950">
          <ShieldAlert className="h-6 w-6 shrink-0" />

          <div>
            <h2 className="font-bold">
              Development safety lock active
            </h2>

            <p className="mt-2 text-sm leading-6">
              Controller activation is intentionally
              blocked. Existing teams and VMs remain
              unaffected while the booking system,
              templates, System Agent, and legacy VM
              classification are incomplete.
            </p>
          </div>
        </section>
      )}

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <section className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {dialog === 'enable' &&
                    'Enable Fabric Controller'}
                  {dialog === 'disable' &&
                    'Disable Fabric Controller'}
                  {dialog === 'mode' &&
                    'Change Enforcement Mode'}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeDialog}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {(dialog === 'enable' ||
                dialog === 'mode') && (
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Enforcement mode
                  </span>

                  <select
                    value={mode}
                    onChange={event =>
                      setMode(event.target.value)
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="MONITOR_ONLY">
                      Monitor Only
                    </option>
                    <option value="NOTIFY_ONLY">
                      Notify Only
                    </option>
                    <option value="WARN_AND_STOP">
                      Warn and Stop
                    </option>
                    <option value="STRICT">
                      Strict
                    </option>
                  </select>
                </label>
              )}

              <label className="mt-5 block">
                <span className="text-sm font-bold text-slate-700">
                  Reason
                </span>

                <textarea
                  rows={4}
                  value={reason}
                  onChange={event =>
                    setReason(event.target.value)
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                  placeholder="Enter the reason for this change"
                />
              </label>

              <button
                type="button"
                disabled={
                  submitting ||
                  reason.trim().length <
                    (dialog === 'enable' ? 10 : 5)
                }
                onClick={performAction}
                className={[
                  'mt-5 h-11 w-full rounded-lg font-bold text-white disabled:opacity-50',
                  dialog === 'disable'
                    ? 'bg-red-700'
                    : 'bg-blue-700',
                ].join(' ')}
              >
                {submitting
                  ? 'Processing...'
                  : 'Confirm'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
