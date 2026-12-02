import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import {
  AdminPageTabs,
  type AdminPageTab,
} from "../components/admin/AdminPageTabs";
import { PageLog } from "../components/admin/PageLog";

type Stream = {
  streamId: string;
  name: string;
};

type AssignmentOption = {
  practiceId: string;
  name: string;
  description?: string;
  streams: Stream[];
};

type AssignmentLevel = "PRIMARY" | "SECONDARY" | "TERTIARY";

type UserVmAccess = {
  templateId: string;
  displayName: string;
  vmName: string;
  expectedVmName?: string;
  terraformFolder: string;
};

type ApprovedVmTemplate = {
  templateId: string;
  streamId: string;
  practiceId: string;
  practiceName: string;
  streamName: string;
  displayName: string;
  vmName: string;
  terraformFolder: string;
  enabled: boolean;
};

type UserStream = {
  streamId: string;
  practiceId: string;
  practiceName: string;
  name: string;
  vms: UserVmAccess[];
  assignmentLevel: AssignmentLevel | null;
};

type UserRecord = {
  userId: string;
  fullName: string;
  email: string;
  status: string;
  mustChangePassword: boolean;
  createdAt?: string;
  updatedAt?: string;
  practices: Array<{
    practiceId: string;
    name: string;
  }>;
  streams: UserStream[];
};

type UserAssignment = {
  practiceId: string;
  practiceName: string;
  streamId: string;
  streamName: string;
  assignmentLevel: AssignmentLevel | null;
};

type DialogMode =
  | "create"
  | "details"
  | "edit"
  | "reset"
  | "disable"
  | "reactivate"
  | "delete"
  | null;

type ApiResponse = {
  message?: string;
  detail?: string | Array<Record<string, unknown>>;
  temporaryPassword?: string;
  users?: UserRecord[];
  practices?: AssignmentOption[];
  templates?: Array<Record<string, unknown>>;
};

async function readJson(response: Response): Promise<ApiResponse> {
  const body = await response.text();

  if (!(body ?? "").trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as ApiResponse;
  } catch {
    return {
      detail:
        (body ?? "").trim() || `Request failed with HTTP ${response.status}.`,
    };
  }
}

function errorMessage(response: ApiResponse, fallback: string) {
  if (typeof response.detail === "string") {
    return response.detail;
  }

  if (Array.isArray(response.detail)) {
    return response.detail.map((item) => JSON.stringify(item)).join(" ");
  }

  return fallback;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value ?? "").trim());
}

function formatUserDateTime(value?: string) {
  if (!value) {
    return "Not available";
  }

  const normalized =
    value.includes("T") || value.endsWith("Z")
      ? value
      : `${value.replace(" ", "T")}Z`;

  const parsed = new Date(normalized);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function normalizedAccessName(value: string) {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function recordString(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "string" || typeof value === "number") {
      return String(value);
    }
  }

  return "";
}

function recordBoolean(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];

    if (typeof value === "boolean") {
      return value;
    }

    if (typeof value === "number") {
      return value === 1;
    }

    if (typeof value === "string") {
      return ["1", "true", "enabled", "active"].includes(value.toLowerCase());
    }
  }

  return true;
}

