import {
  Ban,
  CheckCircle2,
  Copy,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { AdminResourcePage } from "../utils/adminPages";

type AdminManagementWorkspaceProps = {
  page: AdminResourcePage;
  /** Lets a Practice open its Streams page. */
  onNavigate?: (page: "fabrics") => void;
};

type ApiObject = Record<string, unknown>;

type ApiResult = {
  message?: string;
  detail?: string | string[];
  temporaryPassword?: string;
  emailSubmitted?: boolean;
  practices?: ApiObject[];
  users?: ApiObject[];
  projects?: ApiObject[];
  fabrics?: ApiObject[];
  templates?: ApiObject[];
};

type FormState = {
  name: string;
  description: string;
  email: string;
  fullName: string;
  practiceId: string;
  projectId: string;
  fabricId: string;
  maximumTemplates: string;
  defaultDeletionTime: string;
  displayName: string;
  terraformFolder: string;
  terraformStatePath: string;
  expectedVmName: string;
};

const emptyForm: FormState = {
  name: "",
  description: "",
  email: "",
  fullName: "",
  practiceId: "",
  projectId: "",
  fabricId: "",
  maximumTemplates: "10",
  defaultDeletionTime: "18:00",
  displayName: "",
  terraformFolder: "",
  terraformStatePath: "",
  expectedVmName: "",
};

const configuration: Record<
  AdminResourcePage,
  {
    title: string;
    description: string;
    endpoint: string;
    responseKey: "practices" | "users" | "projects" | "fabrics" | "templates";
    createLabel: string;
  }
> = {
  practices: {
    title: "Practices",
    description: "Create and manage operational Practices.",
    endpoint: "/api/admin/practices",
    responseKey: "practices",
    createLabel: "Create Practice",
  },
  users: {
    title: "Users",
    description: "Create User accounts and assign each User to a Practice.",
    endpoint: "/api/admin/users",
    responseKey: "users",
    createLabel: "Create User",
  },
  projects: {
    title: "Projects",
    description: "Create Projects under operational Practices.",
    endpoint: "/api/admin/projects",
    responseKey: "projects",
    createLabel: "Create Project",
  },
  fabrics: {
    title: "Fabrics",
    description: "Create Fabrics and configure approved template capacity.",
    endpoint: "/api/admin/fabrics",
    responseKey: "fabrics",
    createLabel: "Create Fabric",
  },
  templates: {
    title: "Terraform Templates",
    description:
      "Register approved Terraform folders without executing Terraform.",
    endpoint: "/api/admin/templates",
    responseKey: "templates",
    createLabel: "Register Template",
  },
};

function readString(item: ApiObject, ...keys: string[]) {
  for (const key of keys) {
    const value = item[key];

    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
  }

  return "";
}

async function readResponse(response: Response): Promise<ApiResult> {
  const body = await response.text();

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as ApiResult;
  } catch {
    return {
      detail: body.trim() || `Request failed with HTTP ${response.status}`,
    };
  }
}

function errorMessage(result: ApiResult, fallback: string) {
  if (Array.isArray(result.detail)) {
    return result.detail.join(" ");
  }

  return result.detail || fallback;
}

function StatusBadge({
  enabled,
  status,
}: {
  enabled?: unknown;
  status?: unknown;
}) {
  const active =
    typeof enabled === "number"
      ? enabled === 1
      : String(status || "ACTIVE").toUpperCase() === "ACTIVE";

  return (
    <span
      className={[
        "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
        active
          ? "bg-emerald-100 text-emerald-800"
          : "bg-amber-100 text-amber-800",
      ].join(" ")}
    >
      {active ? "ACTIVE" : "DISABLED"}
    </span>
  );
}

