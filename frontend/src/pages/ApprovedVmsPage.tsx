import {
  AdminPageTabs,
  type AdminPageTab,
} from "../components/admin/AdminPageTabs";
import { PageLog } from "../components/admin/PageLog";
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  Folder,
  Edit3,
  FolderOpen,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type Practice = {
  practice_id: string;
  name: string;
  status: string;
};

type Fabric = {
  fabric_id: string;
  practice_id: string;
  name: string;
  practice_name: string;
  maximum_templates: number;
  enabled_vm_count: number;
  status: string;
};

type ApprovedVm = {
  template_id: string;
  practice_id: string;
  fabric_id: string;
  display_name: string;
  vm_system_name: string;
  configuration_folder: string;
  state_file: string | null;
  creationCommands?: string[];
  creation_commands?: string[];
  deletionCommands?: string[];
  deletion_commands?: string[];
  enabled: number;
  practice_name: string;
  fabric_name: string;
};

type ApprovedVmApiRecord = {
  template_id?: string;
  templateId?: string;
  approvedVmId?: string;
  practice_id?: string;
  practiceId?: string;
  fabric_id?: string;
  fabricId?: string;
  streamId?: string;
  display_name?: string;
  displayName?: string;
  vm_system_name?: string;
  expected_vm_name?: string;
  expectedVmName?: string;
  configuration_folder?: string;
  terraform_folder?: string;
  terraformFolder?: string;
  state_file?: string | null;
  terraform_state_path?: string | null;
  terraformStatePath?: string | null;
  enabled?: boolean | number;
  practice_name?: string;
  fabric_name?: string;

  creationCommands?: string[];
  creation_commands?: string[];
  deletionCommands?: string[];
  deletion_commands?: string[];};

type FolderRoot = {
  name: string;
  path: string;
  terraformFiles?: string[];
  detectedVmNames?: DetectedVmName[];
  unresolvedVmNames?: Array<{
    resourceType: string;
    resourceName: string;
    sourceFile: string;
    expression: string | null;
  }>;
};

type BrowserEntry = {
  name: string;
  path: string;
  type: string;
  readable: boolean;
  hidden: boolean;
};

type DetectedVmName = {
  name: string;
  resourceType: string;
  resourceName: string;
  sourceFile: string;
};

type FolderTreeNode = {
  name: string;
  path: string;
  type: "directory" | "file";
  readable: boolean;
  exists: boolean;
  size?: number;
  children?: FolderTreeNode[];
};

type InspectResponse = {
  path: string;
  exists: boolean;
  readable: boolean;
  isDirectory?: boolean;
  containsTerraformConfiguration?: boolean;
  directTerraformFiles?: string[];
  tree?: FolderTreeNode;
  inspectedAt?: string;
  detail?: string;
};

function FolderTree({
  node,
  depth = 0,
}: {
  node: FolderTreeNode;
  depth?: number;
}) {
  return (
    <div>
      <div
        className={`flex items-center gap-2 rounded px-2 py-1 text-xs ${
          node.readable ? "text-slate-800" : "bg-red-50 text-red-700"
        }`}
        style={{ paddingLeft: `${depth * 18 + 8}px` }}
        title={node.path}
      >
        <span aria-hidden="true">
          {node.type === "directory" ? "📁" : "📄"}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono">{node.name}</span>
        {!node.readable && <span className="font-bold">Not readable</span>}
      </div>
      {node.children?.map((child) => (
        <FolderTree key={child.path} node={child} depth={depth + 1} />
      ))}
    </div>
  );
}

type BrowseResponse = {
  currentPath: string;
  parentPath: string | null;
  directories: BrowserEntry[];
  files: BrowserEntry[];
  terraformFiles: string[];
  terraformStatePath: string | null;
  containsTerraformConfiguration: boolean;
  selectable: boolean;
  detectedVmNames: DetectedVmName[];
  unresolvedVmNames: Array<{
    resourceType: string;
    resourceName: string;
    sourceFile: string;
    expression: string | null;
  }>;
  detail?: string;
};

type ApiResponse = {
  message?: string;
  detail?: string | string[];
  practices?: Practice[];
  fabrics?: Fabric[];
  approvedVms?: ApprovedVmApiRecord[];
  roots?: FolderRoot[];
  configurationFolder?: string;
  stateFile?: string | null;
  terraformFiles?: string[];
};

async function readResponse<T>(response: Response): Promise<T> {
  const body = await response.text();

  if (!body.trim()) {
    return {} as T;
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    return {
      detail: body.trim() || `Request failed with HTTP ${response.status}`,
    } as T;
  }
}

function errorMessage(response: ApiResponse, fallback: string) {
  if (Array.isArray(response.detail)) {
    return response.detail.join(" ");
  }

  return response.detail || fallback;
}

