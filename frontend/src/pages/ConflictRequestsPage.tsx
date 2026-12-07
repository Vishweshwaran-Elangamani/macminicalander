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
  escalateAt: string;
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
    [notes, setNotes] = useState<Record<string, string>>({});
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
  const visible = useMemo(
    () =>
      items.filter(
        (item) =>
          filter === "ALL" ||
          (filter === "ACTIVE" ? active(item.status) : !active(item.status)),
      ),
    [items, filter],
  );
  async function decide(item: Item, decision: "APPROVED" | "REJECTED") {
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
          body: JSON.stringify({ decision, note }),
        }),
      );
      setMessage(body.message || "Decision saved.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save decision.");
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
                    {item.requestedDate} Â· {item.requestedStartTime} to{" "}
                    {item.requestedEndTime}
                  </p>
                </div>
                <div className="flex gap-2">
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold">
                    {item.priorityName} Â· {item.priorityScore}
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">
                    {item.status.replaceAll("_", " ")}
                  </span>
                </div>
              </div>
              <div className="mt-4 grid gap-3 text-sm md:grid-cols-3">
                <p>
                  <b>Requester</b>
                  <br />
                  {item.requester.fullName}
                  <br />
                  {item.requesterPractice.name} / {item.requesterStream.name}
                </p>
                <p>
                  <b>Booking owner</b>
                  <br />
                  {item.bookingOwner.fullName}
                  <br />
                  {item.bookingOwner.email}
                </p>
                <p>
                  <b>Recipients</b>
                  <br />
                  {item.participants.map((p) => p.fullName).join(", ") ||
                    "Admin"}
                </p>
              </div>
              <div className="mt-4 rounded bg-slate-50 p-3 text-sm">
                <b>Effective SLA:</b> {item.effectiveResponseMinutes} minutes Â·{" "}
                <b>Escalates:</b> {new Date(item.escalateAt).toLocaleString()}
                <br />
                <b>Ends:</b> {new Date(item.expiresAt).toLocaleString()}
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
                      onClick={() => void decide(item, "APPROVED")}
                      className="rounded bg-emerald-700 px-4 py-2 font-bold text-white"
                    >
                      Approve
                    </button>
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
    </section>
  );
}
