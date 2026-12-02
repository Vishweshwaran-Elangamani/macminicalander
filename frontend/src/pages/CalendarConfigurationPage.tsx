import { useCallback, useEffect, useState } from "react";
import {
  AdminPageTabs,
  type AdminPageTab,
} from "../components/admin/AdminPageTabs";
import { CalendarPurposeManager } from "../components/admin/CalendarPurposeManager";
import { ConflictPriorityManager } from "../components/admin/ConflictPriorityManager";
import { PageLog } from "../components/admin/PageLog";

type Configuration = {
  maximum_booking_days: number;
  default_start_time: string;
  default_end_time: string;
  updated_by: string | null;
  updated_at: string | null;
};

type ApiResponse = {
  configuration?: Configuration;
  message?: string;
  detail?: string;
};

async function readResponse(response: Response): Promise<ApiResponse> {
  const text = await response.text();

  if (!text.trim()) {
    return {};
  }

  try {
    return JSON.parse(text) as ApiResponse;
  } catch {
    return {
      detail: text,
    };
  }
}

export function CalendarConfigurationPage() {
  const [activeTab, setActiveTab] = useState<AdminPageTab>("records");

  const [configuration, setConfiguration] = useState<Configuration | null>(
    null,
  );

  const [changeReason, setChangeReason] = useState("");

  const [message, setMessage] = useState("");

  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);

  const loadConfiguration = useCallback(async () => {
    const response = await fetch("/api/admin/completion/calendar-config", {
      credentials: "include",
    });

    const data = await readResponse(response);

    if (!response.ok) {
      throw new Error(data.detail || "Unable to load configuration.");
    }

    setConfiguration(data.configuration || null);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConfiguration().catch((requestError) => {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load configuration.",
        );
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadConfiguration]);

  async function saveConfiguration() {
    if (!configuration) {
      return;
    }

    if (
      configuration.maximum_booking_days < 1 ||
      configuration.maximum_booking_days > 31
    ) {
      setError("Maximum booking days must be between 1 and 31.");
      return;
    }

    if (configuration.default_start_time >= configuration.default_end_time) {
      setError("Default User end time must be later than start time.");
      return;
    }

    if (changeReason.trim().length < 5) {
      setError("Change reason must contain at least 5 characters.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/completion/calendar-config", {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          maximum_booking_days: configuration.maximum_booking_days,

          default_start_time: configuration.default_start_time,

          default_end_time: configuration.default_end_time,

          change_reason: changeReason.trim(),
        }),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(data.detail || "Unable to save configuration.");
      }

      setMessage(data.message || "Configuration saved.");

      setChangeReason("");

      await loadConfiguration();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to save configuration.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminPageTabs
      activeTab={activeTab}
      onChange={setActiveTab}
      recordsLabel="Configuration"
    >
      {activeTab === "page-log" ? (
        <PageLog pageKey="calendar-configuration" />
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold">Calendar Configuration</h2>

          <p className="mt-2 text-sm text-slate-600">
            Configure User monthly booking limits and default User booking time.
            Admin and Superadmin have no monthly booking limit.
          </p>

          {message && (
            <div className="mt-4 rounded-lg bg-emerald-50 p-4 text-emerald-800">
              {message}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 p-4 text-red-800">
              {error}
            </div>
          )}

          {configuration && (
            <>
              <div className="mt-6 grid gap-5 md:grid-cols-3">
                <label>
                  <span className="text-sm font-bold">
                    Maximum booking days per User per month
                  </span>

                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={configuration.maximum_booking_days}
                    onChange={(event) =>
                      setConfiguration({
                        ...configuration,
                        maximum_booking_days: Number(event.target.value),
                      })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-4"
                  />

                  <span className="mt-2 block text-xs text-slate-500">
                    Counts unique dates. Admin and Superadmin are unlimited.
                  </span>
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Default User start time
                  </span>

                  <input
                    type="time"
                    value={configuration.default_start_time}
                    onChange={(event) =>
                      setConfiguration({
                        ...configuration,
                        default_start_time: event.target.value,
                      })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-4"
                  />
                </label>

                <label>
                  <span className="text-sm font-bold">
                    Default User end time
                  </span>

                  <input
                    type="time"
                    value={configuration.default_end_time}
                    onChange={(event) =>
                      setConfiguration({
                        ...configuration,
                        default_end_time: event.target.value,
                      })
                    }
                    className="mt-2 h-11 w-full rounded-lg border px-4"
                  />
                </label>
              </div>

              <label className="mt-6 block">
                <span className="text-sm font-bold">Change reason</span>

                <textarea
                  rows={4}
                  maxLength={500}
                  value={changeReason}
                  onChange={(event) => setChangeReason(event.target.value)}
                  className="mt-2 w-full rounded-lg border p-4"
                  placeholder="Explain why the calendar configuration is being changed"
                />

                <span className="mt-1 block text-xs text-slate-500">
                  Minimum 5 characters. {changeReason.trim().length}
                  {" / 500"}
                </span>
              </label>

              <button
                type="button"
                disabled={saving || changeReason.trim().length < 5}
                onClick={() => {
                  void saveConfiguration();
                }}
                className="mt-6 h-11 rounded-lg bg-blue-700 px-6 font-bold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Configuration"}
              </button>

              <CalendarPurposeManager
                changeReason={changeReason}
                onError={setError}
                onSuccess={setMessage}
              />

              <ConflictPriorityManager />
            </>
          )}
        </section>
      )}
    </AdminPageTabs>
  );
}
