import {
  Ban,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useState,
} from 'react'

type Purpose = {
  purposeId: string
  name: string
  description: string | null
  status: string
  createdByEmail: string
  createdAt: string
  updatedByEmail: string | null
  updatedAt: string
}

type ApiResponse = {
  purposes?: Purpose[]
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
      detail: body,
    }
  }
}

export function CalendarPurposeManager() {
  const [purposes, setPurposes] =
    useState<Purpose[]>([])

  const [selected, setSelected] =
    useState<Purpose | null>(null)

  const [dialog, setDialog] =
    useState<
      | 'create'
      | 'edit'
      | 'disable'
      | 'reactivate'
      | 'delete'
      | null
    >(null)

  const [name, setName] =
    useState('')

  const [description, setDescription] =
    useState('')

  const [reason, setReason] =
    useState('')

  const [message, setMessage] =
    useState('')

  const loadPurposes =
    useCallback(async () => {
      const response = await fetch(
        (
          '/api/admin/calendar-purposes'
          + '?include_inactive=true'
        ),
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        setMessage(
          data.detail
          || 'Unable to load Purposes.',
        )

        return
      }

      setPurposes(
        data.purposes || [],
      )
    }, [])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadPurposes()
      },
      0,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadPurposes])

  function openDialog(
    action:
      | 'create'
      | 'edit'
      | 'disable'
      | 'reactivate'
      | 'delete',
    purpose: Purpose | null = null,
  ) {
    setDialog(action)
    setSelected(purpose)
    setName(purpose?.name || '')
    setDescription(
      purpose?.description || '',
    )
    setReason('')
    setMessage('')
  }

  async function submit() {
    let endpoint =
      '/api/admin/calendar-purposes'

    let method = 'POST'

    let body: {
      name?: string
      description?: string | null
      reason: string
    }

    if (dialog === 'create') {
      body = {
        name: name.trim(),
        description:
          description.trim() || null,
        reason: reason.trim(),
      }
    } else if (
      dialog === 'edit'
      && selected
    ) {
      endpoint +=
        `/${selected.purposeId}`

      method = 'PUT'

      body = {
        name: name.trim(),
        description:
          description.trim() || null,
        reason: reason.trim(),
      }
    } else if (
      selected
      && dialog
    ) {
      endpoint += (
        `/${selected.purposeId}`
        + `/${dialog}`
      )

      body = {
        reason: reason.trim(),
      }
    } else {
      return
    }

    const response = await fetch(
      endpoint,
      {
        method,
        credentials: 'include',
        headers: {
          'Content-Type':
            'application/json',
        },
        body: JSON.stringify(body),
      },
    )

    const data =
      await readResponse(response)

    if (!response.ok) {
      setMessage(
        data.detail
        || 'Unable to update Purpose.',
      )

      return
    }

    setMessage(
      data.message
      || 'Purpose updated.',
    )

    setDialog(null)
    setSelected(null)

    await loadPurposes()
  }

  return (
    <>
      <section className="mt-8 overflow-hidden rounded-xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 p-5">
          <div>
            <h3 className="font-bold text-slate-950">
              Purpose Management
            </h3>

            <p className="mt-1 text-sm text-slate-600">
              Shared booking purposes available
              to all Admin accounts.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              openDialog('create')
            }
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Add Purpose
          </button>
        </div>

        {message && (
          <div className="m-4 rounded-lg bg-blue-50 p-3 text-sm">
            {message}
          </div>
        )}

        <div className="divide-y divide-slate-200">
          {purposes.map(purpose => (
            <div
              key={purpose.purposeId}
              className="flex items-center justify-between gap-4 p-4"
            >
              <div>
                <p className="font-bold">
                  {purpose.name}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {purpose.description
                    || 'No description'}
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Last changed by:
                  {' '}
                  {purpose.updatedByEmail
                    || purpose.createdByEmail}
                </p>

                <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">
                  {purpose.status}
                </span>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  title="Edit Purpose"
                  onClick={() =>
                    openDialog(
                      'edit',
                      purpose,
                    )
                  }
                >
                  <Edit3 className="h-4 w-4" />
                </button>

                {purpose.status
                  === 'ACTIVE' ? (
                  <button
                    type="button"
                    title="Disable Purpose"
                    onClick={() =>
                      openDialog(
                        'disable',
                        purpose,
                      )
                    }
                  >
                    <Ban className="h-4 w-4" />
                  </button>
                ) : purpose.status
                    === 'DISABLED' ? (
                  <button
                    type="button"
                    title="Reactivate Purpose"
                    onClick={() =>
                      openDialog(
                        'reactivate',
                        purpose,
                      )
                    }
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                ) : null}

                <button
                  type="button"
                  title="Delete Purpose"
                  onClick={() =>
                    openDialog(
                      'delete',
                      purpose,
                    )
                  }
                  className="text-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <section className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex justify-between">
              <h3 className="text-xl font-bold">
                {dialog.toUpperCase()}
                {' '}
                PURPOSE
              </h3>

              <button
                type="button"
                onClick={() =>
                  setDialog(null)
                }
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(
              dialog === 'create'
              || dialog === 'edit'
            ) && (
              <>
                <input
                  value={name}
                  onChange={event =>
                    setName(
                      event.target.value,
                    )
                  }
                  placeholder="Purpose name"
                  className="mt-5 h-11 w-full rounded-lg border border-slate-300 px-4"
                />

                <textarea
                  rows={3}
                  value={description}
                  onChange={event =>
                    setDescription(
                      event.target.value,
                    )
                  }
                  placeholder="Purpose description"
                  className="mt-3 w-full rounded-lg border border-slate-300 p-4"
                />
              </>
            )}

            <textarea
              rows={4}
              value={reason}
              onChange={event =>
                setReason(
                  event.target.value,
                )
              }
              placeholder="Mandatory change reason"
              className="mt-3 w-full rounded-lg border border-slate-300 p-4"
            />

            <button
              type="button"
              onClick={submit}
              disabled={
                reason.trim().length < 5
                || (
                  (
                    dialog === 'create'
                    || dialog === 'edit'
                  )
                  && name.trim().length < 2
                )
              }
              className="mt-5 h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:opacity-50"
            >
              Confirm
            </button>
          </section>
        </div>
      )}
    </>
  )
}
