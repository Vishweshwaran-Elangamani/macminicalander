import {
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useState,
} from 'react'

type OperationalLog = {
  log_id?: string
  timestamp: string
  level: string
  source: string
  action: string
  result?: string
  actor_email?: string | null
  message: string
  technical_details?: string | null
}

type InventoryRecord = {
  template_id: string
  exact_vm_name: string
  practice_name: string
  stream_name: string
  classification: string
  runtimeState: string
  terraform_folder: string
  terraform_state_path?: string | null
  enabled: number
  created_at: string
}

type ApiResponse = {
  logs?: OperationalLog[]
  inventory?: InventoryRecord[]
  detail?: string
}

type AdminReadOnlyPageProps = {
  kind: 'logs' | 'inventory'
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

export function AdminReadOnlyPage({
  kind,
}: AdminReadOnlyPageProps) {
  const [logs, setLogs] =
    useState<OperationalLog[]>([])

  const [inventory, setInventory] =
    useState<InventoryRecord[]>([])

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(
        `/api/admin/completion/${kind}`,
        {
          credentials: 'include',
        },
      )

      const data =
        await readResponse(response)

      if (!response.ok) {
        throw new Error(
          data.detail
          || `Unable to load ${kind}.`,
        )
      }

      if (kind === 'logs') {
        setLogs(data.logs || [])
      } else {
        setInventory(
          data.inventory || [],
        )
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : `Unable to load ${kind}.`,
      )
    } finally {
      setLoading(false)
    }
  }, [kind])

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

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-950">
            {kind === 'logs'
              ? 'Operational Logs'
              : 'VM Inventory'}
          </h2>

          <p className="mt-1 text-sm text-slate-600">
            {kind === 'logs'
              ? 'Read-only application and operational activity.'
              : 'Registered Approved VMs without runtime scanning.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="m-5 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-slate-500">
          Loading...
        </div>
      ) : kind === 'logs' ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="p-4">Time</th>
                <th className="p-4">Level</th>
                <th className="p-4">Source</th>
                <th className="p-4">Action</th>
                <th className="p-4">Result</th>
                <th className="p-4">Message</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-12 text-center text-slate-500"
                  >
                    No operational logs found.
                  </td>
                </tr>
              ) : (
                logs.map((log, index) => (
                  <tr
                    key={
                      log.log_id
                      || `${log.timestamp}-${index}`
                    }
                    className="align-top hover:bg-slate-50"
                  >
                    <td className="p-4 whitespace-nowrap">
                      {log.timestamp}
                    </td>

                    <td className="p-4 font-bold">
                      {log.level}
                    </td>

                    <td className="p-4">
                      {log.source}
                    </td>

                    <td className="p-4">
                      {log.action}
                    </td>

                    <td className="p-4">
                      {log.result || '-'}
                    </td>

                    <td className="max-w-xl p-4">
                      {log.message}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead className="bg-slate-50 text-left text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="p-4">Exact VM</th>
                <th className="p-4">Practice</th>
                <th className="p-4">Stream</th>
                <th className="p-4">
                  Classification
                </th>
                <th className="p-4">
                  Runtime State
                </th>
                <th className="p-4">
                  Configuration Folder
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {inventory.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-12 text-center text-slate-500"
                  >
                    No registered VMs found.
                  </td>
                </tr>
              ) : (
                inventory.map(record => (
                  <tr
                    key={record.template_id}
                    className="align-top hover:bg-slate-50"
                  >
                    <td className="p-4 font-mono font-bold">
                      {record.exact_vm_name}
                    </td>

                    <td className="p-4">
                      {record.practice_name}
                    </td>

                    <td className="p-4">
                      {record.stream_name}
                    </td>

                    <td className="p-4">
                      {record.classification}
                    </td>

                    <td className="p-4">
                      {record.runtimeState}
                    </td>

                    <td className="max-w-md break-all p-4 font-mono text-xs">
                      {record.terraform_folder}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="border-t border-slate-200 p-4 text-xs text-amber-700">
        Read-only mode. Multipass and Terraform are
        not queried or executed.
      </p>
    </section>
  )
}
