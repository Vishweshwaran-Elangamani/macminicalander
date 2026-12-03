/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuthUser } from "../types/auth";

type Person = { userId: string; fullName: string; email: string; role: string };
type Item = {
  conflictRequestId: string;
  requester: Person;
  bookingOwner: Person;
  participants: Person[];
  requesterPractice: { name: string };
  requesterStream: { name: string };
  bookingPractice: { name: string };
  bookingStream: { name: string };
  requestedDate: string;
  requestedStartTime: string;
  requestedEndTime: string;
  priorityName: string;
  priorityScore: number;
  effectiveResponseMinutes: number;
  notes: string;
  status: string;
  receivedAt?: string;
  requestedStartAt?: string;
  escalationDueAt?: string;
  escalateAt: string;
  escalatedAt?: string | null;
  escalatedToAdminAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt?: string;
  expiresAt: string;
  decision?: string | null;
  decisionNote?: string | null;
};
type Props = { user: AuthUser; admin?: boolean };
const active = (status: string) =>
  ["PENDING_TEAM", "PENDING_BOOKED_TEAM", "ESCALATED_TO_ADMIN"].includes(
    status,
  );
async function read(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
  return body;
}

export function ConflictRequestsPage({ user, admin = false }: Props) {
  const [tab, setTab] = useState<"received" | "sent">("received"),
    [filter, setFilter] = useState<"ALL" | "ACTIVE" | "CLOSED">("ALL");
  const [items, setItems] = useState<Item[]>([]),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(true),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [lateApprovalItem, setLateApprovalItem] = useState<Item | null>(null),
    [lateApprovalChecked, setLateApprovalChecked] = useState(false),
    [lateApprovalSubmitting, setLateApprovalSubmitting] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const load = useCallback(async () => {
    try {
      const url = admin
        ? "/api/admin/conflict-requests"
        : `/api/user/conflict-requests?box=${tab}`;
      const body = await read(await fetch(url, { credentials: "include" }));
      setItems(body.requests || []);
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to load requests.");
    } finally {
      setLoading(false);
    }
  }, [admin, tab]);
  useEffect(() => {
    setLoading(true);
    void load();

    const timer = window.setInterval(() => void load(), 30000);

    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const visible = useMemo(
    () =>
      items.filter(
        (item) =>
          filter === "ALL" ||
          (filter === "ACTIVE" ? active(item.status) : !active(item.status)),
      ),
    [items, filter],
  );
  async function decide(
    item: Item,
    decision: "APPROVED" | "REJECTED",
    lateApprovalAcknowledged = false,
  ) {
    const note = (notes[item.conflictRequestId] || "").trim();
    if (note.length < 3) {
      setMessage("Enter a decision note containing at least 3 characters.");
      return;
    }
    try {
      const base = admin
        ? "/api/admin/conflict-requests"
        : "/api/user/conflict-requests";
      const body = await read(
        await fetch(`${base}/${item.conflictRequestId}/decision`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            note,
            lateApprovalAcknowledged,
          }),
        }),
      );
      setMessage(body.message || "Decision saved.");
      setLateApprovalItem(null);
      setLateApprovalChecked(false);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save decision.");
    }
  }
  function requestedStart(item: Item) {
    return new Date(`${item.requestedDate}T${item.requestedStartTime}:00`);
  }

  function requestedEnd(item: Item) {
    return new Date(`${item.requestedDate}T${item.requestedEndTime}:00`);
  }

  function approve(item: Item) {
    if (admin && currentTime >= requestedStart(item).getTime()) {
      setLateApprovalItem(item);
      setLateApprovalChecked(false);
      return;
    }
    void decide(item, "APPROVED");
  }

  async function confirmLateApproval() {
    if (!lateApprovalItem || !lateApprovalChecked) return;
    setLateApprovalSubmitting(true);
    try {
      await decide(lateApprovalItem, "APPROVED", true);
    } finally {
      setLateApprovalSubmitting(false);
    }
  }

  return (
    <section>
      {!admin && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Conflict Requests</h1>
            <p className="mt-1 text-slate-600">
              View requests received by the booked team and requests sent by
              you.
            </p>
          </div>
        </div>
      )}
      <div
        className={`flex flex-wrap items-center gap-3 ${admin ? "" : "mt-6"}`}
      >
        {!admin && (
          <div className="flex rounded-xl border bg-white p-1">
            <button
              onClick={() => setTab("received")}
              className={`rounded-lg px-5 py-2.5 font-bold ${tab === "received" ? "bg-blue-700 text-white" : "text-slate-600"}`}
            >
              Requests Received
            </button>
            <button
              onClick={() => setTab("sent")}
              className={`rounded-lg px-5 py-2.5 font-bold ${tab === "sent" ? "bg-blue-700 text-white" : "text-slate-600"}`}
            >
              Requests Sent
            </button>
          </div>
        )}
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="ml-auto h-11 rounded-lg border bg-white px-4"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>
      {message && (
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-900">
          {message}
        </div>
      )}
      <div className="mt-5 space-y-4">
        {loading && (
          <div className="rounded-xl border bg-white p-8 text-center">
            Loading...
          </div>
        )}
        {!loading && !visible.length && (
          <div className="rounded-xl border bg-white p-8 text-center text-slate-600">
            No conflict requests found.
          </div>
        )}
        {visible.map((item) => {
          const canUser =
            !admin &&
            tab === "received" &&
            ["PENDING_TEAM", "PENDING_BOOKED_TEAM"].includes(item.status) &&
            item.participants.some((person) => person.userId === user.userId);
          const canAdmin = admin && item.status === "ESCALATED_TO_ADMIN";
          const requestHasStarted = currentTime >= requestedStart(item).getTime();
          const requestHasEnded = currentTime >= requestedEnd(item).getTime();
          return (
            <article
              key={item.conflictRequestId}
              className="rounded-xl border bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">
                    {item.bookingPractice.name} / {item.bookingStream.name}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {item.requestedDate} · {item.requestedStartTime} to{" "}
                    {item.requestedEndTime}
                  </p>
                </div>
                <div className="flex gap-2">
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold">
                    {item.priorityName} · {item.priorityScore}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      requestHasEnded && active(item.status)
                        ? "bg-red-100 text-red-800"
                        : requestHasStarted && active(item.status)
                          ? "bg-amber-100 text-amber-900"
                          : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {requestHasEnded && active(item.status)
                      ? "REQUEST TIME EXCEEDED"
                      : requestHasStarted && active(item.status)
                        ? "REQUEST IN PROGRESS"
                        : item.status.replaceAll("_", " ")}
                  </span>
                </div>
              </div>

              {requestHasEnded && active(item.status) && (
                <div className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
                  <p className="font-bold">Requested booking time exceeded</p>
                  <p className="mt-1">
                    The requested interval ended at {requestedEnd(item).toLocaleString()}.
                    Approval is no longer available because no remaining booking time exists.
                    The request can only be rejected or allowed to remain as an expired record.
                  </p>
                </div>
              )}

              {!requestHasEnded && requestHasStarted && active(item.status) && (
                <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  <p className="font-bold">Requested booking has already started</p>
                  <p className="mt-1">
                    Admin approval requires explicit confirmation. Only the remaining time until {requestedEnd(item).toLocaleString()} can be approved.
                  </p>
                </div>
              )}

              <div className="mt-4 grid gap-3 text-sm md:grid-cols-3">
                <p><b>Requested by</b><br />{item.requester?.fullName ?? "Unknown User"}<br />{item.requester?.email ?? ""}<br />{item.requesterPractice.name} / {item.requesterStream.name}</p>
                <p><b>Booking owner</b><br />{item.bookingOwner?.fullName ?? "Unknown User"}<br />{item.bookingOwner?.email ?? ""}<br />{item.bookingPractice.name} / {item.bookingStream.name}</p>
                <p><b>Responsible recipients</b><br />{item.participants.length ? item.participants.map((person) => `${person.fullName} (${person.email})`).join(", ") : "Admin"}</p>
              </div>
              <div className="mt-4 grid gap-3 rounded bg-slate-50 p-3 text-sm md:grid-cols-2 lg:grid-cols-3">
                <p><b>Request received at</b><br />{new Date(item.receivedAt || item.createdAt || "").toLocaleString()}</p>
                <p><b>Requested date and time</b><br />{item.requestedDate} · {item.requestedStartTime} to {item.requestedEndTime}</p>
                <p><b>Requested booking start</b><br />{new Date(item.requestedStartAt || `${item.requestedDate}T${item.requestedStartTime}:00`).toLocaleString()}</p>
                <p><b>Priority</b><br />{item.priorityName} · {item.priorityScore}%</p>
                <p><b>Team SLA</b><br />{item.effectiveResponseMinutes} minutes</p>
                <p><b>Admin escalation due</b><br />{new Date(item.escalationDueAt || item.escalateAt).toLocaleString()}</p>
                {(item.escalatedAt || item.escalatedToAdminAt) && <p><b>Escalated to Admin at</b><br />{new Date(item.escalatedAt || item.escalatedToAdminAt || "").toLocaleString()}</p>}
                {item.resolvedAt && <p><b>Resolved at</b><br />{new Date(item.resolvedAt).toLocaleString()}</p>}
                {!item.resolvedAt && item.closedAt && <p><b>Closed at</b><br />{new Date(item.closedAt).toLocaleString()}</p>}
                <p><b>Requested interval ends</b><br />{new Date(item.expiresAt).toLocaleString()}</p>
              </div>
              <p className="mt-3 text-sm">
                <b>Notes:</b> {item.notes}
              </p>
              {(canUser || canAdmin) && (
                <div className="mt-4 rounded border border-blue-200 bg-blue-50 p-4">
                  <textarea
                    rows={3}
                    value={notes[item.conflictRequestId] || ""}
                    onChange={(e) =>
                      setNotes((current) => ({
                        ...current,
                        [item.conflictRequestId]: e.target.value,
                      }))
                    }
                    className="w-full rounded border p-3"
                    placeholder="Decision note"
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={admin && requestHasStarted}
                      onClick={() => approve(item)}
                      className="rounded bg-emerald-700 px-4 py-2 font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {admin && requestHasEnded
                        ? "Approval unavailable - time exceeded"
                        : admin && requestHasStarted
                          ? "Approval requires confirmation"
                          : "Approve"}
                    </button>
                    {admin && requestHasStarted && !requestHasEnded && (
                      <button
                        type="button"
                        onClick={() => approve(item)}
                        className="rounded border border-amber-600 bg-amber-50 px-4 py-2 font-bold text-amber-900"
                      >
                        Review late approval warning
                      </button>
                    )}
                    <button
                      onClick={() => void decide(item, "REJECTED")}
                      className="rounded bg-red-700 px-4 py-2 font-bold text-white"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
              {item.decision && (
                <div className="mt-4 rounded bg-slate-100 p-3 text-sm">
                  <b>{item.decision}</b>: {item.decisionNote}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {lateApprovalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="late-approval-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xl text-amber-800">!</div>
              <div>
                <h3 id="late-approval-title" className="text-xl font-bold text-slate-950">
                  Requested time has already started
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  The requested slot started at {requestedStart(lateApprovalItem).toLocaleString()}.
                  {currentTime >= requestedEnd(lateApprovalItem).getTime()
                    ? "The requested interval has already ended. Approval is no longer available."
                    : <>Approval will apply only to the remaining time until {requestedEnd(lateApprovalItem).toLocaleString()}. Elapsed time will not be transferred retroactively.</>}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <b>Before continuing:</b> verify that the remaining slot is still useful to the requester and that approving it will not disrupt current work.
            </div>

            {currentTime < requestedEnd(lateApprovalItem).getTime() && (
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border p-4">
                <input
                  type="checkbox"
                  checked={lateApprovalChecked}
                  onChange={(event) => setLateApprovalChecked(event.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span className="text-sm font-medium text-slate-800">
                  I understand that the requested start time has passed and only the remaining time will be approved.
                </span>
              </label>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setLateApprovalItem(null);
                  setLateApprovalChecked(false);
                }}
                className="rounded border px-4 py-2 font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  !lateApprovalChecked ||
                  lateApprovalSubmitting ||
                  currentTime >= requestedEnd(lateApprovalItem).getTime()
                }
                onClick={() => void confirmLateApproval()}
                className="rounded bg-amber-600 px-4 py-2 font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {lateApprovalSubmitting ? "Approving..." : "Approve remaining time"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
