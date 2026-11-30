import { ConflictPriorityManager } from "../components/admin/ConflictPriorityManager";
import {
  CalendarPurposeManager,
} from '../components/admin/CalendarPurposeManager'
import {
  useCallback,
  useEffect,
  useState,
} from 'react'

import {
  AdminPageTabs,
  type AdminPageTab,
} from '../components/admin/AdminPageTabs'
import {
  PageLog,
} from '../components/admin/PageLog'

type Configuration = {
  maximum_booking_days: number
  current_month_only: number
  future_month_requires_approval: number
  allow_past_dates: number
  reason_min_length: number
  reason_max_length: number
  conflict_policy: string
  week_starts_on: string
  default_view: string
  show_cancelled: number
  default_start_time: string
  default_end_time: string
  allow_user_time_change: number
  updated_by: string | null
  updated_at: string | null
}

type ApiResponse = {
  configuration?: Configuration
  message?: string
  detail?: string
}

async function readResponse(
  response: Response,
): Promise<ApiResponse> {
  const body = await response.text()

  if (!body.trim()) {
    return {}
  }

  try {
    return JSON.parse(body) as ApiResponse
  } catch {
    return {
      detail:
        body.trim()
        || `Request failed with HTTP ${response.status}`,
    }
  }
}

export function CalendarConfigurationPage() {
  const [
    activePageTab,
    setActivePageTab,
  ] = useState<AdminPageTab>('records')

  const [
    configuration,
    setConfiguration,
  ] = useState<Configuration | null>(
    null,
  )

  const [changeReason, setChangeReason] =
    useState('')

  const [message, setMessage] =
    useState('')

  const [error, setError] =
    useState('')

  const [saving, setSaving] =
    useState(false)

  const loadConfiguration =
    useCallback(async () => {
      const response = await fetch(
        '/api/admin/completion/calendar-config',
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          data.detail
          || 'Unable to load configuration.',
        )
      }

      setConfiguration(
        data.configuration || null,
      )
    }, [])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadConfiguration().catch(
          requestError => {
            setError(
              requestError instanceof Error
                ? requestError.message
                : 'Unable to load configuration.',
            )
          },
        )
      },
      0,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadConfiguration])

  function updateField<
    Key extends keyof Configuration,
  >(
    key: Key,
    value: Configuration[Key],
  ) {
    setConfiguration(current =>
      current
        ? {
            ...current,
            [key]: value,
          }
        : current,
    )
  }

  async function saveConfiguration() {
    if (!configuration) {
      return
    }

    if (
      changeReason.trim().length
      < configuration.reason_min_length
    ) {
      setError(
        `Change reason must contain at least ${configuration.reason_min_length} characters.`,
      )

      return
    }

    if (
      changeReason.trim().length
      > configuration.reason_max_length
    ) {
      setError(
        `Change reason cannot exceed ${configuration.reason_max_length} characters.`,
      )

      return
    }

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        '/api/admin/completion/calendar-config',
        {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            maximum_booking_days:
              configuration
                .maximum_booking_days,
            current_month_only:
              Boolean(
                configuration
                  .current_month_only,
              ),
            future_month_requires_approval:
              Boolean(
                configuration
                  .future_month_requires_approval,
              ),
            allow_past_dates:
              Boolean(
                configuration
                  .allow_past_dates,
              ),
            reason_min_length:
              configuration
                .reason_min_length,
            reason_max_length:
              configuration
                .reason_max_length,
            conflict_policy:
              configuration
                .conflict_policy,
            week_starts_on:
              configuration
                .week_starts_on,
            default_view:
              configuration.default_view,
            show_cancelled:
              Boolean(
                configuration.show_cancelled,
              ),
            default_start_time:
              configuration
                .default_start_time,
            default_end_time:
              configuration
                .default_end_time,
            allow_user_time_change:
              Boolean(
                configuration
                  .allow_user_time_change,
              ),
            change_reason:
              changeReason.trim(),
          }),
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          data.detail
          || 'Unable to save configuration.',
        )
      }

      setMessage(
        data.message
        || 'Configuration saved.',
      )

      setChangeReason('')
      await loadConfiguration()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save configuration.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminPageTabs
      activeTab={activePageTab}
      onChange={setActivePageTab}
      recordsLabel="Configuration"
    >
      {activePageTab === 'page-log' ? (
        <PageLog
          pageKey="calendar-configuration"
        />
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-950">
            Calendar Configuration
          </h2>

          {configuration?.updated_at && (
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm">
              <p>
                <strong>Last updated:</strong>
                {' '}
                {configuration.updated_at}
              </p>

              <p className="mt-1">
                <strong>Updated by:</strong>
                {' '}
                {configuration.updated_by
                  || 'System'}
              </p>
            </div>
          )}

          {message && (
            <div className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
              {message}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {configuration && (
            <>
              <div className="mt-6 grid gap-5 md:grid-cols-2">
                <label>
                  <span className="text-sm font-bold">
                    Maximum booking days
                  </span>

                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={
                      configuration
                        .maximum_booking_days
                    }
                    onChange={event =>
                      updateField(
                        'maximum_booking_days',
                        Number(
                          event.target.value,
                        ),
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Conflict policy
                  </span>

                  <select
                    value={
                      configuration
                        .conflict_policy
                    }
                    onChange={event =>
                      updateField(
                        'conflict_policy',
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="BLOCK">
                      BLOCK
                    </option>
                    <option value="REQUIRE_ADMIN_APPROVAL">
                      REQUIRE ADMIN APPROVAL
                    </option>
                    <option value="ALLOW_WITH_WARNING">
                      ALLOW WITH WARNING
                    </option>
                  </select>
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Minimum reason length
                  </span>

                  <input
                    type="number"
                    min="3"
                    max="100"
                    value={
                      configuration
                        .reason_min_length
                    }
                    onChange={event =>
                      updateField(
                        'reason_min_length',
                        Number(
                          event.target.value,
                        ),
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Maximum reason length
                  </span>

                  <input
                    type="number"
                    min="50"
                    max="2000"
                    value={
                      configuration
                        .reason_max_length
                    }
                    onChange={event =>
                      updateField(
                        'reason_max_length',
                        Number(
                          event.target.value,
                        ),
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Default User start time
                  </span>

                  <input
                    type="time"
                    value={
                      configuration
                        .default_start_time
                    }
                    onChange={event =>
                      updateField(
                        'default_start_time',
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Default User end time
                  </span>

                  <input
                    type="time"
                    value={
                      configuration
                        .default_end_time
                    }
                    onChange={event =>
                      updateField(
                        'default_end_time',
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>
              </div>

              <div className="mt-6 grid gap-3 md:grid-cols-2">
                {[
                  [
                    'current_month_only',
                    'Current-month booking only',
                  ],
                  [
                    'future_month_requires_approval',
                    'Future month requires approval',
                  ],
                  [
                    'allow_past_dates',
                    'Allow past dates',
                  ],
                  [
                    'show_cancelled',
                    'Show cancelled bookings',
                  ],
                  [
                    'allow_user_time_change',
                    'Allow User schedule-time changes',
                  ],
                ].map(
                  ([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-3"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(
                          configuration[
                            key as keyof Configuration
                          ],
                        )}
                        onChange={event =>
                          updateField(
                            key as keyof Configuration,
                            (
                              event.target.checked
                                ? 1
                                : 0
                            ) as never,
                          )
                        }
                      />

                      {label}
                    </label>
                  ),
                )}
              </div>

              <label className="mt-6 block">
                <span className="text-sm font-bold">
                  Change reason
                </span>

                <textarea
                  rows={4}
                  value={changeReason}
                  onChange={event =>
                    setChangeReason(
                      event.target.value,
                    )
                  }
                  maxLength={
                    configuration
                      .reason_max_length
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                  placeholder="Explain why the shared Calendar policy is being changed"
                />

                <p className="mt-1 text-xs text-slate-500">
                  {changeReason.length}
                  {' / '}
                  {
                    configuration
                      .reason_max_length
                  }
                </p>
              </label>

              <button
                type="button"
                disabled={
                  saving
                  || changeReason.trim().length
                    < configuration
                      .reason_min_length
                }
                onClick={saveConfiguration}
                className="mt-6 h-11 rounded-lg bg-blue-700 px-6 font-bold text-white disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : 'Save Configuration'}
              </button>

              <p className="mt-4 text-sm text-amber-700">
                Admin configures policy only.
                Admin cannot auto-schedule or run
                VMs.
              </p>

              <CalendarPurposeManager />
              {activePageTab === "records" && <ConflictPriorityManager />}
    </>
          )}
        </section>
      )}
    </AdminPageTabs>
  )
}
