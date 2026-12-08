/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, Plus, Save, X } from "lucide-react";

type Priority = {
  priorityId?: string;
  name: string;
  code: string;
  score: number;
  responseMinutes?: number;
  finalDecisionBufferMinutes?: number;
  enabled: boolean;
};
type SlaPolicy = {
  minimumSlaPercentage: number;
  minimumResponseMinutes: number;
};

const emptyPriority = (): Priority => ({
  name: "",
  code: "",
  score: 50,
  responseMinutes: 1,
  finalDecisionBufferMinutes: 0,
  enabled: true,
});
function localInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours} hour${hours === 1 ? "" : "s"}${remaining ? ` ${remaining} minutes` : ""}`;
}
async function json(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
  return body;
}

export function ConflictPriorityManager() {
  const [priorities, setPriorities] = useState<Priority[]>([]);
  const [policy, setPolicy] = useState<SlaPolicy>({
    minimumSlaPercentage: 1,
    minimumResponseMinutes: 5,
  });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [receivedAt, setReceivedAt] = useState(() => localInputValue(new Date()));
  const [requestedStartAt, setRequestedStartAt] = useState(() => {
    const next = new Date();
    next.setDate(next.getDate() + 1);
    return localInputValue(next);
  });

  const load = useCallback(async () => {
    const body = await json(
      await fetch("/api/admin/conflict-priorities", { credentials: "include" }),
    );
    setPriorities(body.priorities || []);
    if (body.slaPolicy) setPolicy(body.slaPolicy);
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
          body: JSON.stringify({
            ...priority,
            responseMinutes: 1,
            finalDecisionBufferMinutes: 0,
          }),
        }),
      );
      setMessage(body.message || "Priority saved.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save priority.");
    } finally {
      setSaving("");
    }
  }

  const preview = useMemo(() => {
    const received = new Date(receivedAt);
    const requested = new Date(requestedStartAt);
    const totalMinutes = Math.floor((requested.getTime() - received.getTime()) / 60_000);
    if (!receivedAt || !requestedStartAt || Number.isNaN(totalMinutes)) {
      return { error: "Enter both date and time values.", totalMinutes: 0, rows: [] };
    }
    if (totalMinutes < 0) {
      return { error: "Requested start time must be later than the request received time.", totalMinutes, rows: [] };
    }
    if (totalMinutes === 0) {
      return { error: "No response time is available because the requested start time has already been reached.", totalMinutes, rows: [] };
    }
    return {
      error: "",
      totalMinutes,
      rows: priorities
        .filter((priority) => priority.enabled)
        .map((priority) => {
          const allowedPercentage = Math.max(
            100 - priority.score,
            policy.minimumSlaPercentage,
          );
          const rawMinutes = Math.ceil((totalMinutes * allowedPercentage) / 100);
          const responseMinutes = Math.min(
            totalMinutes,
            Math.max(rawMinutes, policy.minimumResponseMinutes),
          );
          return {
            ...priority,
            allowedPercentage,
            responseMinutes,
            escalationAt: new Date(received.getTime() + responseMinutes * 60_000),
          };
        }),
    };
  }, [policy, priorities, receivedAt, requestedStartAt]);

  return (
    <section className="rounded-xl border bg-white p-5 shadow-sm">
      <h2 className="text-xl font-bold">Conflict priority and dynamic SLA</h2>
      <p className="mt-1 text-sm text-slate-600">
        Configure conflict priorities and determine how much of the available time
        the team receives before escalation to Admin. Select Check SLA to preview
        the response duration and escalation deadline for each active priority.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setPriorities((items) => [...items, emptyPriority()])} className="flex items-center gap-2 rounded bg-blue-700 px-4 py-2 font-bold text-white">
          <Plus className="h-4 w-4" /> Add priority
        </button>
        <button type="button" onClick={() => setPreviewOpen(true)} className="flex items-center gap-2 rounded border border-blue-700 bg-white px-4 py-2 font-bold text-blue-700">
          <Calculator className="h-4 w-4" /> Check SLA
        </button>
      </div>
      {message && <div className="mt-4 rounded border border-blue-200 bg-blue-50 p-3 text-blue-900">{message}</div>}
      <div className="mt-4 space-y-3">
        {priorities.map((priority, index) => {
          const allowed = Math.max(100 - priority.score, policy.minimumSlaPercentage);
          return (
            <div key={priority.priorityId || index} className="grid gap-3 rounded-xl border bg-slate-50 p-4 md:grid-cols-[2fr_1fr_1fr_2fr_auto]">
              <label><span className="text-xs font-bold">Display name</span><input value={priority.name} onChange={(e) => update(index, { name: e.target.value })} className="mt-1 h-10 w-full rounded border px-3" /></label>
              <label><span className="text-xs font-bold">Code</span><input value={priority.code} onChange={(e) => update(index, { code: e.target.value.toUpperCase() })} className="mt-1 h-10 w-full rounded border px-3" /></label>
              <label><span className="text-xs font-bold">Priority percentage</span><input type="number" min="1" max="100" value={priority.score} onChange={(e) => update(index, { score: Number(e.target.value) })} className="mt-1 h-10 w-full rounded border px-3" /></label>
              <div><span className="text-xs font-bold">Dynamic SLA rule</span><div className="mt-1 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">The team receives {allowed}% of the available time before escalation to Admin.</div></div>
              <div className="flex items-end gap-3"><label className="mb-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={priority.enabled} onChange={(e) => update(index, { enabled: e.target.checked })} /> Active</label><button type="button" disabled={saving === (priority.priorityId || String(index))} onClick={() => void save(priority, index)} className="flex h-10 items-center gap-2 rounded bg-blue-700 px-3 text-sm font-bold text-white disabled:bg-slate-400"><Save className="h-4 w-4" /> Save</button></div>
            </div>
          );
        })}
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label="Preview Dynamic SLA">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4"><div><h3 className="text-2xl font-bold">Preview Dynamic SLA</h3><p className="mt-1 text-sm text-slate-600">Select a request-received time and requested start time to preview every active priority.</p></div><button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close" className="rounded p-2 hover:bg-slate-100"><X /></button></div>
            <div className="mt-5 grid gap-4 md:grid-cols-2"><label><span className="text-sm font-bold">Request received date and time *</span><input type="datetime-local" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} className="mt-1 h-11 w-full rounded border px-3" /></label><label><span className="text-sm font-bold">Requested booking start date and time *</span><input type="datetime-local" value={requestedStartAt} onChange={(e) => setRequestedStartAt(e.target.value)} className="mt-1 h-11 w-full rounded border px-3" /></label></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded bg-slate-100 p-3"><b>Total available time</b><div>{preview.error ? "—" : formatDuration(preview.totalMinutes)}</div></div><div className="rounded bg-slate-100 p-3"><b>Active priorities</b><div>{priorities.filter((p) => p.enabled).length}</div></div><div className="rounded bg-slate-100 p-3"><b>Minimum SLA</b><div>{policy.minimumSlaPercentage}% / {policy.minimumResponseMinutes} min</div></div></div>
            {preview.error ? <div className="mt-4 rounded border border-red-200 bg-red-50 p-4 text-red-800">{preview.error}</div> : <div className="mt-5 divide-y rounded-xl border">{preview.rows.map((row) => <div key={row.priorityId || row.code} className="grid gap-2 p-4 sm:grid-cols-2"><div><div className="text-lg font-bold">{row.name} <span className="text-sm text-slate-500">({row.code})</span></div><p className="text-sm">Priority: {row.score}% · Team allowance: {row.allowedPercentage}%</p></div><div className="text-sm"><p><b>Team response time:</b> {formatDuration(row.responseMinutes)}</p><p><b>Escalates to Admin:</b> {row.escalationAt.toLocaleString()}</p></div></div>)}</div>}
            <div className="mt-6 flex justify-end"><button type="button" onClick={() => setPreviewOpen(false)} className="rounded border px-4 py-2 font-bold">Close</button></div>
          </div>
        </div>
      )}
    </section>
  );
}
