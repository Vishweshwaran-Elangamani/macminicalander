import {
  Ban,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

type AdminRecord = {
  userId: string
  email: string
  fullName: string
  role: 'ADMIN'
  practice: string
  status: 'ACTIVE' | 'DISABLED' | 'DELETED'
  mustChangePassword: boolean
  createdAt: string
  updatedAt: string
}

type AdminListResponse = {
  admins: AdminRecord[]
}

type ApiResponse = {
  message?: string
  detail?: string | string[]
  temporaryPassword?: string
  temporaryPasswordEmailSent?: boolean
  warning?: string
}

type AdminManagementPageProps = {
  onChanged?: () => void
}

type DialogMode =
  | 'create'
  | 'edit'
  | 'disable'
  | 'reactivate'
  | 'delete'
  | 'reset'
  | null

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
      detail:
        text ||
        `Request failed with HTTP ${response.status}`,
    } as T
  }
}

function apiError(
  response: ApiResponse,
  fallback: string,
) {
  if (Array.isArray(response.detail)) {
    return response.detail.join(' ')
  }

  return response.detail || fallback
}

function StatusBadge({
  status,
}: {
  status: AdminRecord['status']
}) {
  const styles = {
    ACTIVE:
      'bg-emerald-100 text-emerald-800',
    DISABLED:
      'bg-amber-100 text-amber-800',
    DELETED:
      'bg-red-100 text-red-800',
  }

  return (
    <span
      className={[
        'inline-flex rounded-full px-2.5 py-1 text-xs font-bold',
        styles[status],
      ].join(' ')}
    >
      {status}
    </span>
  )
}

