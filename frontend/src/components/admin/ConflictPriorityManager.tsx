/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";

type Priority = {
  priorityId?: string;
  name: string;
  code: string;
  score: number;
  responseMinutes: number;
  finalDecisionBufferMinutes: number;
  enabled: boolean;
};

const emptyPriority = (): Priority => ({
  name: "",
  code: "",
  score: 50,
  responseMinutes: 60,
  finalDecisionBufferMinutes: 5,
  enabled: true,
});

async function json(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
  return body;
}

export function ConflictPriorityManager() {
  const [priorities, setPriorities] = useState<Priority[]>([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState("");
  const load = useCallback(async () => {
    const body = await json(
      await fetch("/api/admin/conflict-priorities", { credentials: "include" }),
    );
    setPriorities(body.priorities || []);
  }, []);
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);

  function update(index: number, patch: Partial<Priority>) {
    setPriorities((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    );
  }
  async function save(priority: Priority, index: number) {
    setSaving(priority.priorityId || String(index));
    setMessage("");
    try {
      const body = await json(
        await fetch("/api/admin/conflict-priorities", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(priority),
        }),
      );
      setMessage(body.message || "Priority saved.");
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save priority.",
      );
    } finally {
      setSaving("");
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-950">
            Conflict priority and SLA
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Effective SLA = minimum of configured response minutes and available
            minutes before the requested start, after the final-decision buffer.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setPriorities((current) => [...current, emptyPriority()])
          }
          className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Add priority
        </button>
      </div>
      {message && (
        <div className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
          {message}
        </div>
      )}
      <div className="mt-5 space-y-4">
        {priorities.map((priority, index) => (
          <div
            key={priority.priorityId || `new-${index}`}
            className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-7"
          >
            <label className="md:col-span-2">
              <span className="text-xs font-bold">Display name</span>
              <input
                value={priority.name}
                onChange={(e) => update(index, { name: e.target.value })}
                className="mt-1 h-10 w-full rounded border px-3"
              />
            </label>
            <label>
              <span className="text-xs font-bold">Code</span>
              <input
                value={priority.code}
                onChange={(e) =>
                  update(index, { code: e.target.value.toUpperCase() })
                }
                className="mt-1 h-10 w-full rounded border px-3"
              />
            </label>
            <label>
              <span className="text-xs font-bold">Score</span>
              <input
                type="number"
                min="1"
                max="100"
                value={priority.score}
                onChange={(e) =>
                  update(index, { score: Number(e.target.value) })
                }
                className="mt-1 h-10 w-full rounded border px-3"
              />
            </label>
            <label>
              <span className="text-xs font-bold">Team SLA min</span>
              <input
                type="number"
                min="1"
                max="1440"
                value={priority.responseMinutes}
                onChange={(e) =>
                  update(index, { responseMinutes: Number(e.target.value) })
                }
                className="mt-1 h-10 w-full rounded border px-3"
              />
            </label>
            <label>
              <span className="text-xs font-bold">Final buffer min</span>
              <input
                type="number"
                min="0"
                max="240"
                value={priority.finalDecisionBufferMinutes}
                onChange={(e) =>
                  update(index, {
                    finalDecisionBufferMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 h-10 w-full rounded border px-3"
              />
            </label>
            <div className="flex items-end gap-3">
              <label className="mb-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={priority.enabled}
                  onChange={(e) => update(index, { enabled: e.target.checked })}
                />{" "}
                Active
              </label>
              <button
                type="button"
                disabled={saving === (priority.priorityId || String(index))}
                onClick={() => void save(priority, index)}
                className="mb-0 flex h-10 items-center gap-2 rounded bg-blue-700 px-3 text-sm font-bold text-white disabled:bg-slate-400"
              >
                <Save className="h-4 w-4" /> Save
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