function normalizeUserRecord(value: unknown): UserRecord {
  const record =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const rows = Array.isArray(record.assignments)
    ? record.assignments
    : Array.isArray(record.assignedAccess)
      ? record.assignedAccess
      : Array.isArray(record.assigned_access)
        ? record.assigned_access
        : [];
  const streams: UserStream[] = rows
    .map((value) => {
      const row =
        value && typeof value === "object"
          ? (value as Record<string, unknown>)
          : {};
      const practice =
        row.practice && typeof row.practice === "object"
          ? (row.practice as Record<string, unknown>)
          : {};
      const stream =
        row.stream && typeof row.stream === "object"
          ? (row.stream as Record<string, unknown>)
          : {};
      const practiceId =
        recordString(row, "practiceId", "practice_id") ||
        recordString(practice, "practiceId", "practice_id");
      const practiceName =
        recordString(row, "practiceName", "practice_name") ||
        recordString(practice, "name");
      const streamId =
        recordString(row, "streamId", "stream_id", "fabricId", "fabric_id") ||
        recordString(stream, "streamId", "stream_id");
      const name =
        recordString(row, "streamName", "stream_name", "name") ||
        recordString(stream, "name");
      const rawLevel = recordString(row, "assignmentLevel", "assignment_level", "level").toUpperCase();
      const assignmentLevel = ["PRIMARY", "SECONDARY", "TERTIARY"].includes(rawLevel)
        ? (rawLevel as AssignmentLevel)
        : null;
      return { streamId, practiceId, practiceName, name, vms: [], assignmentLevel };
    })
    .filter((item) => item.practiceId && item.streamId);
  const practices = Array.from(
    new Map(
      streams.map((item) => [
        item.practiceId,
        { practiceId: item.practiceId, name: item.practiceName },
      ]),
    ).values(),
  );
  return {
    userId: recordString(record, "userId", "user_id"),
    fullName: recordString(record, "fullName", "full_name"),
    email: recordString(record, "email"),
    status: recordString(record, "status") || "ACTIVE",
    mustChangePassword: Boolean(
      record.mustChangePassword ?? record.must_change_password,
    ),
    createdAt: recordString(record, "createdAt", "created_at"),
    updatedAt: recordString(record, "updatedAt", "updated_at"),
    practices,
    streams,
  };
}

function normalizeApprovedVm(
  record: Record<string, unknown>,
): ApprovedVmTemplate {
  return {
    templateId: recordString(record, "templateId", "template_id", "id"),
    streamId: recordString(
      record,
      "streamId",
      "stream_id",
      "fabricId",
      "fabric_id",
    ),
    practiceId: recordString(record, "practiceId", "practice_id"),
    practiceName: recordString(record, "practiceName", "practice_name"),
    streamName: recordString(
      record,
      "streamName",
      "stream_name",
      "fabricName",
      "fabric_name",
    ),
    displayName: recordString(record, "displayName", "display_name", "name"),
    vmName: recordString(
      record,
      "vmName",
      "vm_name",
      "expectedVmName",
      "expected_vm_name",
    ),
    terraformFolder: recordString(
      record,
      "terraformFolder",
      "terraform_folder",
    ),
    enabled: recordBoolean(
      record,
      "enabled",
      "isEnabled",
      "is_enabled",
      "status",
    ),
  };
}

function assignmentLabel(level: AssignmentLevel | null) {
  if (!level) return "Default User";
  return `${level.charAt(0)}${level.slice(1).toLowerCase()} member`;
}
function assignmentBadgeClass(level: AssignmentLevel | null) {
  if (level === "PRIMARY") return "bg-emerald-100 text-emerald-800";
  if (level === "SECONDARY") return "bg-blue-100 text-blue-800";
  if (level === "TERTIARY") return "bg-violet-100 text-violet-800";
  return "bg-slate-100 text-slate-700";
}