export function AdminManagementPage({
  onChanged,
}: AdminManagementPageProps) {
  const [admins, setAdmins] =
    useState<AdminRecord[]>([])

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] =
    useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [dialog, setDialog] =
    useState<DialogMode>(null)

  const [selected, setSelected] =
    useState<AdminRecord | null>(null)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [reason, setReason] = useState('')

  const [
    temporaryPassword,
    setTemporaryPassword,
  ] = useState('')

  const [
    emailDeliveryStatus,
    setEmailDeliveryStatus,
  ] = useState('')

  const loadAdmins = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const query = new URLSearchParams({
        search,
        status,
      })

      const response = await fetch(
        `/api/superadmin/admins?${query}`,
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse<
          AdminListResponse & ApiResponse
        >(response)

      if (!response.ok) {
        throw new Error(
          apiError(
            data,
            'Unable to load Admin accounts.',
          ),
        )
      }

      setAdmins(data.admins || [])
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load Admin accounts.',
      )
    } finally {
      setLoading(false)
    }
  }, [search, status])

  useEffect(() => {
    const timer = window.setTimeout(
      loadAdmins,
      250,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadAdmins])

  function closeDialog() {
    setDialog(null)
    setSelected(null)
    setFullName('')
    setEmail('')
    setReason('')
    setTemporaryPassword('')
    setEmailDeliveryStatus('')
  }

  function openCreate() {
    closeDialog()
    setDialog('create')
  }

  function openEdit(admin: AdminRecord) {
    closeDialog()
    setSelected(admin)
    setFullName(admin.fullName)
    setEmail(admin.email)
    setDialog('edit')
  }

  function openAction(
    mode: Exclude<
      DialogMode,
      'create' | 'edit' | null
    >,
    admin: AdminRecord,
  ) {
    closeDialog()
    setSelected(admin)
    setDialog(mode)
  }

  async function createAdmin(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        '/api/superadmin/admins',
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
          }),
        },
      )

      const data =
        await readResponse<ApiResponse>(response)

      if (!response.ok) {
        throw new Error(
          apiError(
            data,
            'Unable to create Admin.',
          ),
        )
      }

      setSuccess(
        data.message ||
          'Admin created successfully.',
      )

      setTemporaryPassword(
        data.temporaryPassword || '',
      )

      setEmailDeliveryStatus(
        data.warning ||
          (
            data.temporaryPasswordEmailSent
              ? 'Email submitted. The temporary password is also shown once.'
              : 'Email delivery failed. Share the temporary password securely.'
          ),
      )

      await loadAdmins()
      onChanged?.()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to create Admin.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function updateAdmin(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!selected) {
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        `/api/superadmin/admins/${selected.userId}`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
          }),
        },
      )

      const data =
        await readResponse<ApiResponse>(response)

      if (!response.ok) {
        throw new Error(
          apiError(
            data,
            'Unable to update Admin.',
          ),
        )
      }

      setSuccess(
        data.message ||
          'Admin updated successfully.',
      )

      closeDialog()
      await loadAdmins()
      onChanged?.()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update Admin.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function performAction() {
    if (!selected || !dialog) {
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')

    const endpointMap = {
      disable: 'disable',
      reactivate: 'reactivate',
      delete: '',
      reset: 'reset-password',
    }

    try {
      const suffix =
        endpointMap[
          dialog as keyof typeof endpointMap
        ]

      const url = suffix
        ? `/api/superadmin/admins/${selected.userId}/${suffix}`
        : `/api/superadmin/admins/${selected.userId}`

      const method =
        dialog === 'delete'
          ? 'DELETE'
          : 'POST'

      const requestBody =
        dialog === 'reset'
          ? undefined
          : JSON.stringify({
              reason: reason.trim(),
            })

      const response = await fetch(url, {
        method,
        credentials: 'include',
        headers: requestBody
          ? {
              'Content-Type':
                'application/json',
            }
          : undefined,
        body: requestBody,
      })

      const data =
        await readResponse<ApiResponse>(response)

      if (!response.ok) {
        throw new Error(
          apiError(
            data,
            `Unable to ${dialog} Admin.`,
          ),
        )
      }

      setSuccess(
        data.message ||
          'Admin action completed.',
      )

      if (dialog === 'reset') {
        if (data.temporaryPasswordEmailSent) {
          setEmailDeliveryStatus(
            'Temporary password emailed successfully.',
          )
        } else {
          setTemporaryPassword(
            data.temporaryPassword || '',
          )

          setEmailDeliveryStatus(
            data.warning ||
              'Share this temporary password securely.',
          )
        }
      } else {
        closeDialog()
      }

      await loadAdmins()
      onChanged?.()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to complete Admin action.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function copyPassword() {
    if (!temporaryPassword) {
      return
    }

    await navigator.clipboard.writeText(
      temporaryPassword,
    )

    setEmailDeliveryStatus(
      'Temporary password copied. It will not be shown again after closing this dialog.',
    )
  }

  const activeCount = admins.filter(
    admin => admin.status === 'ACTIVE',
  ).length

  const disabledCount = admins.filter(
    admin => admin.status === 'DISABLED',
  ).length

  return (
    <>
      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            Total Admins
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-950">
            {admins.length}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            Active
          </p>

          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {activeCount}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            Disabled
          </p>

          <p className="mt-2 text-3xl font-bold text-amber-700">
            {disabledCount}
          </p>
        </article>
      </section>

      <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

              <input
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
                className="h-11 w-full rounded-lg border border-slate-300 pl-10 pr-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                placeholder="Search by name or email"
              />
            </div>

            <select
              value={status}
              onChange={event =>
                setStatus(event.target.value)
              }
              className="h-11 rounded-lg border border-slate-300 px-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
            >
              <option value="ALL">
                All statuses
              </option>
              <option value="ACTIVE">
                Active
              </option>
              <option value="DISABLED">
                Disabled
              </option>
              <option value="DELETED">
                Deleted
              </option>
            </select>

            <button
              type="button"
              onClick={loadAdmins}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800"
          >
            <Plus className="h-5 w-5" />
            Create Admin
          </button>
        </div>

        {error && (
          <div className="m-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="m-5 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            {success}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">
                  Admin
                </th>
                <th className="px-5 py-3">
                  Practice
                </th>
                <th className="px-5 py-3">
                  Status
                </th>
                <th className="px-5 py-3">
                  Password
                </th>
                <th className="px-5 py-3">
                  Created
                </th>
                <th className="px-5 py-3 text-right">
                  Actions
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
                    Loading Admin accounts...
                  </td>
                </tr>
              ) : admins.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center"
                  >
                    <UserCog className="mx-auto h-10 w-10 text-slate-300" />

                    <p className="mt-3 font-bold text-slate-700">
                      No Admin accounts found
                    </p>

                    <p className="mt-1 text-sm text-slate-500">
                      Create the first Admin account.
                    </p>
                  </td>
                </tr>
              ) : (
                admins.map(admin => (
                  <tr
                    key={admin.userId}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">
                        {admin.fullName}
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        {admin.email}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {admin.practice}
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge
                        status={admin.status}
                      />
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {admin.mustChangePassword
                        ? 'Change required'
                        : 'Updated'}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {new Date(
                        admin.createdAt,
                      ).toLocaleString()}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        {admin.status !==
                          'DELETED' && (
                          <button
                            type="button"
                            onClick={() =>
                              openEdit(admin)
                            }
                            className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                            title="Edit Admin"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        )}

                        {admin.status ===
                          'ACTIVE' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openAction(
                                  'reset',
                                  admin,
                                )
                              }
                              className="rounded-lg p-2 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                              title="Reset password"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                openAction(
                                  'disable',
                                  admin,
                                )
                              }
                              className="rounded-lg p-2 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                              title="Disable Admin"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        {admin.status ===
                          'DISABLED' && (
                          <button
                            type="button"
                            onClick={() =>
                              openAction(
                                'reactivate',
                                admin,
                              )
                            }
                            className="rounded-lg p-2 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                            title="Reactivate Admin"
                          >
                            <ShieldCheck className="h-4 w-4" />
                          </button>
                        )}

                        {admin.status !==
                          'DELETED' && (
                          <button
                            type="button"
                            onClick={() =>
                              openAction(
                                'delete',
                                admin,
                              )
                            }
                            className="rounded-lg p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"
                            title="Delete Admin"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-slate-950">
                  {dialog === 'create' &&
                    'Create Admin'}
                  {dialog === 'edit' &&
                    'Edit Admin'}
                  {dialog === 'disable' &&
                    'Disable Admin'}
                  {dialog === 'reactivate' &&
                    'Reactivate Admin'}
                  {dialog === 'delete' &&
                    'Delete Admin'}
                  {dialog === 'reset' &&
                    'Reset Admin Password'}
                </h2>

                {selected && (
                  <p className="mt-1 text-sm text-slate-500">
                    {selected.fullName}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={closeDialog}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              {(dialog === 'create' ||
                dialog === 'edit') && (
                <form
                  onSubmit={
                    dialog === 'create'
                      ? createAdmin
                      : updateAdmin
                  }
                  className="space-y-5"
                >
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Full name
                    </span>

                    <input
                      required
                      value={fullName}
                      onChange={event =>
                        setFullName(
                          event.target.value,
                        )
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Email
                    </span>

                    <input
                      required
                      type="email"
                      value={email}
                      onChange={event =>
                        setEmail(
                          event.target.value,
                        )
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    />
                  </label>

                  <div className="rounded-lg bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                    Practice is automatically assigned
                    as <strong>ADMIN</strong>.
                  </div>

                  <button
                    disabled={submitting}
                    className="h-11 w-full rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {submitting
                      ? 'Saving...'
                      : dialog === 'create'
                        ? 'Create Admin'
                        : 'Save Changes'}
                  </button>
                </form>
              )}

              {[
                'disable',
                'reactivate',
                'delete',
              ].includes(dialog) && (
                <div>
                  <p className="text-sm leading-6 text-slate-600">
                    Enter the reason for this action.
                    This reason will be stored in the
                    Superadmin audit log.
                  </p>

                  <label className="mt-5 block">
                    <span className="text-sm font-bold text-slate-700">
                      Reason
                    </span>

                    <textarea
                      required
                      rows={4}
                      value={reason}
                      onChange={event =>
                        setReason(
                          event.target.value,
                        )
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 p-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={
                      submitting ||
                      reason.trim().length < 3
                    }
                    onClick={performAction}
                    className={[
                      'mt-5 h-11 w-full rounded-lg px-5 font-bold text-white disabled:opacity-50',
                      dialog === 'delete'
                        ? 'bg-red-700 hover:bg-red-800'
                        : 'bg-blue-700 hover:bg-blue-800',
                    ].join(' ')}
                  >
                    {submitting
                      ? 'Processing...'
                      : 'Confirm Action'}
                  </button>
                </div>
              )}

              {dialog === 'reset' && (
                <div>
                  <p className="text-sm leading-6 text-slate-600">
                    Resetting the password revokes all
                    active sessions and requires the
                    Admin to change the temporary
                    password after signing in.
                  </p>

                  {!temporaryPassword && (
                    <button
                      type="button"
                      onClick={performAction}
                      disabled={submitting}
                      className="mt-5 h-11 w-full rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      {submitting
                        ? 'Resetting...'
                        : 'Reset Password'}
                    </button>
                  )}
                </div>
              )}

              {emailDeliveryStatus && (
                <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                  {emailDeliveryStatus}
                </div>
              )}

              {temporaryPassword && (
                <div className="mt-5">
                  <p className="text-sm font-bold text-slate-700">
                    Temporary password
                  </p>

                  <div className="mt-2 flex gap-2">
                    <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-slate-950 px-4 py-3 text-sm text-white">
                      {temporaryPassword}
                    </code>

                    <button
                      type="button"
                      onClick={copyPassword}
                      className="rounded-lg border border-slate-300 px-4 text-slate-700 hover:bg-slate-50"
                      title="Copy temporary password"
                    >
                      <Copy className="h-5 w-5" />
                    </button>
                  </div>

                  <p className="mt-2 text-xs leading-5 text-red-700">
                    This password is displayed only
                    once. Close this dialog only after
                    securely delivering it.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