export function ApprovedVmsPage() {
  const [activePageTab, setActivePageTab] = useState<AdminPageTab>("records");

  const [practices, setPractices] = useState<Practice[]>([]);

  const [fabrics, setFabrics] = useState<Fabric[]>([]);

  const [approvedVms, setApprovedVms] = useState<ApprovedVm[]>([]);

  const [practiceId, setPracticeId] = useState("");

  const [fabricId, setFabricId] = useState("");

  const [exactVmName, setExactVmName] = useState("");

  const [detectedVmNames, setDetectedVmNames] = useState<DetectedVmName[]>([]);

  const [selectedFolder, setSelectedFolder] = useState("");

  const [stateFile, setStateFile] = useState("");

  const [terraformFiles, setTerraformFiles] = useState<string[]>([]);

  const [vmCommands, setVmCommands] = useState<string[]>([""]);

  const [deletionCommands, setDeletionCommands] =
    useState<string[]>([""]);


  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);

  const [browserOpen, setBrowserOpen] = useState(false);

  const [roots, setRoots] = useState<FolderRoot[]>([]);

  const [browserData, setBrowserData] = useState<BrowseResponse | null>(null);

  const [browserLoading, setBrowserLoading] = useState(false);

  const [folderValidated, setFolderValidated] = useState(false);

  const [folderSelectionMode, setFolderSelectionMode] = useState<
    "manual" | "browse" | null
  >(null);

  const [manualFolderPath, setManualFolderPath] = useState(
    "/Users/Superadmin/Documents/CICD Structured/terraform infracreation/macmini_tf_latest 3",
  );

  const [pathInspection, setPathInspection] = useState<InspectResponse | null>(
    null,
  );

  const [inspectingPath, setInspectingPath] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [selectedVm, setSelectedVm] = useState<ApprovedVm | null>(null);

  const [actionDialog, setActionDialog] = useState<
    "details" | "edit" | "disable" | "enable" | null
  >(null);

  const [actionReason, setActionReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [practiceResponse, fabricResponse, vmResponse] = await Promise.all([
        fetch("/api/admin/practices", {
          credentials: "include",
        }),
        fetch("/api/admin/fabric-vms/fabrics", {
          credentials: "include",
        }),
        fetch("/api/admin/fabric-vms/approved-vms", {
          credentials: "include",
        }),
      ]);

      const practiceData = await readResponse<ApiResponse>(practiceResponse);

      const fabricData = await readResponse<ApiResponse>(fabricResponse);

      const vmData = await readResponse<ApiResponse>(vmResponse);

      if (!practiceResponse.ok) {
        throw new Error(
          errorMessage(practiceData, "Unable to load Practices."),
        );
      }

      if (!fabricResponse.ok) {
        throw new Error(errorMessage(fabricData, "Unable to load Fabrics."));
      }

      if (!vmResponse.ok) {
        throw new Error(errorMessage(vmData, "Unable to load Approved VMs."));
      }

      setPractices(
        (practiceData.practices || []).filter(
          (practice) =>
            practice.status === "ACTIVE" &&
            practice.name.toUpperCase() !== "ADMIN",
        ),
      );

      setFabrics(fabricData.fabrics || []);

      const practiceLookup = new Map(
        (practiceData.practices || []).map((practice) => [
          practice.practice_id,
          practice.name,
        ]),
      );
      const fabricLookup = new Map(
        (fabricData.fabrics || []).map((fabric) => [
          fabric.fabric_id,
          fabric.name,
        ]),
      );
      const normalizedApprovedVms: ApprovedVm[] = (
        vmData.approvedVms || []
      ).map((vm) => {
        const templateId = String(
          vm.template_id ?? vm.templateId ?? vm.approvedVmId ?? "",
        );
        const practiceIdValue = String(
          vm.practice_id ?? vm.practiceId ?? "",
        );
        const fabricIdValue = String(
          vm.fabric_id ?? vm.fabricId ?? vm.streamId ?? "",
        );
        const configurationFolder = String(
          vm.configuration_folder ??
            vm.terraform_folder ??
            vm.terraformFolder ??
            "",
        );
        const folderName =
          configurationFolder.split("/").filter(Boolean).at(-1) ??
          "Configuration folder";

        return {
          template_id: templateId,
          practice_id: practiceIdValue,
          fabric_id: fabricIdValue,
          display_name: String(
            vm.display_name ?? vm.displayName ?? folderName,
          ),
          vm_system_name: String(
            vm.vm_system_name ??
              vm.expected_vm_name ??
              vm.expectedVmName ??
              "",
          ),
          configuration_folder: configurationFolder,
          state_file:
            vm.state_file ??
            vm.terraform_state_path ??
            vm.terraformStatePath ??
            null,
          enabled: vm.enabled === true || vm.enabled === 1 ? 1 : 0,
          creationCommands: Array.isArray(vm.creationCommands)
            ? vm.creationCommands.map(String)
            : Array.isArray(vm.creation_commands)
              ? vm.creation_commands.map(String)
              : [],
          creation_commands: Array.isArray(vm.creation_commands)
            ? vm.creation_commands.map(String)
            : Array.isArray(vm.creationCommands)
              ? vm.creationCommands.map(String)
              : [],
                practice_name: String(
            vm.practice_name ??
              practiceLookup.get(practiceIdValue) ??
              "Unknown practice",
          ),
          fabric_name: String(
            vm.fabric_name ??
              fabricLookup.get(fabricIdValue) ??
              "Unknown fabric",
          ),
        };
      });
      setApprovedVms(normalizedApprovedVms);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load Approved VMs.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadData]);

  const availableFabrics = useMemo(
    () =>
      fabrics.filter(
        (fabric) =>
          fabric.practice_id === practiceId && fabric.status === "ACTIVE",
      ),
    [fabrics, practiceId],
  );

  function resetForm() {
    setPracticeId("");
    setFabricId("");
    setExactVmName("");
    setDetectedVmNames([]);
    setSelectedFolder("");
    setStateFile("");
    setTerraformFiles([]);
    setVmCommands([""]);
    setDeletionCommands([""]);
    setFolderValidated(false);
    setFolderSelectionMode(null);
    setManualFolderPath(
      "/Users/Superadmin/Documents/CICD Structured/terraform infracreation/macmini_tf_latest 3",
    );
    setPathInspection(null);
  }

  function closeRegistration() {
    setModalOpen(false);
    setBrowserOpen(false);
    resetForm();
  }

  async function inspectManualPath() {
    const enteredPath = manualFolderPath.trim();
    if (!enteredPath) {
      setError("Enter the absolute Mac Mini folder path.");
      return;
    }
    setInspectingPath(true);
    setError("");
    setSuccess("");
    setPathInspection(null);
    try {
      const query = new URLSearchParams({ path: enteredPath });
      const response = await fetch(
        `/api/admin/macmini-folders/inspect?${query}`,
        {
          credentials: "include",
        },
      );
      const data = await readResponse<InspectResponse>(response);
      setPathInspection(data);
      if (!response.ok) {
        setFolderValidated(false);
        throw new Error(data.detail || "Unable to inspect the Mac Mini path.");
      }
      if (!data.exists || !data.readable || !data.isDirectory) {
        setFolderValidated(false);
        throw new Error("Folder is unavailable or not readable.");
      }
      if (!data.containsTerraformConfiguration) {
        setFolderValidated(false);
        throw new Error(
          "Folder exists, but no Terraform .tf file was found in the inspected tree.",
        );
      }
      setFolderSelectionMode("manual");
      setSelectedFolder(data.path);
      setManualFolderPath(data.path);
      setTerraformFiles(data.directTerraformFiles || []);
      setStateFile("");
      setDetectedVmNames([]);
      setExactVmName("");
      setFolderValidated(true);

      setSuccess(
        "Configuration folder validated. The complete folder structure was found and the folder can now be registered.",
      );
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to inspect path.",
      );
    } finally {
      setInspectingPath(false);
    }
  }

  async function openFolderBrowser() {
    setBrowserLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/macmini-folders/roots", {
        credentials: "include",
      });

      const data = await readResponse<ApiResponse>(response);

      if (!response.ok) {
        throw new Error(errorMessage(data, "Unable to load Mac Mini folders."));
      }

      setRoots(data.roots || []);
      setBrowserData(null);
      setBrowserOpen(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to browse Mac Mini folders.",
      );
    } finally {
      setBrowserLoading(false);
    }
  }

  async function browseFolder(path: string) {
    setBrowserLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        path,
      });

      const response = await fetch(
        `/api/admin/macmini-folders/browse?${query}`,
        {
          credentials: "include",
        },
      );

      const data = await readResponse<BrowseResponse>(response);

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to open Mac Mini folder.",
        );
      }

      setBrowserData(data);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to open Mac Mini folder.",
      );
    } finally {
      setBrowserLoading(false);
    }
  }

  function applySelectedFolder(folderData: BrowseResponse) {
    setFolderSelectionMode("browse");
    setSelectedFolder(folderData.currentPath);
    setManualFolderPath(folderData.currentPath);

    setStateFile(folderData.terraformStatePath || "");

    setTerraformFiles(folderData.terraformFiles || []);

    const vmNames = folderData.detectedVmNames || [];

    setDetectedVmNames(vmNames);

    if (vmNames.length === 1) {
      setExactVmName(vmNames[0].name);
    } else {
      setExactVmName("");
    }

    setFolderValidated(true);
    setBrowserOpen(false);
    setError("");

    setSuccess("Mac Mini Terraform folder selected and validated.");
  }

  async function selectFolder(folderPath: string) {
    setBrowserLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        path: folderPath,
      });

      const response = await fetch(
        `/api/admin/macmini-folders/browse?${query}`,
        {
          credentials: "include",
        },
      );

      const data = await readResponse<BrowseResponse>(response);

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Unable to validate the selected folder.",
        );
      }

      if (!data.selectable) {
        setBrowserData(data);

        throw new Error(
          data.containsTerraformConfiguration
            ? "Terraform files were found, but an exact VM name could not be detected. Use Configuration Folder Path instead, or choose another folder."
            : "Select a folder containing a Terraform .tf file and a detectable VM name.",
        );
      }

      applySelectedFolder(data);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to select the Mac Mini folder.",
      );
    } finally {
      setBrowserLoading(false);
    }
  }

  async function selectCurrentFolder() {
    if (!browserData) {
      setError("Open a Terraform folder before selecting it.");
      return;
    }

    const files = browserData.terraformFiles || [];

    if (files.length === 0) {
      setError(
        "The current folder does not directly contain a Terraform .tf file.",
      );
      return;
    }

    const detectedNames = browserData.detectedVmNames || [];
    setFolderSelectionMode("browse");

    setSelectedFolder(browserData.currentPath);

    setStateFile(browserData.terraformStatePath || "");

    setTerraformFiles(files);
    setDetectedVmNames(detectedNames);

    if (detectedNames.length === 1) {
      setExactVmName(detectedNames[0].name);
    } else {
      setExactVmName("");
    }

    setFolderValidated(true);
    setBrowserOpen(false);
    setError("");

    if (detectedNames.length === 1) {
      setSuccess(
        `Terraform folder selected. VM name detected: ${detectedNames[0].name}`,
      );
    } else if (detectedNames.length > 1) {
      setSuccess(
        "Terraform folder selected. Multiple VM names were detected; confirm the required VM name.",
      );
    } else {
      setSuccess(
        "Terraform folder selected. Confirm the exact VM name before registration.",
      );
    }
  }

  function selectRegistrationMethod(method: "manual" | "browse") {
    setFolderSelectionMode(method);
    setPracticeId("");
    setFabricId("");
    setExactVmName("");
    setDetectedVmNames([]);
    setSelectedFolder("");
    setStateFile("");
    setTerraformFiles([]);
    setVmCommands([""]);
    setFolderValidated(false);
    setPathInspection(null);
    setBrowserData(null);
    setBrowserOpen(false);
    setError("");
    setSuccess("");
  }

  async function registerVm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!folderSelectionMode) {
      setError("Choose a registration method.");
      return;
    }

    if (!folderValidated || !selectedFolder.trim()) {
      setError("Select and validate a Mac Mini Terraform folder.");
      return;
    }

    const configurationFolder = selectedFolder.trim();
    const configurationFolderName =
      configurationFolder.split("/").filter(Boolean).at(-1)?.trim() ||
      "terraform-folder";
    const registrationVmName = configurationFolderName;

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/fabric-vms/approved-vms", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          practice_id: practiceId,
          fabric_id: fabricId,
          display_name: configurationFolderName,
          expected_vm_name: registrationVmName,
          terraform_folder: configurationFolder,
          creation_commands: vmCommands.map((command) => command.trim()).filter(Boolean),
            deletion_commands: deletionCommands
              .map(command => command.trim())
              .filter(Boolean),
        }),
      });

      const data = await readResponse<ApiResponse>(response);

      if (!response.ok) {
        throw new Error(errorMessage(data, "Unable to register Approved VM."));
      }

      setSuccess(data.message || "Approved VM registered successfully.");
      closeRegistration();
      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to register Approved VM.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function closeActionDialog() {
    setSelectedVm(null);
    setActionDialog(null);
    setActionReason("");
  }

  function openDetails(vm: ApprovedVm) {
    setSelectedVm(vm);
    setActionDialog("details");
  }

  function openEdit(vm: ApprovedVm) {
    setSelectedVm(vm);
    setPracticeId(vm.practice_id);
    setFabricId(vm.fabric_id);
    setExactVmName(vm.vm_system_name);
    setSelectedFolder(vm.configuration_folder);
    setStateFile(vm.state_file || "");
    setTerraformFiles([]);
    const savedCommands = vm.creation_commands ?? vm.creationCommands ?? [];
    setVmCommands(savedCommands.length ? savedCommands : [""]);
    setFolderValidated(true);

    const savedDeletionCommands =
      vm.deletion_commands ?? vm.deletionCommands ?? [];

    setDeletionCommands(
      savedDeletionCommands.length > 0
        ? savedDeletionCommands
        : [""]
    );

    setActionDialog("edit");
  }

  function openStatusAction(vm: ApprovedVm) {
    setSelectedVm(vm);
    setActionReason("");

    setActionDialog(vm.enabled === 1 ? "disable" : "enable");
  }

  async function saveVmChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedVm) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        "/api/admin/fabric-vms/" + "approved-vms/" + selectedVm.template_id,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            practice_id: practiceId,
            fabric_id: fabricId,
            exact_vm_name: exactVmName.trim(),
            configuration_folder: selectedFolder,
            creation_commands: vmCommands.map((command) => command.trim()).filter(Boolean),
            deletion_commands: deletionCommands
              .map(command => command.trim())
              .filter(Boolean),
          }),
        },
      );

      const data = await readResponse<ApiResponse>(response);

      if (!response.ok) {
        throw new Error(errorMessage(data, "Unable to update Approved VM."));
      }

      setSuccess(data.message || "Approved VM updated successfully.");

      closeActionDialog();
      resetForm();
      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update Approved VM.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function changeVmStatus() {
    if (
      !selectedVm ||
      (actionDialog !== "disable" && actionDialog !== "enable")
    ) {
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const action = actionDialog;

      const response = await fetch(
        `/api/admin/fabric-vms/approved-vms/${encodeURIComponent(selectedVm.template_id)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: action === "enable",
            reason: actionReason.trim(),
          }),
        },
      );
      const data = await readResponse<ApiResponse>(response);

      if (!response.ok) {
        throw new Error(errorMessage(data, `Unable to ${action} Approved VM.`));
      }

      setSuccess(data.message || `Approved VM ${action}d successfully.`);

      closeActionDialog();
      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to update Approved VM status.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AdminPageTabs
        activeTab={activePageTab}
        onChange={setActivePageTab}
        recordsLabel="Approved VM Records"
      >
        {activePageTab === "page-log" ? (
          <PageLog pageKey="approved-vms" />
        ) : (
          <>
            {error && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
                {error}
              </div>
            )}

            {success && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                {success}
              </div>
            )}

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    Approved VMs
                  </h2>

                  <p className="mt-1 text-sm text-slate-600">
                    Register VM names and select their Terraform folders
                    directly from the Mac Mini.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setModalOpen(true);
                  }}
                  className="flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800"
                >
                  <Plus className="h-5 w-5" />
                  Register VM
                </button>
              </div>

              <div className="border-b border-slate-200 p-5">
                <button
                  type="button"
                  onClick={loadData}
                  className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 px-4 font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh
                </button>
              </div>

              {loading ? (
                <div className="p-12 text-center text-slate-500">
                  Loading Approved VMs...
                </div>
              ) : approvedVms.length === 0 ? (
                <div className="p-12 text-center">
                  <Server className="mx-auto h-10 w-10 text-slate-300" />

                  <p className="mt-3 font-bold text-slate-800">
                    No Approved VMs registered
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {approvedVms.map((vm) => (
                    <article
                      key={vm.template_id}
                      className="p-5 hover:bg-slate-50"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                          <h3 className="font-bold text-slate-950">
                            {vm.display_name}
                          </h3>

                          <p className="mt-1 text-sm text-slate-600">
                            {vm.practice_name}
                            {" • "}
                            {vm.fabric_name}
                          </p>

                          <p className="mt-2 font-mono text-xs text-blue-700">
                            Configuration folder
                          </p>

                          <p className="mt-2 break-all font-mono text-xs text-slate-500">
                            {vm.configuration_folder}
                          </p>

                          <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50">
                            <summary className="cursor-pointer p-2 text-xs font-bold text-slate-700">VM Commands ({(vm.creation_commands ?? vm.creationCommands ?? []).length})</summary>
                            <div className="border-t border-slate-200 p-2">
                              {(vm.creation_commands ?? vm.creationCommands ?? []).length === 0 ? <p className="text-xs text-slate-500">No commands configured.</p> : <ol className="space-y-1">{(vm.creation_commands ?? vm.creationCommands ?? []).map((command, index) => <li key={index} className="flex gap-2"><span className="text-xs font-bold text-slate-500">{index + 1}.</span><code className="break-all font-mono text-xs text-slate-700">{command}</code></li>)}</ol>}
                            </div>
                          </details>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <span
                            className={[
                              "rounded-full px-3 py-1 text-xs font-bold",
                              vm.enabled === 1
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800",
                            ].join(" ")}
                          >
                            {vm.enabled === 1 ? "ENABLED" : "DISABLED"}
                          </span>

                          <button
                            type="button"
                            onClick={() => openDetails(vm)}
                            className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100"
                            title="View Approved VM details"
                          >
                            <Info className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEdit(vm)}
                            className="rounded-lg border border-blue-200 p-2 text-blue-700 hover:bg-blue-50"
                            title="Edit Approved VM"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openStatusAction(vm)}
                            className={[
                              "rounded-lg border p-2",
                              vm.enabled === 1
                                ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                            ].join(" ")}
                            title={
                              vm.enabled === 1
                                ? "Disable Approved VM"
                                : "Enable Approved VM"
                            }
                          >
                            {vm.enabled === 1 ? (
                              <Ban className="h-4 w-4" />
                            ) : (
                              <RotateCcw className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {modalOpen && (
              <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
                <section className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-200 p-5">
                    <div>
                      <h2 className="text-xl font-bold text-slate-950">
                        Register VM
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        Select the configuration folder by browsing the Mac
                        Mini.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={closeRegistration}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={registerVm} className="space-y-5 p-6">
                    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <h3 className="font-bold text-slate-950">
                        Choose Registration Method
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        Select one method to continue.
                      </p>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => selectRegistrationMethod("manual")}
                          className={[
                            "rounded-xl border p-4 text-left transition",
                            folderSelectionMode === "manual"
                              ? "border-blue-700 bg-blue-50 ring-2 ring-blue-200"
                              : "border-slate-300 bg-white hover:border-blue-400",
                          ].join(" ")}
                        >
                          <strong className="block text-slate-950">
                            Configuration Folder Path
                          </strong>
                          <span className="mt-2 block text-sm leading-5 text-slate-600">
                            Enter a known Terraform folder path and verify its
                            structure.
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => selectRegistrationMethod("browse")}
                          className={[
                            "rounded-xl border p-4 text-left transition",
                            folderSelectionMode === "browse"
                              ? "border-blue-700 bg-blue-50 ring-2 ring-blue-200"
                              : "border-slate-300 bg-white hover:border-blue-400",
                          ].join(" ")}
                        >
                          <strong className="block text-slate-950">
                            Browse Mac Mini
                          </strong>
                          <span className="mt-2 block text-sm leading-5 text-slate-600">
                            Browse folders containing Terraform files and select
                            the configuration folder.
                          </span>
                        </button>
                      </div>
                    </section>

                    {folderSelectionMode && (
                      <>
                        <label className="block">
                          <span className="text-sm font-bold text-slate-700">
                            Practice
                          </span>
                          <select
                            required
                            value={practiceId}
                            onChange={(event) => {
                              setPracticeId(event.target.value);
                              setFabricId("");
                            }}
                            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                          >
                            <option value="">Select Practice</option>
                            {practices.map((practice) => (
                              <option
                                key={practice.practice_id}
                                value={practice.practice_id}
                              >
                                {practice.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-sm font-bold text-slate-700">
                            Fabric
                          </span>
                          <select
                            required
                            value={fabricId}
                            disabled={!practiceId}
                            onChange={(event) =>
                              setFabricId(event.target.value)
                            }
                            className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4 disabled:bg-slate-100"
                          >
                            <option value="">Select Stream</option>
                            {availableFabrics.map((fabric) => (
                              <option
                                key={fabric.fabric_id}
                                value={fabric.fabric_id}
                              >
                                {fabric.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <div>
                          <p className="text-sm font-bold text-slate-700">
                            VM Configuration Folder
                          </p>
                          <div className="mt-2 space-y-2">
                            <input
                              value={
                                folderSelectionMode === "manual"
                                  ? manualFolderPath
                                  : selectedFolder
                              }
                              readOnly={folderSelectionMode === "browse"}
                              onChange={(event) => {
                                if (folderSelectionMode !== "manual") return;
                                setManualFolderPath(event.target.value);
                                setSelectedFolder("");
                                setDetectedVmNames([]);
                                setExactVmName("");
                                setTerraformFiles([]);
                                setStateFile("");
                                setFolderValidated(false);
                                setPathInspection(null);
                              }}
                              placeholder={
                                folderSelectionMode === "manual"
                                  ? "/Users/Superadmin/Documents/..."
                                  : "No Mac Mini folder selected"
                              }
                              spellCheck={false}
                              className="h-11 w-full rounded-lg border border-slate-300 px-4 font-mono text-sm read-only:bg-slate-50"
                            />
                            <div className="flex flex-wrap gap-2">
                              {folderSelectionMode === "manual" ? (
                                <button
                                  type="button"
                                  onClick={() => void inspectManualPath()}
                                  disabled={
                                    inspectingPath || !manualFolderPath.trim()
                                  }
                                  className="flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 font-bold text-white disabled:opacity-50"
                                >
                                  {inspectingPath
                                    ? "Checking path..."
                                    : "Check Path & Show Structure"}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={openFolderBrowser}
                                  disabled={browserLoading}
                                  className="flex h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 font-bold text-white disabled:opacity-50"
                                >
                                  <FolderOpen className="h-5 w-5" />
                                  Browse Mac Mini
                                </button>
                              )}
                            </div>
                          </div>

                          {folderSelectionMode === "manual" &&
                            pathInspection && (
                              <div
                                className={`mt-3 rounded-lg border p-4 ${
                                  pathInspection.exists &&
                                  pathInspection.readable
                                    ? "border-emerald-200 bg-emerald-50"
                                    : "border-red-200 bg-red-50"
                                }`}
                              >
                                <div className="grid gap-2 text-sm sm:grid-cols-3">
                                  <p>
                                    <b>Exists:</b>{" "}
                                    {pathInspection.exists ? "Yes" : "No"}
                                  </p>
                                  <p>
                                    <b>Readable:</b>{" "}
                                    {pathInspection.readable ? "Yes" : "No"}
                                  </p>
                                  <p>
                                    <b>Terraform:</b>{" "}
                                    {pathInspection.containsTerraformConfiguration
                                      ? "Found"
                                      : "Not found"}
                                  </p>
                                </div>
                                {pathInspection.tree && (
                                  <div className="mt-3 max-h-64 overflow-auto rounded border bg-white p-2">
                                    <p className="mb-2 text-xs font-bold uppercase text-slate-500">
                                      Folder structure
                                    </p>
                                    <FolderTree node={pathInspection.tree} />
                                  </div>
                                )}
                              </div>
                            )}
                        </div>

                        {folderValidated &&
                          folderSelectionMode === "browse" &&
                          detectedVmNames.length > 0 && (
                            <label className="block">
                              <span className="text-sm font-bold text-slate-700">
                                Detected VM Name
                              </span>
                              {detectedVmNames.length === 1 ? (
                                <input
                                  readOnly
                                  value={exactVmName}
                                  className="mt-2 h-11 w-full rounded-lg border border-emerald-300 bg-emerald-50 px-4 font-mono text-emerald-900"
                                />
                              ) : (
                                <select
                                  required
                                  value={exactVmName}
                                  onChange={(event) =>
                                    setExactVmName(event.target.value)
                                  }
                                  className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4 font-mono"
                                >
                                  <option value="">Select detected VM</option>
                                  {detectedVmNames.map((vm) => (
                                    <option
                                      key={[
                                        vm.sourceFile,
                                        vm.resourceName,
                                        vm.name,
                                      ].join(":")}
                                      value={vm.name}
                                    >
                                      {vm.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <p className="mt-2 text-xs leading-5 text-slate-500">
                                Detected from the folder selected through Browse
                                Mac Mini.
                              </p>
                            </label>
                          )}

                        {folderValidated && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                            <p className="font-bold">
                              {folderSelectionMode === "manual"
                                ? "Path validated"
                                : "Folder validated"}
                            </p>
                            <p className="mt-2 break-all">{selectedFolder}</p>
                            <p className="mt-2">
                              Terraform files: {terraformFiles.join(", ")}
                            </p>
                            <p className="mt-2 break-all">
                              State file: {stateFile || "Not created yet"}
                            </p>
                          </div>
                        )}

                        
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">VM Commands</p>
                      <p className="mt-1 text-xs text-slate-500">Enter commands one by one in run order. Maximum 10.</p>
                    </div>
                    <button type="button" disabled={vmCommands.length >= 10} onClick={() => setVmCommands((current) => [...current, ""])} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">Add Command</button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {vmCommands.map((command, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="flex h-11 w-7 items-center justify-center text-sm font-bold text-slate-500">{index + 1}.</span>
                        <textarea required rows={2} maxLength={2000} value={command} onChange={(event) => setVmCommands((current) => current.map((item, commandIndex) => commandIndex === index ? event.target.value : item))} placeholder={`Enter command ${index + 1}`} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm" />
                        <button type="button" disabled={vmCommands.length === 1} onClick={() => setVmCommands((current) => current.filter((_item, commandIndex) => commandIndex !== index))} className="h-11 rounded-lg border border-red-200 bg-white px-3 text-xs font-bold text-red-700 disabled:opacity-40">Remove</button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-right text-xs font-semibold text-slate-500">{vmCommands.length} / 10 commands</p>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        VM Deletion Commands
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Commands run in order when the booking ends. Maximum 10.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={deletionCommands.length >= 10}
                      onClick={() =>
                        setDeletionCommands(current =>
                          [...current, ""]
                        )
                      }
                      className="rounded-lg bg-rose-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                    >
                      Add Command
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {deletionCommands.map((command, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="flex h-11 w-7 items-center justify-center text-sm font-bold text-slate-500">
                          {index + 1}.
                        </span>

                        <textarea
                          required
                          rows={2}
                          maxLength={2000}
                          value={command}
                          onChange={event =>
                            setDeletionCommands(current =>
                              current.map((item, commandIndex) =>
                                commandIndex === index
                                  ? event.target.value
                                  : item
                              )
                            )
                          }
                          placeholder={`Deletion command ${index + 1}`}
                          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                        />

                        <button
                          type="button"
                          disabled={deletionCommands.length === 1}
                          onClick={() =>
                            setDeletionCommands(current =>
                              current.filter(
                                (_item, commandIndex) =>
                                  commandIndex !== index
                              )
                            )
                          }
                          className="h-11 rounded-lg border border-red-200 bg-white px-3 text-xs font-bold text-red-700 disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-right text-xs font-semibold text-slate-500">
                    {deletionCommands.length} / 10 deletion commands
                  </p>
                </div>


                <button
                          disabled={
                            submitting ||
                            !practiceId ||
                            !fabricId ||
                            !folderValidated ||
                            !selectedFolder.trim()
                          }
                          className="h-11 w-full rounded-lg bg-blue-700 font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {submitting ? "Registering VM..." : "Register VM"}
                        </button>
                      </>
                    )}
                  </form>
                </section>
              </div>
            )}

            {selectedVm && actionDialog && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
                <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-200 p-5">
                    <h2 className="text-xl font-bold text-slate-950">
                      {actionDialog === "details"
                        ? "Approved VM Details"
                        : actionDialog === "edit"
                          ? "Edit Approved VM"
                          : actionDialog === "disable"
                            ? "Disable Approved VM"
                            : "Enable Approved VM"}
                    </h2>

                    <button
                      type="button"
                      onClick={() => {
                        closeActionDialog();
                        resetForm();
                      }}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {actionDialog === "details" && (
                    <div className="space-y-5 p-6">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Exact VM Name
                        </p>

                        <p className="mt-1 font-mono font-bold text-slate-950">
                          {selectedVm.vm_system_name}
                        </p>
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Practice
                          </p>

                          <p className="mt-1 font-semibold text-slate-900">
                            {selectedVm.practice_name}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Stream
                          </p>

                          <p className="mt-1 font-semibold text-slate-900">
                            {selectedVm.fabric_name}
                          </p>
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Configuration Folder
                        </p>

                        <p className="mt-1 break-all font-mono text-sm text-slate-700">
                          {selectedVm.configuration_folder}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">VM Commands</p>
                        {(selectedVm.creation_commands ?? selectedVm.creationCommands ?? []).length === 0 ? <p className="mt-1 text-sm text-slate-500">No commands configured.</p> : <ol className="mt-2 space-y-2">{(selectedVm.creation_commands ?? selectedVm.creationCommands ?? []).map((command, index) => <li key={index} className="flex gap-2"><span className="text-xs font-bold text-slate-500">{index + 1}.</span><code className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded bg-slate-950 p-2 text-xs text-emerald-300">{command}</code></li>)}</ol>}
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          State File
                        </p>

                        <p className="mt-1 break-all font-mono text-sm text-slate-700">
                          {selectedVm.state_file || "Not available"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Status
                        </p>

                        <p className="mt-1 font-bold text-slate-900">
                          {selectedVm.enabled === 1 ? "ENABLED" : "DISABLED"}
                        </p>
                      </div>
                    </div>
                  )}

                  {actionDialog === "edit" && (
                    <form onSubmit={saveVmChanges} className="space-y-5 p-6">
                      <label className="block">
                        <span className="text-sm font-bold text-slate-700">
                          Practice
                        </span>

                        <select
                          required
                          value={practiceId}
                          onChange={(event) => {
                            setPracticeId(event.target.value);
                            setFabricId("");
                          }}
                          className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                        >
                          <option value="">Select Practice</option>

                          {practices.map((practice) => (
                            <option
                              key={practice.practice_id}
                              value={practice.practice_id}
                            >
                              {practice.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="text-sm font-bold text-slate-700">
                          Stream
                        </span>

                        <select
                          required
                          value={fabricId}
                          onChange={(event) => setFabricId(event.target.value)}
                          className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                        >
                          <option value="">Select Stream</option>

                          {availableFabrics.map((fabric) => (
                            <option
                              key={fabric.fabric_id}
                              value={fabric.fabric_id}
                            >
                              {fabric.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="text-sm font-bold text-slate-700">
                          Exact VM Name
                        </span>

                        <input
                          required
                          value={exactVmName}
                          onChange={(event) =>
                            setExactVmName(event.target.value)
                          }
                          className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4 font-mono"
                        />
                      </label>

                      <div>
                        <p className="text-sm font-bold text-slate-700">
                          VM Configuration Folder
                        </p>

                        <div className="mt-2 flex gap-2">
                          <input
                            readOnly
                            value={selectedFolder}
                            className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-4 text-sm"
                          />

                          <button
                            type="button"
                            onClick={openFolderBrowser}
                            className="h-11 rounded-lg bg-slate-900 px-4 font-bold text-white"
                          >
                            Browse Mac Mini
                          </button>
                        </div>
                      </div>

                      
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">VM Commands</p>
                      <p className="mt-1 text-xs text-slate-500">Enter commands one by one in run order. Maximum 10.</p>
                    </div>
                    <button type="button" disabled={vmCommands.length >= 10} onClick={() => setVmCommands((current) => [...current, ""])} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">Add Command</button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {vmCommands.map((command, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="flex h-11 w-7 items-center justify-center text-sm font-bold text-slate-500">{index + 1}.</span>
                        <textarea required rows={2} maxLength={2000} value={command} onChange={(event) => setVmCommands((current) => current.map((item, commandIndex) => commandIndex === index ? event.target.value : item))} placeholder={`Enter command ${index + 1}`} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm" />
                        <button type="button" disabled={vmCommands.length === 1} onClick={() => setVmCommands((current) => current.filter((_item, commandIndex) => commandIndex !== index))} className="h-11 rounded-lg border border-red-200 bg-white px-3 text-xs font-bold text-red-700 disabled:opacity-40">Remove</button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-right text-xs font-semibold text-slate-500">{vmCommands.length} / 10 commands</p>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        VM Deletion Commands
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Commands run in order when the booking ends. Maximum 10.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={deletionCommands.length >= 10}
                      onClick={() =>
                        setDeletionCommands(current =>
                          [...current, ""]
                        )
                      }
                      className="rounded-lg bg-rose-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"
                    >
                      Add Command
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {deletionCommands.map((command, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="flex h-11 w-7 items-center justify-center text-sm font-bold text-slate-500">
                          {index + 1}.
                        </span>

                        <textarea
                          required
                          rows={2}
                          maxLength={2000}
                          value={command}
                          onChange={event =>
                            setDeletionCommands(current =>
                              current.map((item, commandIndex) =>
                                commandIndex === index
                                  ? event.target.value
                                  : item
                              )
                            )
                          }
                          placeholder={`Deletion command ${index + 1}`}
                          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                        />

                        <button
                          type="button"
                          disabled={deletionCommands.length === 1}
                          onClick={() =>
                            setDeletionCommands(current =>
                              current.filter(
                                (_item, commandIndex) =>
                                  commandIndex !== index
                              )
                            )
                          }
                          className="h-11 rounded-lg border border-red-200 bg-white px-3 text-xs font-bold text-red-700 disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 text-right text-xs font-semibold text-slate-500">
                    {deletionCommands.length} / 10 deletion commands
                  </p>
                </div>


                <button
                        disabled={
                          submitting ||
                          !practiceId ||
                          !fabricId ||
                          !exactVmName.trim() ||
                          !selectedFolder ||
                          !folderValidated
                        }
                        className="h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:opacity-50"
                      >
                        {submitting ? "Saving Changes..." : "Save Changes"}
                      </button>
                    </form>
                  )}

                  {(actionDialog === "disable" ||
                    actionDialog === "enable") && (
                    <div className="p-6">
                      <p className="text-sm leading-6 text-slate-600">
                        {actionDialog === "disable"
                          ? "Disabled VMs are hidden from future User bookings. Existing records and audit history remain available."
                          : "The Mac Mini Terraform folder will be validated before this VM is enabled again."}
                      </p>

                      <label className="mt-5 block">
                        <span className="text-sm font-bold text-slate-700">
                          Reason
                        </span>

                        <textarea
                          rows={4}
                          value={actionReason}
                          onChange={(event) =>
                            setActionReason(event.target.value)
                          }
                          className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                          placeholder="Enter the reason for this change"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={submitting || actionReason.trim().length < 3}
                        onClick={changeVmStatus}
                        className={[
                          "mt-5 h-11 w-full rounded-lg font-bold text-white disabled:opacity-50",
                          actionDialog === "disable"
                            ? "bg-amber-700"
                            : "bg-emerald-700",
                        ].join(" ")}
                      >
                        {submitting
                          ? "Processing..."
                          : actionDialog === "disable"
                            ? "Disable Approved VM"
                            : "Enable Approved VM"}
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {browserOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
                <section className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-200 p-5">
                    <div>
                      <h2 className="text-xl font-bold text-slate-950">
                        Browse All Mac Mini Folders
                      </h2>

                      <p className="mt-1 text-sm text-slate-500">
                        Browse folders and files on the Mac Mini, then select
                        the folder containing the Terraform configuration.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBrowserOpen(false)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {!browserData ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {roots.map((root) => (
                          <button
                            key={root.path}
                            type="button"
                            onClick={() => browseFolder(root.path)}
                            className="flex items-center gap-3 rounded-lg border border-slate-200 p-4 text-left hover:border-blue-400 hover:bg-blue-50"
                          >
                            <Folder className="h-6 w-6 text-blue-700" />

                            <div className="min-w-0">
                              <p className="font-bold text-slate-900">
                                {root.name}
                              </p>

                              {Boolean(root.terraformFiles?.length) && (
                                <div className="mt-3">
                                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                    Terraform files
                                  </p>

                                  <div className="mt-2 flex flex-wrap gap-2">
                                    {root.terraformFiles?.map((fileName) => (
                                      <span
                                        key={fileName}
                                        className="rounded-md bg-blue-50 px-2 py-1 font-mono text-xs font-semibold text-blue-800"
                                      >
                                        {fileName}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {Boolean(root.detectedVmNames?.length) && (
                                <div className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                                  <span className="font-bold">
                                    Detected VM:
                                  </span>{" "}
                                  {root.detectedVmNames
                                    ?.map((item) => item.name)
                                    .join(", ")}
                                </div>
                              )}

                              {!root.detectedVmNames?.length &&
                                Boolean(root.unresolvedVmNames?.length) && (
                                  <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                    VM name uses a Terraform expression and
                                    requires confirmation.
                                  </div>
                                )}

                              <p className="mt-1 truncate text-xs text-slate-500">
                                {root.path}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <>
                        <div className="rounded-lg bg-slate-100 p-3 font-mono text-xs text-slate-700">
                          {browserData.currentPath}
                        </div>

                        {browserData.parentPath && (
                          <button
                            type="button"
                            onClick={() =>
                              browseFolder(browserData.parentPath || "")
                            }
                            className="mt-4 flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 font-bold text-slate-700"
                          >
                            <ChevronLeft className="h-4 w-4" />
                            Parent folder
                          </button>
                        )}

                        <div className="mt-4 space-y-2">
                          {browserData.directories.map((directory) => (
                            <div
                              key={directory.path}
                              className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 hover:border-blue-400 hover:bg-blue-50"
                            >
                              <button
                                type="button"
                                onClick={() => browseFolder(directory.path)}
                                disabled={browserLoading}
                                className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-wait disabled:opacity-60"
                                title={`Open ${directory.name}`}
                              >
                                <Folder className="h-5 w-5 shrink-0 text-blue-700" />

                                <span className="truncate font-semibold text-slate-800">
                                  {directory.name}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => selectFolder(directory.path)}
                                disabled={browserLoading}
                                className="shrink-0 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-50"
                              >
                                Select
                              </button>

                              <button
                                type="button"
                                onClick={() => browseFolder(directory.path)}
                                disabled={browserLoading}
                                className="shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-white disabled:cursor-wait disabled:opacity-50"
                              >
                                Open
                              </button>
                            </div>
                          ))}

                          {browserData.directories.length === 0 && (
                            <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
                              No readable subfolders.
                            </p>
                          )}
                        </div>

                        {browserData.files.length > 0 && (
                          <div className="mt-5">
                            <h3 className="text-sm font-bold text-slate-700">
                              Files
                            </h3>

                            <div className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200">
                              {browserData.files.map((file) => (
                                <div
                                  key={file.path}
                                  className="flex items-center justify-between gap-3 p-3"
                                >
                                  <span className="break-all font-mono text-xs text-slate-700">
                                    {file.name}
                                  </span>

                                  {file.hidden && (
                                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
                                      HIDDEN
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div
                          className={[
                            "mt-5 rounded-lg border p-4 text-sm",
                            browserData.selectable
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-amber-200 bg-amber-50 text-amber-900",
                          ].join(" ")}
                        >
                          {browserData.selectable
                            ? `VM detected: ${browserData.detectedVmNames.map((item) => item.name).join(", ")}`
                            : browserData.containsTerraformConfiguration
                              ? "Terraform files were found, but an exact Multipass VM name could not be resolved."
                              : "This folder does not contain a Terraform .tf file."}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex justify-end gap-3 border-t border-slate-200 p-5">
                    <button
                      type="button"
                      onClick={() => setBrowserOpen(false)}
                      className="h-10 rounded-lg border border-slate-300 px-4 font-bold text-slate-700"
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      disabled={!browserData || browserLoading}
                      onClick={selectCurrentFolder}
                      className="h-10 rounded-lg bg-blue-700 px-5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Select This Folder
                    </button>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </AdminPageTabs>
    </>
  );
}