export function AdminUsersPage() {
  const [activePageTab, setActivePageTab] = useState<AdminPageTab>("records");

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [options, setOptions] = useState<AssignmentOption[]>([]);

  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);

  const [mode, setMode] = useState<DialogMode>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  const [practiceId, setPracticeId] = useState("");
  const [streamId, setStreamId] = useState("");
  const [assignmentLevel, setAssignmentLevel] = useState<AssignmentLevel | "">("");

  const [assignments, setAssignments] = useState<UserAssignment[]>([]);

  const [reason, setReason] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [usersResponse, optionsResponse, templatesResponse] =
      await Promise.all([
        fetch("/api/admin/completion/users", {
          credentials: "include",
        }),
        fetch("/api/admin/completion/assignment-options", {
          credentials: "include",
        }),
        fetch("/api/admin/templates", {
          credentials: "include",
        }),
      ]);

    const usersBody = await readJson(usersResponse);

    const optionsBody = await readJson(optionsResponse);

    const templatesBody = await readJson(templatesResponse);

    if (!usersResponse.ok) {
      throw new Error(errorMessage(usersBody, "Unable to load Users."));
    }

    if (!optionsResponse.ok) {
      throw new Error(
        errorMessage(optionsBody, "Unable to load assignment options."),
      );
    }

    if (!templatesResponse.ok) {
      throw new Error(
        errorMessage(templatesBody, "Unable to load Approved VMs."),
      );
    }

    const approvedTemplates = (templatesBody.templates || [])
      .map((template) => normalizeApprovedVm(template))
      .filter((template) => template.enabled);

    const usersWithApprovedVms = (usersBody.users || [])
      .map((user) => normalizeUserRecord(user))
      .map((user) => ({
        ...user,
        streams: user.streams.map((stream) => {
          const normalizedPractice = normalizedAccessName(stream.practiceName);

          const normalizedStream = normalizedAccessName(stream.name);

          const matchingVms = approvedTemplates.filter((template) => {
            const idMatches =
              Boolean(template.streamId) &&
              template.streamId === stream.streamId;

            const namesMatch =
              normalizedAccessName(template.practiceName) ===
                normalizedPractice &&
              normalizedAccessName(template.streamName) === normalizedStream;

            return idMatches || namesMatch;
          });

          return {
            ...stream,
            vms: matchingVms.map((template) => ({
              templateId: template.templateId,
              displayName: template.displayName,
              vmName: template.vmName || template.displayName,
              terraformFolder: template.terraformFolder,
            })),
          };
        }),
      }));

    setUsers(usersWithApprovedVms);
    setOptions(optionsBody.practices || []);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((loadError) => {
        setMessage(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load users.",
        );
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [load]);

  const selectedPractice = useMemo(
    () => options.find((option) => option.practiceId === practiceId) || null,
    [options, practiceId],
  );

  const availableStreams = selectedPractice?.streams || [];

  const selectedExistingAssignment = assignments.find(
    (assignment) =>
      assignment.practiceId === practiceId && assignment.streamId === streamId,
  );

  const assignmentExists = Boolean(selectedExistingAssignment);

  const canAddAssignment = Boolean(practiceId) && Boolean(streamId);

  const canSaveUser =
    (fullName ?? "").trim().length >= 2 &&
    isValidEmail(email) &&
    assignments.length > 0 &&
    !submitting;

  function closeDialog() {
    setMode(null);
    setSelectedUser(null);
    setFullName("");
    setEmail("");
    setPracticeId("");
    setStreamId("");
    setAssignments([]);
    setReason("");
    setTemporaryPassword("");
    setMessage("");
    setSubmitting(false);
  }

  function openDialog(nextMode: DialogMode, user: UserRecord | null = null) {
    setMode(nextMode);
    setSelectedUser(user);
    setReason("");
    setTemporaryPassword("");
    setMessage("");
    setSubmitting(false);

    setFullName(user?.fullName || "");
    setEmail(user?.email || "");

    const existingAssignments: UserAssignment[] = (user?.streams || []).map(
      (stream) => ({
        practiceId: stream.practiceId,
        practiceName: stream.practiceName,
        streamId: stream.streamId,
        streamName: stream.name,
        assignmentLevel: stream.assignmentLevel,
      }),
    );

    setAssignments(existingAssignments);
    setPracticeId("");
    setStreamId("");
    setAssignmentLevel("");
  }

  function addAssignment() {
    if (!practiceId) {
      setMessage("Select a Practice.");
      return;
    }

    if (!streamId) {
      setMessage("Select a Stream under the selected Practice.");
      return;
    }

    const practice = options.find((option) => option.practiceId === practiceId);

    if (!practice) {
      setMessage("The selected Practice is unavailable.");
      return;
    }

    const stream = practice.streams.find((item) => item.streamId === streamId);

    if (!stream) {
      setMessage(
        "The selected Stream does not belong to the selected Practice.",
      );
      return;
    }

    const nextAssignment: UserAssignment = {
      practiceId: practice.practiceId,
      practiceName: practice.name,
      streamId: stream.streamId,
      streamName: stream.name,
      assignmentLevel: assignmentLevel || null,
    };

    setAssignments((current) => {
      const existingIndex = current.findIndex(
        (item) =>
          item.practiceId === practice.practiceId &&
          item.streamId === stream.streamId,
      );

      if (existingIndex === -1) {
        return [...current, nextAssignment];
      }

      return current.map((item, index) =>
        index === existingIndex ? nextAssignment : item,
      );
    });

    setMessage(
      assignmentExists
        ? "Assignment level updated. Save the User to apply this change."
        : "Practice and Stream assignment added. Save the User to apply this change.",
    );
    setStreamId("");
    setAssignmentLevel("");
  }

  function selectAssignmentForEditing(assignment: UserAssignment) {
    setPracticeId(assignment.practiceId);
    setStreamId(assignment.streamId);
    setAssignmentLevel(assignment.assignmentLevel || "");
    setMessage("Update the assignment level, then select Update assignment.");
  }

  function removeAssignment(assignment: UserAssignment) {
    setAssignments((current) =>
      current.filter(
        (item) =>
          !(
            item.practiceId === assignment.practiceId &&
            item.streamId === assignment.streamId
          ),
      ),
    );
  }

  function buildAssignmentPayload() {
    return assignments.map((assignment) => ({
      practiceId: assignment.practiceId,
      practice_id: assignment.practiceId,
      streamId: assignment.streamId,
      stream_id: assignment.streamId,
      assignmentLevel: assignment.assignmentLevel,
      assignment_level: assignment.assignmentLevel,
    }));
  }

  async function saveUser() {
    if (!canSaveUser) {
      if ((fullName ?? "").trim().length < 2) {
        setMessage("Enter a Full Name containing at least 2 characters.");
      } else if (!isValidEmail(email)) {
        setMessage("Enter a valid Email address.");
      } else if (assignments.length === 0) {
        setMessage("Add at least one Practice and Stream assignment.");
      }

      return;
    }

    setSubmitting(true);
    setMessage("");

    try {
      const createMode = mode === "create";

      const url = createMode
        ? "/api/admin/completion/users"
        : `/api/admin/completion/users/${selectedUser?.userId}`;

      const response = await fetch(url, {
        method: createMode ? "POST" : "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: (fullName ?? "").trim(),
          email: (email ?? "").trim(),
          assignments: buildAssignmentPayload(),
        }),
      });

      const body = await readJson(response);

      if (!response.ok) {
        throw new Error(
          errorMessage(
            body,
            createMode ? "Unable to create User." : "Unable to update User.",
          ),
        );
      }

      if (body.temporaryPassword) {
        setTemporaryPassword(body.temporaryPassword);
        setMessage(body.message || "User created successfully.");
      } else {
        await load();
        closeDialog();
      }
    } catch (saveError) {
      setMessage(
        saveError instanceof Error ? saveError.message : "Unable to save User.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function performAction() {
    if (!selectedUser || !mode) {
      return;
    }

    if ((reason ?? "").trim().length < 5) {
      setMessage("Enter a reason containing at least 5 characters.");
      return;
    }

    const actionName = mode === "reset" ? "reset-password" : mode;

    setSubmitting(true);
    setMessage("");

    try {
      const permanentlyDeleting = mode === "delete";

      const response = await fetch(
        permanentlyDeleting
          ? `/api/admin/completion/users/${
              selectedUser.userId
            }?reason=${encodeURIComponent((reason ?? "").trim())}`
          : `/api/admin/completion/users/${selectedUser.userId}/${actionName}`,
        {
          method: permanentlyDeleting ? "DELETE" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: permanentlyDeleting
            ? undefined
            : JSON.stringify({
                reason: (reason ?? "").trim(),
              }),
        },
      );

      const body = await readJson(response);

      if (!response.ok) {
        throw new Error(errorMessage(body, "Unable to complete User action."));
      }

      if (body.temporaryPassword) {
        setTemporaryPassword(body.temporaryPassword);
        setMessage(body.message || "Password reset successfully.");
      } else {
        await load();
        closeDialog();
      }
    } catch (actionError) {
      setMessage(
        actionError instanceof Error
          ? actionError.message
          : "Unable to complete User action.",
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
        recordsLabel="User Records"
      >
        {activePageTab === "page-log" ? (
          <PageLog pageKey="users" />
        ) : (
          <section className="rounded-xl border bg-white">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-lg font-bold">Users</h2>
                <p className="text-sm text-slate-600">
                  Assign each User to explicit Practices and Streams.
                </p>
              </div>

              <button
                type="button"
                onClick={() => openDialog("create")}
                className="flex gap-2 rounded-lg bg-blue-700 px-4 py-2 font-bold text-white"
              >
                <Plus />
                Create User
              </button>
            </div>

            {message && !mode && (
              <p className="m-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {message}
              </p>
            )}

            <div className="divide-y">
              {users.map((user) => (
                <div
                  key={user.userId}
                  className="flex items-center justify-between gap-4 p-5"
                >
                  <div className="min-w-0">
                    <b>{user.fullName}</b>

                    <p className="text-sm">{user.email}</p>

                    <div
                      data-user-card-timestamps="true"
                      className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500"
                    >
                      <span>
                        <b className="text-slate-700">Created At:</b>{" "}
                        {formatUserDateTime(user.createdAt)}
                      </span>

                      <span>
                        <b className="text-slate-700">Updated At:</b>{" "}
                        {formatUserDateTime(user.updatedAt)}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-blue-700">
                      {user.streams
                        .map(
                          (stream) => `${stream.practiceName} / ${stream.name} · ${assignmentLabel(stream.assignmentLevel)}`,
                        )
                        .join(", ") || "No Stream assigned"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">
                      {user.status}
                    </span>

                    <button
                      type="button"
                      title="View User"
                      onClick={() => openDialog("details", user)}
                    >
                      <Eye />
                    </button>

                    <button
                      type="button"
                      title="Edit User"
                      onClick={() => openDialog("edit", user)}
                    >
                      <Edit3 />
                    </button>

                    <button
                      type="button"
                      title="Reset Password"
                      onClick={() => openDialog("reset", user)}
                    >
                      <KeyRound />
                    </button>

                    {user.status === "ACTIVE" ? (
                      <button
                        type="button"
                        title="Disable User"
                        onClick={() => openDialog("disable", user)}
                      >
                        <Ban />
                      </button>
                    ) : user.status === "DISABLED" ? (
                      <button
                        type="button"
                        title="Reactivate User"
                        onClick={() => openDialog("reactivate", user)}
                      >
                        <RotateCcw />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      title="Delete User"
                      onClick={() => openDialog("delete", user)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </AdminPageTabs>

      {mode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-xl bg-white">
            <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <h2 className="text-xl font-bold">{mode.toUpperCase()} USER</h2>

              <button
                type="button"
                onClick={closeDialog}
                aria-label="Close User dialog"
              >
                <X />
              </button>
            </header>

            <div className="space-y-5 p-6">
              {message && (
                <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                  {message}
                </p>
              )}

              {(mode === "create" || mode === "edit") && (
                <>
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Full Name
                    </span>

                    <input
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Full name"
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">
                      Email
                    </span>

                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Email"
                      className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                    />
                  </label>

                  <section className="rounded-xl border border-slate-300 bg-slate-50 p-4">
                    <h3 className="font-bold text-slate-950">
                      Add Practice and Stream
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      Select a Practice first. The Stream list will show only
                      active Streams belonging to that Practice.
                    </p>

                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-sm font-bold text-slate-700">
                          Practice
                        </span>

                        <select
                          value={practiceId}
                          onChange={(event) => {
                            setPracticeId(event.target.value);
                            setStreamId("");
                            setMessage("");
                          }}
                          className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-4"
                        >
                          <option value="">Select Practice</option>

                          {options.map((practice) => (
                            <option
                              key={practice.practiceId}
                              value={practice.practiceId}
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
                          value={streamId}
                          disabled={!practiceId}
                          onChange={(event) => {
                            setStreamId(event.target.value);
                            setMessage("");
                          }}
                          className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-4 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          <option value="">
                            {practiceId
                              ? "Select Stream"
                              : "Select Practice first"}
                          </option>

                          {availableStreams.map((stream) => (
                            <option
                              key={stream.streamId}
                              value={stream.streamId}
                            >
                              {stream.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block sm:col-span-2">
                        <span className="text-sm font-bold text-slate-700">
                          Assignment level <span className="font-medium text-slate-500">(Optional)</span>
                        </span>
                        <select value={assignmentLevel} onChange={(event) => setAssignmentLevel(event.target.value as AssignmentLevel | "")} className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-4">
                          <option value="">Default User</option>
                          <option value="PRIMARY">Primary member</option>
                          <option value="SECONDARY">Secondary member</option>
                          <option value="TERTIARY">Tertiary member</option>
                        </select>
                        <span className="mt-1 block text-xs text-slate-500">This classification applies only to this Practice and Stream.</span>
                      </label>
                    </div>

                    {practiceId && availableStreams.length === 0 && (
                      <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                        The selected Practice has no active Streams.
                      </p>
                    )}

                    {assignmentExists && (
                      <p className="mt-3 rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-900">
                        This mapping already exists as <b>{assignmentLabel(selectedExistingAssignment?.assignmentLevel ?? null)}</b>.
                        Select a different level and choose <b>Update assignment</b> to change it.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={!canAddAssignment}
                      onClick={addAssignment}
                      className="mt-4 h-11 w-full rounded-lg bg-slate-900 px-5 font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {assignmentExists
                        ? "Update assignment"
                        : "Add Practice and Stream"}
                    </button>
                  </section>

                  <section className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-blue-950">
                          Assigned access
                        </h3>

                        <p className="mt-1 text-xs text-blue-800">
                          {assignments.length} Practice and Stream
                          assignment(s).
                        </p>
                      </div>
                    </div>

                    {assignments.length === 0 ? (
                      <p className="mt-4 rounded-lg border border-blue-200 bg-white p-4 text-sm text-slate-600">
                        No assignment added. Select a Practice and Stream above.
                      </p>
                    ) : (
                      <div className="mt-4 max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-2">
                        {assignments.map((assignment) => (
                          <div
                            key={`${assignment.practiceId}-${assignment.streamId}`}
                            className="flex items-center justify-between gap-4 rounded-lg border border-blue-200 bg-white p-3"
                          >
                            <div className="min-w-0">
                              <strong className="block truncate text-slate-950">
                                {assignment.practiceName}
                              </strong>

                              <span className="block truncate text-sm text-slate-600">
                                {assignment.streamName}
                              </span>
                              <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${assignmentBadgeClass(assignment.assignmentLevel)}`}>
                                {assignmentLabel(assignment.assignmentLevel)}
                              </span>
                            </div>

                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                onClick={() => selectAssignmentForEditing(assignment)}
                                className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
                              >
                                Change level
                              </button>

                              <button
                                type="button"
                                onClick={() => removeAssignment(assignment)}
                                className="rounded-lg border border-red-300 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <button
                    type="button"
                    disabled={!canSaveUser}
                    onClick={() => {
                      void saveUser();
                    }}
                    className="h-11 w-full rounded-lg bg-blue-700 font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting
                      ? mode === "create"
                        ? "Creating User..."
                        : "Updating User..."
                      : mode === "create"
                        ? "Create User"
                        : "Update User"}
                  </button>
                </>
              )}

              {mode === "details" && selectedUser && (
                <div className="space-y-5">
                  <section className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Full Name
                      </span>

                      <p className="mt-1 font-semibold text-slate-950">
                        {selectedUser.fullName}
                      </p>
                    </div>

                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Email
                      </span>

                      <p className="mt-1 break-all font-semibold text-slate-950">
                        {selectedUser.email}
                      </p>
                    </div>

                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Status
                      </span>

                      <p className="mt-1">
                        <span
                          className={[
                            "inline-flex rounded-full px-3 py-1 text-xs font-bold",
                            selectedUser.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800",
                          ].join(" ")}
                        >
                          {selectedUser.status}
                        </span>
                      </p>
                    </div>

                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Created At
                      </span>

                      <p className="mt-1 font-semibold text-slate-950">
                        {formatUserDateTime(selectedUser.createdAt)}
                      </p>
                    </div>

                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Last Updated
                      </span>

                      <p className="mt-1 font-semibold text-slate-950">
                        {formatUserDateTime(selectedUser.updatedAt)}
                      </p>
                    </div>
                  </section>

                  <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
                    <h3 className="text-lg font-bold text-blue-950">
                      Access hierarchy
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-blue-800">
                      Practice, Stream, and approved VM access available to this
                      User.
                    </p>

                    {selectedUser.practices.length === 0 ? (
                      <p className="mt-4 rounded-lg border border-blue-200 bg-white p-4 text-sm text-slate-600">
                        No Practice or Stream access is assigned.
                      </p>
                    ) : (
                      <div className="mt-4 max-h-96 space-y-4 overflow-y-auto overscroll-contain pr-2">
                        {selectedUser.practices.map((practice) => {
                          const practiceStreams = selectedUser.streams.filter(
                            (stream) =>
                              stream.practiceId === practice.practiceId,
                          );

                          return (
                            <article
                              key={practice.practiceId}
                              className="rounded-xl border border-blue-200 bg-white p-4"
                            >
                              <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
                                  P
                                </span>

                                <div>
                                  <span className="text-[10px] font-bold uppercase tracking-wide text-blue-600">
                                    Practice
                                  </span>

                                  <h4 className="font-bold text-slate-950">
                                    {practice.name}
                                  </h4>
                                </div>
                              </div>

                              {practiceStreams.length === 0 ? (
                                <p className="ml-4 mt-3 border-l-2 border-slate-200 py-2 pl-6 text-sm text-slate-500">
                                  No Stream assigned under this Practice.
                                </p>
                              ) : (
                                <div className="ml-4 mt-4 space-y-3 border-l-2 border-blue-200 pl-6">
                                  {practiceStreams.map((stream) => (
                                    <section
                                      key={stream.streamId}
                                      className="rounded-lg border border-indigo-200 bg-indigo-50 p-4"
                                    >
                                      <div className="flex items-center gap-3">
                                        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-700 text-xs font-bold text-white">
                                          S
                                        </span>

                                        <div>
                                          <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                                            Stream
                                          </span>

                                          <p className="font-bold text-slate-950">
                                            {stream.name}
                                          </p>
                                          <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${assignmentBadgeClass(stream.assignmentLevel)}`}>
                                            {assignmentLabel(stream.assignmentLevel)}
                                          </span>
                                        </div>
                                      </div>

                                      {stream.vms && stream.vms.length > 0 ? (
                                        <div className="ml-4 mt-4 space-y-2 border-l-2 border-emerald-200 pl-6">
                                          {stream.vms.map((vm, index) => {
                                            const vmName =
                                              vm.vmName ||
                                              vm.expectedVmName ||
                                              vm.displayName ||
                                              `Approved VM ${index + 1}`;

                                            return (
                                              <div
                                                key={
                                                  vm.templateId ||
                                                  `${stream.streamId}-${vmName}-${index}`
                                                }
                                                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"
                                              >
                                                <div className="flex items-start gap-3">
                                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-700 text-[10px] font-bold text-white">
                                                    VM
                                                  </span>

                                                  <div className="min-w-0">
                                                    <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                                      Approved VM access
                                                    </span>

                                                    <p className="break-all font-semibold text-slate-950">
                                                      {vmName}
                                                    </p>
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        <p className="ml-4 mt-4 border-l-2 border-slate-200 py-2 pl-6 text-xs text-slate-500">
                                          No approved VM access is configured
                                          for this Stream.
                                        </p>
                                      )}
                                    </section>
                                  ))}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {["reset", "disable", "reactivate", "delete"].includes(mode) && (
                <>
                  <textarea
                    rows={4}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Mandatory reason"
                    className="w-full rounded-lg border border-slate-300 p-3"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      void performAction();
                    }}
                    disabled={submitting || (reason ?? "").trim().length < 5}
                    className="h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? "Processing..." : "Confirm"}
                  </button>
                </>
              )}

              {temporaryPassword && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                  <b>Temporary password, shown once</b>

                  <div className="mt-2 flex gap-2">
                    <code className="min-w-0 flex-1 overflow-x-auto rounded bg-slate-950 p-3 text-white">
                      {temporaryPassword}
                    </code>

                    <button
                      type="button"
                      title="Copy temporary password"
                      onClick={() => {
                        void navigator.clipboard.writeText(temporaryPassword);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-4"
                    >
                      <Copy />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      await load();
                      closeDialog();
                    }}
                    className="mt-4 h-11 w-full rounded-lg bg-blue-700 font-bold text-white"
                  >
                    I saved the password
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
