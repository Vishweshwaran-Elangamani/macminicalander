import { Ban, Edit3, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type PurposeAudience = "USER" | "ADMIN";

type Purpose = {
  purposeId: string;
  name: string;
  description: string | null;
  audience: PurposeAudience;
  status: string;
  createdByEmail: string;
  createdAt: string;
  updatedByEmail: string | null;
  updatedAt: string;
};

type ApiResponse = {
  purposes?: Purpose[];
  message?: string;
  detail?: string;
};

type CalendarPurposeManagerProps = {
  changeReason: string;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

async function readResponse(response: Response): Promise<ApiResponse> {
  const body = await response.text();

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as ApiResponse;
  } catch {
    return {
      detail: body,
    };
  }
}

export function CalendarPurposeManager({
  changeReason,
  onError,
  onSuccess,
}: CalendarPurposeManagerProps) {
  const [purposes, setPurposes] = useState<Purpose[]>([]);

  const [selected, setSelected] = useState<Purpose | null>(null);

  const [dialog, setDialog] = useState<
    "create" | "edit" | "disable" | "reactivate" | "delete" | null
  >(null);

  const [name, setName] = useState("");

  const [description, setDescription] = useState("");

  const [audience, setAudience] = useState<PurposeAudience>("USER");

  const [localMessage, setLocalMessage] = useState("");

  const loadPurposes = useCallback(async () => {
    const response = await fetch(
      "/api/admin/calendar-purposes" + "?include_inactive=true",
      {
        credentials: "include",
      },
    );

    const data = await readResponse(response);

    if (!response.ok) {
      const failure = data.detail || "Unable to load purposes.";

      setLocalMessage(failure);
      onError(failure);
      return;
    }

    setPurposes(
      (data.purposes || []).map((purpose) => ({
        ...purpose,
        audience: purpose.audience || "USER",
      })),
    );
  }, [onError]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPurposes();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadPurposes]);

  function openPurposeDialog(
    action: "create" | "edit" | "disable" | "reactivate" | "delete",
    purpose: Purpose | null = null,
  ) {
    if (changeReason.trim().length < 5) {
      onError("Enter the Change reason above before changing a purpose.");

      return;
    }

    setDialog(action);
    setSelected(purpose);
    setName(purpose?.name || "");
    setDescription(purpose?.description || "");
    setAudience(purpose?.audience || "USER");
    setLocalMessage("");
  }

  async function submitPurpose() {
    if (changeReason.trim().length < 5) {
      onError("Change reason must contain at least 5 characters.");

      return;
    }

    let endpoint = "/api/admin/calendar-purposes";

    let method = "POST";

    const requestBody: {
      name?: string;
      description?: string | null;
      audience?: PurposeAudience;
      reason: string;
    } = {
      reason: changeReason.trim(),
    };

    if (dialog === "create") {
      requestBody.name = name.trim();

      requestBody.description = description.trim() || null;

      requestBody.audience = audience;
    } else if (dialog === "edit" && selected) {
      endpoint += `/${selected.purposeId}`;

      method = "PUT";

      requestBody.name = name.trim();

      requestBody.description = description.trim() || null;

      requestBody.audience = audience;
    } else if (selected && dialog) {
      endpoint += `/${selected.purposeId}` + `/${dialog}`;
    } else {
      return;
    }

    const response = await fetch(endpoint, {
      method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });

    const data = await readResponse(response);

    if (!response.ok) {
      const failure = data.detail || "Unable to update purpose.";

      setLocalMessage(failure);
      onError(failure);
      return;
    }

    const success = data.message || "Purpose updated successfully.";

    setLocalMessage(success);
    onSuccess(success);
    setDialog(null);
    setSelected(null);

    await loadPurposes();
  }

  return (
    <>
      <section className="mt-8 overflow-hidden rounded-xl border border-slate-200">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h3 className="font-bold text-slate-950">Purpose Management</h3>

            <p className="mt-1 text-sm text-slate-600">
              USER purposes are displayed only for User bookings. ADMIN purposes
              are displayed only for Admin and Superadmin bookings.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openPurposeDialog("create")}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Add Purpose
          </button>
        </header>

        {localMessage && (
          <div className="m-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
            {localMessage}
          </div>
        )}

        <div className="divide-y divide-slate-200">
          {purposes.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              No purposes have been configured.
            </div>
          ) : (
            purposes.map((purpose) => (
              <article
                key={purpose.purposeId}
                className="flex items-center justify-between gap-4 p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold">{purpose.name}</p>

                    <span
                      className={[
                        "rounded-full px-2.5 py-1 text-xs font-bold",
                        purpose.audience === "USER"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-blue-100 text-blue-800",
                      ].join(" ")}
                    >
                      {purpose.audience || "USER"}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-500">
                    {purpose.description || "No description"}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Last changed by:{" "}
                    {purpose.updatedByEmail || purpose.createdByEmail}
                  </p>

                  <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">
                    {purpose.status}
                  </span>
                </div>

                <div className="flex gap-4">
                  <button
                    type="button"
                    title="Edit Purpose"
                    onClick={() => openPurposeDialog("edit", purpose)}
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  {purpose.status === "ACTIVE" ? (
                    <button
                      type="button"
                      title="Disable Purpose"
                      onClick={() => openPurposeDialog("disable", purpose)}
                    >
                      <Ban className="h-4 w-4" />
                    </button>
                  ) : purpose.status === "DISABLED" ? (
                    <button
                      type="button"
                      title="Reactivate Purpose"
                      onClick={() => openPurposeDialog("reactivate", purpose)}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    title="Delete Purpose"
                    onClick={() => openPurposeDialog("delete", purpose)}
                    className="text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <section className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex justify-between">
              <h3 className="text-xl font-bold">
                {dialog.toUpperCase()} PURPOSE
              </h3>

              <button type="button" onClick={() => setDialog(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {(dialog === "create" || dialog === "edit") && (
              <>
                <label className="mt-5 block">
                  <span className="text-sm font-bold">Purpose type</span>

                  <select
                    value={audience}
                    onChange={(event) =>
                      setAudience(event.target.value as PurposeAudience)
                    }
                    className="mt-2 h-11 w-full rounded-lg border border-slate-300 px-4"
                  >
                    <option value="USER">User purpose</option>

                    <option value="ADMIN">Admin purpose</option>
                  </select>
                </label>

                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Purpose name"
                  className="mt-3 h-11 w-full rounded-lg border border-slate-300 px-4"
                />

                <textarea
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Purpose description"
                  className="mt-3 w-full rounded-lg border border-slate-300 p-4"
                />
              </>
            )}

            <div className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
              <strong>Change reason:</strong> {changeReason}
            </div>

            <button
              type="button"
              disabled={
                (dialog === "create" || dialog === "edit") &&
                name.trim().length < 2
              }
              onClick={() => {
                void submitPurpose();
              }}
              className="mt-5 h-11 w-full rounded-lg bg-blue-700 font-bold text-white disabled:opacity-50"
            >
              Confirm
            </button>
          </section>
        </div>
      )}
    </>
  );
}
