import {
  AdminPageTabs,
  type AdminPageTab,
} from '../components/admin/AdminPageTabs'
import {
  PageLog,
} from '../components/admin/PageLog'
import {
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  Layers3,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useState,
} from 'react'

type Practice = {
  practice_id: string
  name: string
  status: string
}

type Stream = {
  streamId: string
  practiceId: string
  practiceName: string
  name: string
  description: string | null
  maximumVms: number
  enabledVmCount: number
  activeBookingCount: number
  status: string
  createdAt: string
  updatedAt: string
}

type ApiResponse = {
  message?: string
  detail?:
    | string
    | string[]
    | {
        message?: string
      }
  practices?: Practice[]
  streams?: Stream[]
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

function getError(
  response: ApiResponse,
  fallback: string,
) {
  if (Array.isArray(response.detail)) {
    return response.detail.join(' ')
  }

  if (
    response.detail
    && typeof response.detail === 'object'
  ) {
    return (
      response.detail.message
      || fallback
    )
  }

  return response.detail || fallback
}

export function AdminStreamsPage() {
  const [
    activePageTab,
    setActivePageTab,
  ] = useState<AdminPageTab>('records')

  const [practices, setPractices] =
    useState<Practice[]>([])

  const [streams, setStreams] =
    useState<Stream[]>([])

  const [selectedStream, setSelectedStream] =
    useState<Stream | null>(null)

  const [dialog, setDialog] =
    useState<
      'create'
      | 'details'
      | 'edit'
      | 'disable'
      | 'reactivate'
      | null
    >(null)

  const [practiceId, setPracticeId] =
    useState('')

  const [name, setName] =
    useState('')

  const [description, setDescription] =
    useState('')

  const [maximumVms, setMaximumVms] =
    useState('10')

  const [reason, setReason] =
    useState('')

  const [loading, setLoading] =
    useState(true)

  // Bookings counted from the live calendar, so the Streams page reflects new
  // bookings even when the Streams API count is stale.
  const [liveBookings, setLiveBookings] =
    useState<Record<string, number>>({})

  // Set when the admin arrives from a Practice on the Practices page.
  const [practiceFilter, setPracticeFilter] =
    useState<string>(() => {
      try {
        const saved = sessionStorage.getItem('fabric-control-streams-practice') || ''
        sessionStorage.removeItem('fabric-control-streams-practice')
        return saved
      } catch {
        return ''
      }
    })

  const [submitting, setSubmitting] =
    useState(false)

  const [error, setError] =
    useState('')

  const [success, setSuccess] =
    useState('')

  const loadData = useCallback(async (silent: boolean | unknown = false) => {
    const quiet = silent === true

    if (!quiet) {
      setLoading(true)
      setError('')
    }

    try {
      const [
        practicesResponse,
        streamsResponse,
      ] = await Promise.all([
        fetch('/api/admin/practices', {
          credentials: 'include',
        }),
        fetch('/api/admin/streams', {
          credentials: 'include',
        }),
      ])

      const practicesData =
        await readResponse(
          practicesResponse,
        )

      const streamsData =
        await readResponse(
          streamsResponse,
        )

      if (!practicesResponse.ok) {
        throw new Error(
          getError(
            practicesData,
            'Unable to load Practices.',
          ),
        )
      }

      if (!streamsResponse.ok) {
        throw new Error(
          getError(
            streamsData,
            'Unable to load Streams.',
          ),
        )
      }

      setPractices(
        (practicesData.practices || [])
          .filter(
            practice =>
              practice.status === 'ACTIVE'
              && practice.name.toUpperCase()
                !== 'ADMIN',
          ),
      )

      setStreams(
        streamsData.streams || [],
      )

      try {
        const today = new Date()
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
        const counts: Record<string, number> = {}
        const seen = new Set<string>()

        for (let step = 0; step < 3; step += 1) {
          const when = new Date(today.getFullYear(), today.getMonth() + step, 1)
          const calendarResponse = await fetch(
            `/api/admin/full-calendar?year=${when.getFullYear()}&month=${when.getMonth() + 1}`,
            { credentials: 'include' },
          )

          if (!calendarResponse.ok) continue

          const calendar = await calendarResponse.json() as {
            bookings?: Array<{
              bookingId?: string
              status?: string
              endDate?: string
              stream?: { streamId?: string }
            }>
          }

          for (const booking of calendar.bookings || []) {
            const streamKey = booking.stream?.streamId
            if (
              !streamKey ||
              (booking.bookingId && seen.has(booking.bookingId)) ||
              ['REMOVED_OPEN', 'CANCELLED', 'REJECTED'].includes(String(booking.status)) ||
              String(booking.endDate || '') < todayKey
            ) {
              continue
            }

            if (booking.bookingId) seen.add(booking.bookingId)
            counts[streamKey] = (counts[streamKey] || 0) + 1
          }
        }

        setLiveBookings(counts)
      } catch {
        /* the Streams API count is still shown when the calendar is unavailable */
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load Streams.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadData()
      },
      0,
    )

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadData])

  // Keep booking counts current without a manual refresh.
  useEffect(() => {
    const refresh = () => void loadData(true)
    const channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('macmini-calendar-updates')
        : null

    window.addEventListener('macmini:calendar-updated', refresh)
    window.addEventListener('focus', refresh)
    channel?.addEventListener('message', refresh)
    const timer = window.setInterval(refresh, 30000)

    return () => {
      window.removeEventListener('macmini:calendar-updated', refresh)
      window.removeEventListener('focus', refresh)
      channel?.removeEventListener('message', refresh)
      channel?.close()
      window.clearInterval(timer)
    }
  }, [loadData])

  const shownStreams = practiceFilter
    ? streams.filter(item => item.practiceId === practiceFilter)
    : streams

  function bookingCountOf(item: Stream) {
    return Math.max(item.activeBookingCount || 0, liveBookings[item.streamId] || 0)
  }

  function resetForm() {
    setPracticeId('')
    setName('')
    setDescription('')
    setMaximumVms('10')
    setReason('')
  }

  function closeDialog() {
    setDialog(null)
    setSelectedStream(null)
    resetForm()
  }

  function openCreate() {
    resetForm()
    setSelectedStream(null)
    setDialog('create')
  }

  function openDetails(stream: Stream) {
    setSelectedStream(stream)
    setDialog('details')
  }

  function openEdit(stream: Stream) {
    setSelectedStream(stream)
    setPracticeId(stream.practiceId)
    setName(stream.name)
    setDescription(
      stream.description || '',
    )
    setMaximumVms(
      String(stream.maximumVms),
    )
    setDialog('edit')
  }

  function openStatus(
    stream: Stream,
  ) {
    setSelectedStream(stream)
    setReason('')

    setDialog(
      stream.status === 'ACTIVE'
        ? 'disable'
        : 'reactivate',
    )
  }

  async function saveStream(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setSubmitting(true)
    setError('')
    setSuccess('')

    try {
      const editing =
        dialog === 'edit'
        && selectedStream

      const endpoint = editing
        ? (
            '/api/admin/streams/'
            + selectedStream.streamId
          )
        : '/api/admin/fabric-vms/fabrics'

      const response = await fetch(
        endpoint,
        {
          method: editing
            ? 'PUT'
            : 'POST',
          credentials: 'include',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify(
            editing
              ? {
                  practice_id:
                    practiceId,
                  name: name.trim(),
                  description:
                    description.trim()
                    || null,
                  maximum_vms:
                    Number(maximumVms),
                }
              : {
                  practice_id:
                    practiceId,
                  name: name.trim(),
                  description:
                    description.trim()
                    || null,
                  maximum_templates:
                    Number(maximumVms),
                },
          ),
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          getError(
            data,
            'Unable to save Stream.',
          ),
        )
      }

      setSuccess(
        data.message
        || 'Stream saved successfully.',
      )

      closeDialog()
      await loadData()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to save Stream.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function changeStatus() {
    if (
      !selectedStream
      || (
        dialog !== 'disable'
        && dialog !== 'reactivate'
      )
    ) {
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        (
          '/api/admin/streams/'
          + selectedStream.streamId
          + '/'
          + dialog
        ),
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            reason: reason.trim(),
          }),
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          getError(
            data,
            'Unable to update Stream status.',
          ),
        )
      }

      setSuccess(
        data.message
        || 'Stream status updated.',
      )

      closeDialog()
      await loadData()
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to update Stream status.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <AdminPageTabs
        activeTab={activePageTab}
        onChange={setActivePageTab}
        recordsLabel="Stream Records"
      >
        {activePageTab === 'page-log' ? (
          <PageLog pageKey="streams" />
        ) : (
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

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Streams
            </h2>

            <p className="mt-1 text-sm text-slate-600">
              Manage Practice subcategories and
              their Approved VM limits.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-5 font-bold text-white"
          >
            <Plus className="h-5 w-5" />
            Create Stream
          </button>
        </div>

        <div className="border-b border-slate-200 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void loadData()}
              className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>

            <select
              aria-label="Filter by Practice"
              value={practiceFilter}
              onChange={event => setPracticeFilter(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700"
            >
              <option value="">All Practices</option>
              {practices.map(practice => (
                <option key={practice.practice_id} value={practice.practice_id}>
                  {practice.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">
            Loading Streams...
          </div>
        ) : shownStreams.length === 0 ? (
          <div className="p-12 text-center">
            <Layers3 className="mx-auto h-10 w-10 text-slate-300" />

            <p className="mt-3 font-bold text-slate-800">
              No Streams found
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {shownStreams.map(stream => (
              <article
                key={stream.streamId}
                className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-950">
                      {stream.name}
                    </h3>

                    <span
                      className={[
                        'rounded-full px-2.5 py-1 text-xs font-bold',
                        stream.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800',
                      ].join(' ')}
                    >
                      {stream.status}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-600">
                    Practice:
                    {' '}
                    {stream.practiceName}
                  </p>

                  <p className="mt-2 text-sm text-slate-500">
                    {stream.enabledVmCount}
                    {' / '}
                    {stream.maximumVms}
                    {' '}
                    enabled VMs
                    {'  •  '}
                    {bookingCountOf(stream)}
                    {' '}
                    active booking(s)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openDetails(stream)
                    }
                    className="rounded-lg border border-slate-300 p-2 text-slate-700"
                    title="View details"
                  >
                    <Eye className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openEdit(stream)
                    }
                    className="rounded-lg border border-blue-200 p-2 text-blue-700"
                    title="Edit Stream"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openStatus(stream)
                    }
                    className={[
                      'rounded-lg border p-2',
                      stream.status === 'ACTIVE'
                        ? 'border-amber-200 text-amber-700'
                        : 'border-emerald-200 text-emerald-700',
                    ].join(' ')}
                    title={
                      stream.status === 'ACTIVE'
                        ? 'Disable Stream'
                        : 'Reactivate Stream'
                    }
                  >
                    {stream.status === 'ACTIVE' ? (
                      <Ban className="h-4 w-4" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-xl font-bold text-slate-950">
                {dialog === 'create'
                  ? 'Create Stream'
                  : dialog === 'edit'
                    ? 'Edit Stream'
                    : dialog === 'details'
                      ? 'Stream Details'
                      : dialog === 'disable'
                        ? 'Disable Stream'
                        : 'Reactivate Stream'}
              </h2>

              <button
                type="button"
                onClick={closeDialog}
                className="rounded-lg p-2 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {dialog === 'details'
              && selectedStream && (
              <div className="space-y-5 p-6">
                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Stream
                  </p>

                  <p className="mt-1 text-lg font-bold">
                    {selectedStream.name}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Practice
                  </p>

                  <p className="mt-1 font-semibold">
                    {
                      selectedStream
                        .practiceName
                    }
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Description
                  </p>

                  <p className="mt-1 text-sm leading-6">
                    {
                      selectedStream
                        .description
                      || 'No description'
                    }
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      VM Limit
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {
                        selectedStream
                          .maximumVms
                      }
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      Enabled VMs
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {
                        selectedStream
                          .enabledVmCount
                      }
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      Bookings
                    </p>

                    <p className="mt-1 text-xl font-bold">
                      {bookingCountOf(selectedStream)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {(
              dialog === 'create'
              || dialog === 'edit'
            ) && (
              <form
                onSubmit={saveStream}
                className="space-y-5 p-6"
              >
                <label className="block">
                  <span className="text-sm font-bold">
                    Practice
                  </span>

                  <select
                    required
                    value={practiceId}
                    onChange={event =>
                      setPracticeId(
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="">
                      Select Practice
                    </option>

                    {practices.map(practice => (
                      <option
                        key={
                          practice.practice_id
                        }
                        value={
                          practice.practice_id
                        }
                      >
                        {practice.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-sm font-bold">
                    Stream name
                  </span>

                  <input
                    required
                    value={name}
                    onChange={event =>
                      setName(
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold">
                    Description
                  </span>

                  <textarea
                    rows={3}
                    value={description}
                    onChange={event =>
                      setDescription(
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-bold">
                    Number of VMs allowed
                  </span>

                  <input
                    required
                    type="number"
                    min="1"
                    max="10"
                    value={maximumVms}
                    onChange={event =>
                      setMaximumVms(
                        event.target.value,
                      )
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  />
                </label>

                <button
                  disabled={submitting}
                  className="h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : dialog === 'edit'
                      ? 'Save Changes'
                      : 'Create Stream'}
                </button>
              </form>
            )}

            {(
              dialog === 'disable'
              || dialog === 'reactivate'
            ) && selectedStream && (
              <div className="p-6">
                <p className="text-sm leading-6 text-slate-600">
                  {dialog === 'disable'
                    ? 'Disabled Streams are hidden from future booking selections.'
                    : 'Reactivating this Stream makes it available for future booking selections.'}
                </p>

                <label className="mt-5 block">
                  <span className="text-sm font-bold">
                    Reason
                  </span>

                  <textarea
                    rows={4}
                    value={reason}
                    onChange={event =>
                      setReason(
                        event.target.value,
                      )
                    }
                    className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                  />
                </label>

                <button
                  type="button"
                  onClick={changeStatus}
                  disabled={
                    submitting
                    || reason.trim().length < 5
                  }
                  className={[
                    'mt-5 h-11 w-full rounded-lg font-bold text-white disabled:opacity-50',
                    dialog === 'disable'
                      ? 'bg-amber-700'
                      : 'bg-emerald-700',
                  ].join(' ')}
                >
                  {submitting
                    ? 'Processing...'
                    : dialog === 'disable'
                      ? 'Disable Stream'
                      : 'Reactivate Stream'}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
          </>
        )}
      </AdminPageTabs>
    </>
  )
}
