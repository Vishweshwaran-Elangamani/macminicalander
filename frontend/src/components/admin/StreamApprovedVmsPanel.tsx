import { AlertCircle, FolderOpen, HardDrive, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

type ApprovedVm = {
  templateId: string;
  vmName: string;
  folderPath: string | null;
  statePath: string | null;
  creationCommands?: string[];
  deletionCommands?: string[];
  deletion_commands?: string[];
  creation_commands?: string[];
};

type StreamInformation = {
  streamId: string;
  name: string;
  practiceId: string;
  practiceName: string;
};

type ApprovedVmApiRecord = Partial<ApprovedVm> & {
  template_id?: string;
  approvedVmId?: string;
  vm_name?: string;
  expectedVmName?: string | null;
  expected_vm_name?: string | null;
  terraformFolder?: string | null;
  terraform_folder?: string | null;
  folder_path?: string | null;
  terraformStatePath?: string | null;
  terraform_state_path?: string | null;
  state_path?: string | null;
};
 
type StreamVmResponse = {
  stream?: StreamInformation;
  approvedVms?: ApprovedVmApiRecord[];
  approved_vms?: ApprovedVmApiRecord[];
  vms?: ApprovedVmApiRecord[];
  detail?: string;
};

type StreamApprovedVmsPanelProps = {
  streamId: string;
};

async function readResponse(response: Response): Promise<StreamVmResponse> {
  const body = await response.text();

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as StreamVmResponse;
  } catch {
    return {
      detail: body.trim() || `Request failed with HTTP ${response.status}`,
    };
  }
}

export function StreamApprovedVmsPanel({
  streamId,
}: StreamApprovedVmsPanelProps) {
  const [streamInformation, setStreamInformation] =
    useState<StreamInformation | null>(null);

  const [approvedVms, setApprovedVms] = useState<ApprovedVm[]>([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    if (!streamId) {
      return;
    }

    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");

      void fetch(
        "/api/calendar-stream-options/" + encodeURIComponent(streamId),
        {
          credentials: "include",
          signal: controller.signal,
        },
      )
        .then(async (response) => {
          const data = await readResponse(response);

          if (!response.ok) {
            throw new Error(
              data.detail || "Unable to load the " + "Approved VMs.",
            );
          }

          setStreamInformation(data.stream || null);

          const vmRecords =
            data.approvedVms ?? data.approved_vms ?? data.vms ?? [];
 
          setApprovedVms(
            vmRecords.map((vm) => ({
              templateId: String(
                vm.templateId ??
                  vm.template_id ??
                  vm.approvedVmId ??
                  "",
              ),
              vmName: String(
                vm.vmName ??
                  vm.vm_name ??
                  vm.expectedVmName ??
                  vm.expected_vm_name ??
                  "Unknown VM",
              ),
              folderPath:
                vm.folderPath ??
                vm.folder_path ??
                vm.terraformFolder ??
                vm.terraform_folder ??
                null,
              statePath:
                vm.statePath ??
                vm.state_path ??
                vm.terraformStatePath ??
                vm.terraform_state_path ??
                null,
              creationCommands:
                vm.creationCommands ?? vm.creation_commands ?? [],
              deletionCommands:
                vm.deletionCommands ?? vm.deletion_commands ?? [],
            })),
          );
        })
        .catch((requestError) => {
          if (
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          ) {
            return;
          }

          setStreamInformation(null);
          setApprovedVms([]);

          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load the " + "Approved VMs.",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [streamId]);

  return (
    <section className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
      <div className="flex items-start gap-3">
        <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

        <div>
          <h4 className="font-bold text-slate-950">
            Approved VMs allocated to this Stream
          </h4>

          <p className="mt-1 text-xs leading-5 text-slate-600">
            This section is informational. Creating the booking does not
            schedule, provision, start, stop, or delete any VM.
          </p>

          {streamInformation && (
            <p className="mt-2 text-xs font-semibold text-blue-800">
              {streamInformation.practiceName}
              {" / "}
              {streamInformation.name}
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-white p-4 text-sm text-slate-600">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading Approved VMs...
        </div>
      ) : error ? (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : approvedVms.length === 0 ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No enabled Approved VMs are allocated to this Stream.
        </div>
      ) : (
        <div
          className="mt-4 max-h-80 space-y-3 overflow-y-auto overscroll-contain pr-2"
          onWheel={(event) => {
            event.stopPropagation();
          }}
        >
          <p className="text-sm font-semibold text-slate-700">
            {approvedVms.length} Approved VM
            {approvedVms.length === 1 ? "" : "s"}
          </p>

          {approvedVms.map((vm) => (
            <article
              key={vm.templateId}
              className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-blue-700" />

                <p className="font-mono text-sm font-bold text-blue-800">
                  {vm.vmName}
                </p>
              </div>

              <div className="mt-3">
                <p className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500">
                  <FolderOpen className="h-3.5 w-3.5" />
                  Configuration Folder
                </p>

                <p className="mt-1 break-all rounded-md bg-slate-950 p-3 font-mono text-xs text-slate-100">
                  {vm.folderPath || "Folder path unavailable"}
                </p>
              </div>


              <details className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                <summary className="cursor-pointer list-none p-3 text-sm font-bold text-slate-800">VM Commands ({(vm.creationCommands ?? []).length})</summary>
                <div className="border-t border-slate-200 p-3">
                  {(vm.creationCommands ?? []).length === 0 ? <p className="text-xs text-slate-500">No commands configured.</p> : <ol className="space-y-2">{(vm.creationCommands ?? []).map((command, index) => <li key={index} className="flex gap-2"><span className="text-xs font-bold text-slate-500">{index + 1}.</span><code className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded bg-slate-950 p-2 text-xs text-emerald-300">{command}</code></li>)}</ol>}
                </div>
              </details>


              <details className="mt-3 overflow-hidden rounded-lg border border-rose-200 bg-rose-50">
                <summary className="cursor-pointer p-3 text-sm font-bold text-slate-800">
                  VM Deletion Commands ({(vm.deletionCommands ?? []).length})
                </summary>

                <div className="border-t border-rose-200 p-3">
                  {(vm.deletionCommands ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No deletion commands configured.
                    </p>
                  ) : (
                    <ol className="space-y-2">
                      {(vm.deletionCommands ?? []).map((command, index) => (
                        <li key={index} className="flex gap-2">
                          <span className="text-xs font-bold text-slate-500">
                            {index + 1}.
                          </span>

                          <code className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded bg-slate-950 p-2 text-xs text-rose-300">
                            {command}
                          </code>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </details>

              {vm.statePath && (
                <div className="mt-3">
                  <p className="text-xs font-bold uppercase text-slate-500">
                    Terraform State Path
                  </p>

                  <p className="mt-1 break-all rounded-md bg-slate-100 p-2 font-mono text-xs text-slate-700">
                    {vm.statePath}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