export function AdminManagementWorkspace({
  page,
  onNavigate,
}: AdminManagementWorkspaceProps) {
  const config = configuration[page];

  const [items, setItems] = useState<ApiObject[]>([]);

  const [practices, setPractices] = useState<ApiObject[]>([]);
  // Streams and bookings per Practice, shown as counts on the Practices list.
  const [practiceStats, setPracticeStats] = useState<
    Record<string, { streams: number; bookings: number }>
  >({});

  const [projects, setProjects] = useState<ApiObject[]>([]);

  const [fabrics, setFabrics] = useState<ApiObject[]>([]);

  const [form, setForm] = useState<FormState>(emptyForm);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);

  const [editingPracticeId, setEditingPracticeId] = useState("");

  const [practiceActionSubmitting, setPracticeActionSubmitting] =
    useState(false);

  const [statusTarget, setStatusTarget] = useState<ApiObject | null>(null);

  const [statusReason, setStatusReason] = useState("");

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [temporaryPassword, setTemporaryPassword] = useState("");

  const updateForm = useCallback((key: keyof FormState, value: string) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }, []);

  const requestList = useCallback(
    async (endpoint: string, key: "practices" | "projects" | "fabrics") => {
      const response = await fetch(endpoint, {
        credentials: "include",
      });

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(errorMessage(result, `Unable to load ${key}.`));
      }

      return result[key] || [];
    },
    [],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const query =
        page === "users" && search.trim()
          ? `?search=${encodeURIComponent(search.trim())}`
          : "";

      const response = await fetch(`${config.endpoint}${query}`, {
        credentials: "include",
      });

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          errorMessage(result, `Unable to load ${config.title}.`),
        );
      }

      setItems(result[config.responseKey] || []);

      if (page === "practices") {
        try {
          const streamResponse = await fetch("/api/admin/streams", {
            credentials: "include",
          });
          if (streamResponse.ok) {
            const streamData = (await streamResponse.json()) as {
              streams?: Array<{
                practiceId?: string;
                status?: string;
                activeBookingCount?: number;
              }>;
            };
            const stats: Record<string, { streams: number; bookings: number }> = {};
            for (const stream of streamData.streams || []) {
              if (!stream.practiceId) continue;
              const row = (stats[stream.practiceId] ||= { streams: 0, bookings: 0 });
              row.streams += 1;
              row.bookings += stream.activeBookingCount || 0;
            }
            setPracticeStats(stats);
          }
        } catch {
          /* counts are optional; the list still loads without them */
        }
      }

      if (page !== "practices") {
        setPractices(await requestList("/api/admin/practices", "practices"));
      }

      if (page === "fabrics" || page === "templates") {
        setProjects(await requestList("/api/admin/projects", "projects"));
      }

      if (page === "templates") {
        setFabrics(await requestList("/api/admin/fabrics", "fabrics"));
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : `Unable to load ${config.title}.`,
      );
    } finally {
      setLoading(false);
    }
  }, [config, page, requestList, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadData]);

  const filteredProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          !form.practiceId ||
          readString(project, "practice_id", "practiceId") === form.practiceId,
      ),
    [form.practiceId, projects],
  );

  const filteredFabrics = useMemo(
    () =>
      fabrics.filter(
        (fabric) =>
          (!form.practiceId ||
            readString(fabric, "practice_id", "practiceId") ===
              form.practiceId) &&
          (!form.projectId ||
            readString(fabric, "project_id", "projectId") === form.projectId),
      ),
    [fabrics, form.practiceId, form.projectId],
  );

  function closeDialog() {
    setDialogOpen(false);
    setEditingPracticeId("");
    setForm(emptyForm);
    setTemporaryPassword("");
  }

  function openPracticeEdit(item: ApiObject) {
    const practiceId = readString(item, "practice_id", "practiceId");

    setEditingPracticeId(practiceId);

    setForm({
      ...emptyForm,
      name: readString(item, "name"),
      description: readString(item, "description"),
    });

    setError("");
    setSuccess("");
    setTemporaryPassword("");
    setDialogOpen(true);
  }

  function changePracticeStatus(item: ApiObject) {
    setError("");
    setSuccess("");
    setStatusReason("");
    setStatusTarget(item);
  }

  function closeStatusDialog() {
    if (practiceActionSubmitting) {
      return;
    }

    setStatusTarget(null);
    setStatusReason("");
  }

  async function confirmPracticeStatusChange() {
    if (!statusTarget) {
      return;
    }

    const item = statusTarget;

    const practiceId = readString(item, "practice_id", "practiceId");

    const currentStatus = readString(item, "status").toUpperCase();

    const action = currentStatus === "ACTIVE" ? "disable" : "reactivate";

    const actionLabel = action === "disable" ? "disable" : "enable";

    const reason = statusReason;

    if (reason.trim().length < 3) {
      setError("Enter a reason containing at least 3 characters.");
      return;
    }

    setPracticeActionSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/practices/${practiceId}/` + action,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reason: reason.trim(),
          }),
        },
      );

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          errorMessage(result, `Unable to ${actionLabel} ` + "Practice."),
        );
      }

      setSuccess(
        result.message || `Practice ${actionLabel}d ` + "successfully.",
      );

      setStatusTarget(null);
      setStatusReason("");

      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : `Unable to ${actionLabel} ` + "Practice.",
      );
    } finally {
      setPracticeActionSubmitting(false);
    }
  }

  function createPayload() {
    if (page === "practices") {
      return {
        name: form.name.trim(),
        description: form.description.trim() || null,
      };
    }

    if (page === "users") {
      return {
        full_name: form.fullName.trim(),
        email: form.email.trim(),
        practice_id: form.practiceId,
      };
    }

    if (page === "projects") {
      return {
        practice_id: form.practiceId,
        name: form.name.trim(),
        description: form.description.trim() || null,
      };
    }

    if (page === "fabrics") {
      return {
        practice_id: form.practiceId,
        project_id: form.projectId,
        name: form.name.trim(),
        description: form.description.trim() || null,
        maximum_templates: Number(form.maximumTemplates),
        default_deletion_time: form.defaultDeletionTime,
      };
    }

    return {
      practice_id: form.practiceId,
      project_id: form.projectId,
      fabric_id: form.fabricId,
      display_name: form.displayName.trim(),
      terraform_folder: form.terraformFolder.trim(),
      terraform_state_path: form.terraformStatePath.trim() || null,
      expected_vm_name: form.expectedVmName.trim(),
    };
  }

  async function createItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSubmitting(true);
    setError("");
    setSuccess("");
    setTemporaryPassword("");

    try {
      const editingPractice =
        page === "practices" && Boolean(editingPracticeId);

      const requestEndpoint = editingPractice
        ? `${config.endpoint}/` + editingPracticeId
        : config.endpoint;

      const response = await fetch(requestEndpoint, {
        method: editingPractice ? "PUT" : "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(createPayload()),
      });

      const result = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          errorMessage(
            result,
            page === "practices" && editingPracticeId
              ? "Unable to update Practice."
              : `Unable to create ${config.title}.`,
          ),
        );
      }

      setSuccess(
        result.message ||
          (page === "practices" && editingPracticeId
            ? "Practice updated successfully."
            : `${config.title} created successfully.`),
      );

      if (result.temporaryPassword) {
        setTemporaryPassword(result.temporaryPassword);
      } else {
        closeDialog();
      }

      await loadData();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : `Unable to create ${config.title}.`,
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyPassword() {
    if (!temporaryPassword) {
      return;
    }

    await navigator.clipboard.writeText(temporaryPassword);

    setSuccess(
      "Temporary password copied. It will not be displayed again after closing the dialog.",
    );
  }

  function itemTitle(item: ApiObject) {
    return readString(
      item,
      "full_name",
      "display_name",
      "name",
      "email",
      "vm_name",
    );
  }

  function itemSubtitle(item: ApiObject) {
    if (page === "users") {
      return [readString(item, "email"), readString(item, "practice_name")]
        .filter(Boolean)
        .join("  •  ");
    }

    if (page === "projects") {
      return readString(item, "practice_name");
    }

    if (page === "fabrics") {
      return [
        readString(item, "practice_name"),
        readString(item, "project_name"),
      ]
        .filter(Boolean)
        .join("  •  ");
    }

    if (page === "templates") {
      return [
        readString(item, "fabric_name"),
        readString(item, "expected_vm_name"),
      ]
        .filter(Boolean)
        .join("  •  ");
    }

    return readString(item, "description");
  }

  return (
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
            <h2 className="text-lg font-bold text-slate-950">{config.title}</h2>

            <p className="mt-1 text-sm text-slate-600">{config.description}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setForm(emptyForm);
              setTemporaryPassword("");
              setDialogOpen(true);
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800"
          >
            <Plus className="h-5 w-5" />
            {config.createLabel}
          </button>
        </div>

        <div className="flex gap-3 border-b border-slate-200 p-5">
          {page === "users" && (
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 pl-10 pr-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                placeholder="Search users"
              />
            </div>
          )}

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
            Loading {config.title}...
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-bold text-slate-800">
              No {config.title.toLowerCase()} found
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Use {config.createLabel} to create the first record.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {items.map((item, index) => (
              <article
                key={
                  readString(
                    item,
                    "practice_id",
                    "user_id",
                    "project_id",
                    "fabric_id",
                    "template_id",
                  ) || String(index)
                }
                className="flex flex-col gap-4 p-5 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-slate-950">
                    {itemTitle(item)}
                  </h3>

                  {page === "practices" ? (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                      <button
                        type="button"
                        title="Open this Practice's Streams"
                        onClick={() => {
                          try {
                            sessionStorage.setItem(
                              "fabric-control-streams-practice",
                              readString(item, "practice_id"),
                            );
                          } catch {
                            /* the Streams page then simply shows every Stream */
                          }
                          onNavigate?.("fabrics");
                        }}
                        className="rounded-full bg-violet-50 px-3 py-1 text-violet-800 underline-offset-2 hover:bg-violet-100 hover:underline"
                      >
                        {practiceStats[readString(item, "practice_id")]?.streams ?? 0} Streams →
                      </button>
                      <span className="rounded-full bg-pink-50 px-3 py-1 text-pink-800">
                        {practiceStats[readString(item, "practice_id")]?.bookings ?? 0} Active bookings
                      </span>
                      {itemSubtitle(item) && (
                        <span className="text-slate-600">{itemSubtitle(item)}</span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 break-all text-sm text-slate-600">
                      {itemSubtitle(item) || "-"}
                    </p>
                  )}

                  {page === "templates" && (
                    <p className="mt-2 break-all font-mono text-xs text-slate-500">
                      {readString(item, "terraform_folder")}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={item.status} enabled={item.enabled} />

                  {page === "practices" && (
                    <>
                      <button
                        type="button"
                        title="Edit Practice"
                        aria-label={`Edit ${itemTitle(item)}`}
                        onClick={() => openPracticeEdit(item)}
                        className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        disabled={practiceActionSubmitting}
                        title={
                          readString(item, "status").toUpperCase() === "ACTIVE"
                            ? "Disable Practice"
                            : "Enable Practice"
                        }
                        aria-label={
                          readString(item, "status").toUpperCase() === "ACTIVE"
                            ? `Disable ` + itemTitle(item)
                            : `Enable ` + itemTitle(item)
                        }
                        onClick={() => changePracticeStatus(item)}
                        className={[
                          "rounded-lg border p-2 disabled:opacity-50",
                          readString(item, "status").toUpperCase() === "ACTIVE"
                            ? "border-red-300 " +
                              "text-red-700 " +
                              "hover:bg-red-50"
                            : "border-emerald-300 " +
                              "text-emerald-700 " +
                              "hover:bg-emerald-50",
                        ].join(" ")}
                      >
                        {readString(item, "status").toUpperCase() ===
                        "ACTIVE" ? (
                          <Ban className="h-4 w-4" />
                        ) : (
                          <RotateCcw className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-xl font-bold text-slate-950">
                {page === "practices" && editingPracticeId
                  ? "Edit Practice"
                  : config.createLabel}
              </h2>

              <button
                type="button"
                onClick={closeDialog}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={createItem} className="space-y-5 p-6">
              {page === "users" && (
                <>
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Full name
                    </span>

                    <input
                      required
                      value={form.fullName}
                      onChange={(event) =>
                        updateForm("fullName", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Email
                    </span>

                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        updateForm("email", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>
                </>
              )}

              {["practices", "projects", "fabrics"].includes(page) && (
                <>
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Name
                    </span>

                    <input
                      required
                      value={form.name}
                      onChange={(event) =>
                        updateForm("name", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Description
                    </span>

                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(event) =>
                        updateForm("description", event.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 p-4"
                    />
                  </label>
                </>
              )}

              {page !== "practices" && (
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Practice
                  </span>

                  <select
                    required
                    value={form.practiceId}
                    onChange={(event) => {
                      updateForm("practiceId", event.target.value);
                      updateForm("projectId", "");
                      updateForm("fabricId", "");
                    }}
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="">Select Practice</option>

                    {practices
                      .filter((item) => readString(item, "status") === "ACTIVE")
                      .map((item) => (
                        <option
                          key={readString(item, "practice_id")}
                          value={readString(item, "practice_id")}
                        >
                          {readString(item, "name")}
                        </option>
                      ))}
                  </select>
                </label>
              )}

              {(page === "fabrics" || page === "templates") && (
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">
                    Project
                  </span>

                  <select
                    required
                    value={form.projectId}
                    onChange={(event) => {
                      updateForm("projectId", event.target.value);
                      updateForm("fabricId", "");
                    }}
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="">Select Project</option>

                    {filteredProjects.map((item) => (
                      <option
                        key={readString(item, "project_id")}
                        value={readString(item, "project_id")}
                      >
                        {readString(item, "name")}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {page === "fabrics" && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Maximum templates
                    </span>

                    <input
                      required
                      type="number"
                      min="1"
                      max="10"
                      value={form.maximumTemplates}
                      onChange={(event) =>
                        updateForm("maximumTemplates", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Default deletion time
                    </span>

                    <input
                      required
                      type="time"
                      value={form.defaultDeletionTime}
                      onChange={(event) =>
                        updateForm("defaultDeletionTime", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>
                </div>
              )}

              {page === "templates" && (
                <>
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Fabric
                    </span>

                    <select
                      required
                      value={form.fabricId}
                      onChange={(event) =>
                        updateForm("fabricId", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    >
                      <option value="">Select Fabric</option>

                      {filteredFabrics.map((item) => (
                        <option
                          key={readString(item, "fabric_id")}
                          value={readString(item, "fabric_id")}
                        >
                          {readString(item, "name")}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Display name
                    </span>

                    <input
                      required
                      value={form.displayName}
                      onChange={(event) =>
                        updateForm("displayName", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Approved Terraform folder
                    </span>

                    <input
                      required
                      value={form.terraformFolder}
                      onChange={(event) =>
                        updateForm("terraformFolder", event.target.value)
                      }
                      placeholder="/Users/.../terraform/folder"
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Terraform state path
                    </span>

                    <input
                      value={form.terraformStatePath}
                      onChange={(event) =>
                        updateForm("terraformStatePath", event.target.value)
                      }
                      placeholder="/Users/.../terraform.tfstate"
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Expected VM name
                    </span>

                    <input
                      required
                      value={form.expectedVmName}
                      onChange={(event) =>
                        updateForm("expectedVmName", event.target.value)
                      }
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>
                </>
              )}

              {temporaryPassword && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-bold text-amber-900">
                    Temporary password
                  </p>

                  <div className="mt-2 flex gap-2">
                    <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-slate-950 px-4 py-3 text-sm text-white">
                      {temporaryPassword}
                    </code>

                    <button
                      type="button"
                      onClick={copyPassword}
                      className="rounded-lg border border-slate-300 bg-white px-4"
                    >
                      <Copy className="h-5 w-5" />
                    </button>
                  </div>

                  <p className="mt-2 text-xs leading-5 text-amber-900">
                    This password is displayed once. Securely deliver it before
                    closing.
                  </p>
                </div>
              )}

              {!temporaryPassword && (
                <button
                  disabled={submitting}
                  className="h-11 w-full rounded-lg bg-blue-700 px-5 font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {submitting ? "Saving..." : config.createLabel}
                </button>
              )}
            </form>
          </section>
        </div>
      )}

      {statusTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <section className="w-full max-w-md rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-xl font-bold text-slate-950">
                {readString(statusTarget, "status").toUpperCase() === "ACTIVE"
                  ? "Disable Practice"
                  : "Enable Practice"}
              </h2>

              <button
                type="button"
                onClick={closeStatusDialog}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <p className="text-sm leading-6 text-slate-600">
                Enter the reason to{" "}
                {readString(statusTarget, "status").toUpperCase() === "ACTIVE"
                  ? "disable"
                  : "enable"}{" "}
                Practice &quot;{itemTitle(statusTarget)}&quot;.
              </p>

              <label className="block">
                <span className="text-sm font-bold text-slate-700">Reason</span>

                <textarea
                  rows={4}
                  value={statusReason}
                  onChange={(event) => setStatusReason(event.target.value)}
                  placeholder="Enter reason"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-4 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                />
              </label>

              {error && (
                <p className="text-sm font-semibold text-red-600">{error}</p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeStatusDialog}
                  disabled={practiceActionSubmitting}
                  className="h-11 flex-1 rounded-lg border border-slate-300 px-5 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => void confirmPracticeStatusChange()}
                  disabled={
                    practiceActionSubmitting || statusReason.trim().length < 3
                  }
                  className={[
                    "h-11 flex-1 rounded-lg px-5 font-bold text-white disabled:opacity-50",
                    readString(statusTarget, "status").toUpperCase() ===
                    "ACTIVE"
                      ? "bg-red-700 hover:bg-red-800"
                      : "bg-emerald-700 hover:bg-emerald-800",
                  ].join(" ")}
                >
                  {practiceActionSubmitting ? "Processing..." : "Confirm"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
