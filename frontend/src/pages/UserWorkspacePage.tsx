/* eslint-disable react-hooks/preserve-manual-memoization */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-useless-assignment */
/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import type { AuthUser } from "../types/auth";
import type { UserPage } from "../components/layout/UserShell";
import { AdminCalendarPage } from "./AdminCalendarPage";
type VM = { templateId: string; displayName: string; vmName: string };
type AssignmentLevel = "PRIMARY" | "SECONDARY" | "TERTIARY";
type Stream = {
  streamId: string;
  projectId: string;
  name: string;
  vms: VM[];
  assignmentLevel?: AssignmentLevel | null;
  assignment_level?: AssignmentLevel | null;
};
type Practice = { practiceId: string; name: string; streams: Stream[] };
type Booking = {
  bookingId: string;
  practice: { practiceId: string; name: string };
  stream: { streamId: string; name: string };
  vms: VM[];
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  fullDay: boolean;
  purpose: string;
  reason: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};
type Props = {
  user: AuthUser;
  page: UserPage;
  onNavigate: (p: UserPage) => void;
  onChangePassword: () => void;
};
async function json(response: Response) {
  const text = await response.text();
  let body: any = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { detail: text };
  }
  if (!response.ok)
    throw new Error(
      typeof body.detail === "string"
        ? body.detail
        : body.detail?.message || body.message || `HTTP ${response.status}`,
    );
  return body;
}
function key(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function UserWorkspacePage({
  user,
  page,
  onNavigate,
  onChangePassword,
}: Props) {
  const now = new Date();
  const [year] = useState(now.getFullYear());
  const [month] = useState(now.getMonth() + 1);
  const [options, setOptions] = useState<{
    practices: Practice[];
    purposes: { purposeId: string; name: string }[];
  }>({ practices: [], purposes: [] });
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [days, setDays] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [practice, setPractice] = useState("");
  const [stream, setStream] = useState("");
  const [vm, setVm] = useState("");
  const [start, setStart] = useState(key(now));
  const [end, setEnd] = useState(key(now));
  const [fullDay, setFullDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [purpose, setPurpose] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const [o, b, d] = await Promise.all([
        fetch("/api/user/options", { credentials: "include" }),
        fetch("/api/user/bookings", { credentials: "include" }),
        fetch("/api/user/dashboard", { credentials: "include" }),
        fetch(`/api/user/calendar?year=${year}&month=${month}`, {
          credentials: "include",
        }),
      ]);
      setOptions(await json(o));
      const bookingBody = await json(b);
    const normalizedBookings = (bookingBody.bookings || [])
      .map((item: any): Booking | null => {
        const practiceValue = item.practice || {
          practiceId: item.practiceId || item.practice_id || "",
          name: item.practiceName || item.practice_name || "Unknown Practice",
        };
        const streamValue = item.stream || {
          streamId: item.streamId || item.stream_id || "",
          name: item.streamName || item.stream_name || "Unknown Stream",
        };
        const bookingId = item.bookingId || item.booking_id || item.reservationId;
        if (!bookingId) return null;
        return {
          ...item,
          bookingId,
          practice: {
            practiceId: practiceValue?.practiceId || practiceValue?.practice_id || "",
            name: practiceValue?.name || "Unknown Practice",
          },
          stream: {
            streamId: streamValue?.streamId || streamValue?.stream_id || "",
            name: streamValue?.name || "Unknown Stream",
          },
          vms: Array.isArray(item.vms)
            ? item.vms.map((entry: any) => ({
                templateId: entry.templateId || entry.template_id || "",
                displayName: entry.displayName || entry.display_name || entry.vmName || entry.vm_name || "VM",
                vmName: entry.vmName || entry.vm_name || entry.displayName || entry.display_name || "VM",
              }))
            : [],
          startDate: item.startDate || item.start_date || "",
          endDate: item.endDate || item.end_date || item.startDate || item.start_date || "",
          startTime: item.startTime || item.start_time || "00:00",
          endTime: item.endTime || item.end_time || "23:59",
          fullDay: Boolean(item.fullDay ?? item.full_day),
          purpose: item.purpose || "",
          reason: item.reason || "",
          status: item.status || "UNKNOWN",
          createdAt: item.createdAt || item.created_at || "",
          updatedAt: item.updatedAt || item.updated_at || "",
        };
      })
      .filter((item: Booking | null): item is Booking => item !== null);
    setBookings(normalizedBookings);
      setDays((await json(d)).days || []);
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Unable to load User workspace.",
      );
    }
  }, [month, year]);
  useEffect(() => {
    void load();
  }, [load]);
  const streams = useMemo(
    () =>
      options.practices.find((p) => p.practiceId === practice)?.streams || [],
    [options, practice],
  );
  const vms = useMemo(
    () => streams.find((s) => s.streamId === stream)?.vms || [],
    [streams, stream],
  );
  function reset(b?: Booking) {
    setSelected(b || null);
    setPractice(b?.practice.practiceId || "");
    setStream(b?.stream.streamId || "");
    setVm(b?.vms[0]?.templateId || "");
    setStart(b?.startDate || key(new Date()));
    setEnd(b?.endDate || key(new Date()));
    setFullDay(b?.fullDay ?? true);
    setStartTime(b?.startTime || "09:00");
    setEndTime(b?.endTime || "18:00");
    setPurpose(b?.purpose || "");
    setReason("");
    setMessage("");
    setModal(true);
  }
  async function save() {
    if (!practice || !stream || !purpose || reason.trim().length < 5) {
      setMessage(
        "Complete Practice, Stream, Purpose, and a reason of at least 5 characters.",
      );
      return;
    }
    if (!fullDay) {
      const [startHour, startMinute] = startTime.split(":").map(Number);
      const [endHour, endMinute] = endTime.split(":").map(Number);
      const durationMinutes =
        endHour * 60 + endMinute - (startHour * 60 + startMinute);
      if (durationMinutes < 60) {
        setMessage("Booking duration must be at least 1 hour (60 minutes).");
        return;
      }
    }

    setBusy(true);
    setMessage("");
    try {
      const payload = {
        practice_id: practice,
        stream_id: stream,
        template_id: vm,
        start_date: start,
        end_date: end,
        start_time: fullDay ? "00:00" : startTime,
        end_time: fullDay ? "23:59" : endTime,
        full_day: fullDay,
        purpose,
        reason: reason.trim(),
        ...(selected ? { change_reason: reason.trim() } : {}),
      };
      const response = await fetch(
        selected
          ? `/api/user/bookings/${selected.bookingId}`
          : "/api/user/bookings",
        {
          method: selected ? "PUT" : "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body = await json(response);
      setMessage(body.message);
      setModal(false);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Booking failed.");
    } finally {
      setBusy(false);
    }
  }
  async function cancel(b: Booking) {
    const why = window.prompt("Cancellation reason (minimum 5 characters):");
    if (!why || why.trim().length < 5) return;
    try {
      await json(
        await fetch(`/api/user/bookings/${b.bookingId}/cancel`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: why.trim() }),
        }),
      );
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Cancellation failed.");
    }
  }
  const historical = (b: Booking) => b.endDate < key(new Date());
  if (String(page) === "calendar") {
    return <AdminCalendarPage viewer="USER" />;
  }
  if (page === "profile")
    return (
      <section className="rounded-xl border bg-white p-6">
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="mt-3">{user.fullName}</p>
        <p className="text-slate-600">{user.email}</p>
        <div className="mt-5 space-y-3">
          <h2 className="text-lg font-bold">
            My Practice and Stream assignments
          </h2>
          {options.practices.length === 0 ? (
            <p className="rounded border bg-slate-50 p-4 text-slate-600">
              No Practice and Stream assignment is currently configured.
            </p>
          ) : (
            options.practices.map((practice) => (
              <div key={practice.practiceId} className="rounded-lg border p-4">
                <b>{practice.name}</b>
                <div className="mt-2 flex flex-wrap gap-2">
                  {practice.streams.map((stream) => {
                    const level =
                      stream.assignmentLevel ?? stream.assignment_level ?? null;
                    const label = level
                      ? `${level.charAt(0)}${level.slice(1).toLowerCase()} member`
                      : "Default User";
                    return (
                      <span
                        key={stream.streamId}
                        className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800"
                      >
                        {stream.name} · {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
        <button
          onClick={onChangePassword}
          className="mt-5 rounded bg-blue-700 px-5 py-3 font-bold text-white"
        >
          Change Password
        </button>
      </section>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">
            {page === "dashboard"
              ? "User Dashboard"
              : String(page) === "calendar"
                ? "Common Calendar"
                : "My Bookings"}
          </h1>
          <p className="mt-1 text-slate-600">
            Assigned Practices, Streams, Approved VMs, and bookings.
          </p>
        </div>
        <button
          onClick={() => reset()}
          className="flex gap-2 rounded bg-blue-700 px-4 py-3 font-bold text-white"
        >
          <Plus />
          New Booking
        </button>
      </div>
      {message && (
        <div className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-red-800">
          {message}
        </div>
      )}
      {page === "dashboard" && (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            {days.map((d: any) => (
              <button
                key={d.label}
                onClick={() => onNavigate("calendar")}
                className={`rounded-xl border p-5 text-left ${d.label === "today" ? "bg-blue-700 text-white" : "bg-white"}`}
              >
                <b className="uppercase">{d.label}</b>
                <h2 className="mt-1 text-xl font-bold">{d.date}</h2>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <small>Occupied VMs</small>
                    <strong className="block text-2xl">
                      {d.occupiedVmCount}
                    </strong>
                  </div>
                  <div>
                    <small>Bookings</small>
                    <strong className="block text-2xl">{d.bookingCount}</strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <section className="mt-6 rounded-xl border bg-white p-5">
            <h2 className="text-xl font-bold">My access</h2>
            {options.practices.map((p) => (
              <div key={p.practiceId} className="mt-3 rounded border p-4">
                <b>{p.name}</b>
                <p className="text-sm text-slate-600">
                  {p.streams
                    .map(
                      (s) =>
                        `${s.name} · ${
                          (s.assignmentLevel ?? s.assignment_level)
                            ? `${(s.assignmentLevel ?? s.assignment_level)!.charAt(0)}${(s.assignmentLevel ?? s.assignment_level)!.slice(1).toLowerCase()} member`
                            : "Default User"
                        } (${s.vms.length} VM${s.vms.length === 1 ? "" : "s"})`,
                    )
                    .join(", ") || "No active Streams"}
                </p>
              </div>
            ))}
          </section>
        </>
      )}
      {page === "bookings" && (
        <section className="mt-6 space-y-3">
          {bookings.map((b) => (
            <article
              key={b.bookingId}
              className="rounded-xl border bg-white p-5"
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <b>{b.stream?.name || "Unknown Stream"}</b>
                  <p className="text-sm text-slate-600">
                    {b.practice?.name || "Unknown Practice"} ·{" "}
                  {(b.vms || []).map((v) => v.vmName || v.displayName).filter(Boolean).join(", ") || "No VM assigned"}
                  </p>
                  <p className="mt-1 text-sm">
                    {b.startDate} to {b.endDate} ·{" "}
                    {b.fullDay ? "Full day" : `${b.startTime} to ${b.endTime}`}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">
                  {historical(b) ? "COMPLETED" : b.status}
                </span>
              </div>
              {!historical(b) &&
                !["CANCELLED", "REJECTED"].includes(b.status) && (
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={() => reset(b)}
                      className="rounded border border-blue-300 px-4 py-2 font-bold text-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void cancel(b)}
                      className="rounded border border-red-300 px-4 py-2 font-bold text-red-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
            </article>
          ))}
        </section>
      )}
      {modal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-4">
          <div className="mx-auto my-6 max-w-2xl rounded-xl bg-white p-6">
            <div className="flex justify-between">
              <h2 className="text-xl font-bold">
                {selected ? "Edit booking" : "Create booking"}
              </h2>
              <button onClick={() => setModal(false)}>
                <X />
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label>
                Practice
                <select
                  value={practice}
                  onChange={(e) => {
                    setPractice(e.target.value);
                    setStream("");
                    setVm("");
                  }}
                  className="mt-1 h-11 w-full rounded border px-3"
                >
                  <option value="">Select Practice</option>
                  {options.practices.map((p) => (
                    <option key={p.practiceId} value={p.practiceId}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Stream
                <select
                  value={stream}
                  onChange={(e) => {
                    setStream(e.target.value);
                    setVm("");
                  }}
                  className="mt-1 h-11 w-full rounded border px-3"
                >
                  <option value="">Select Stream</option>
                  {streams.map((s) => (
                    <option key={s.streamId} value={s.streamId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Approved VM
                <select
                  value={vm}
                  onChange={(e) => setVm(e.target.value)}
                  className="mt-1 h-11 w-full rounded border px-3"
                >
                  <option value="">Select Approved VM</option>
                  {vms.map((v) => (
                    <option key={v.templateId} value={v.templateId}>
                      {v.vmName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Purpose
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="mt-1 h-11 w-full rounded border px-3"
                >
                  <option value="">Select Purpose</option>
                  {options.purposes.map((p) => (
                    <option key={p.purposeId}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Start Date
                <input
                  type="date"
                  min={key(new Date())}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="mt-1 h-11 w-full rounded border px-3"
                />
              </label>
              <label>
                End Date
                <input
                  type="date"
                  min={start}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="mt-1 h-11 w-full rounded border px-3"
                />
              </label>
            </div>
            <label className="mt-4 flex gap-3 rounded border bg-slate-50 p-4">
              <input
                type="checkbox"
                checked={fullDay}
                onChange={(e) => setFullDay(e.target.checked)}
              />
              <b>Full Day</b>
            </label>
            {!fullDay && (
              <div className="mt-4 grid grid-cols-2 gap-4">
                <label>
                  Start Time
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 h-11 w-full rounded border px-3"
                  />
                </label>
                <label>
                  End Time
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 h-11 w-full rounded border px-3"
                  />
                </label>
              </div>
            )}
            <label className="mt-4 block">
              {selected ? "Reason for change" : "Booking reason"}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                maxLength={500}
                className="mt-1 w-full rounded border p-3"
              />
            </label>
            {message && (
              <div className="mt-3 rounded bg-red-50 p-3 text-red-800">
                {message}
              </div>
            )}
            <button
              disabled={busy}
              onClick={() => void save()}
              className="mt-5 w-full rounded bg-blue-700 py-3 font-bold text-white disabled:bg-slate-300"
            >
              {busy
                ? "Processing..."
                : selected
                  ? "Save changes"
                  : "Confirm booking"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
