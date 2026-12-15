/* eslint-disable react-hooks/preserve-manual-memoization */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-useless-assignment */
/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import type { AuthUser } from "../types/auth";
import type { UserPage } from "../components/layout/UserShell";
import { streamColour, useStreamColours } from "../components/admin/streamColours";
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
  vmScheduledStartAt?: string | null;
  vmScheduledEndAt?: string | null;
  vmExecutionStatus?: string;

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
type BookingState = "upcoming" | "completed" | "cancelled";
type BookingFilter = "all" | BookingState;

function bookingState(b: Booking): BookingState {
  if (["CANCELLED", "REJECTED"].includes(b.status)) return "cancelled";
  return b.endDate < key(new Date()) ? "completed" : "upcoming";
}

function daysFromToday(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const today = new Date();
  const a = Date.UTC(y, m - 1, d);
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86400000);
}

function whenLabel(b: Booking) {
  const state = bookingState(b);
  if (state === "cancelled") return b.status === "REJECTED" ? "Rejected" : "Cancelled";
  if (state === "completed") return "Completed";
  const start = daysFromToday(b.startDate);
  if (start > 1) return `Starts in ${start} days`;
  if (start === 1) return "Starts tomorrow";
  return "Happening today";
}

const STATE_STYLE: Record<BookingState, string> = {
  upcoming: "bg-emerald-100 text-emerald-800",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-100 text-red-700",
};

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
  useStreamColours();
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
  const [vmScheduleEnabled, setVmScheduleEnabled] = useState(false);
  const [vmStartTime, setVmStartTime] = useState("09:00");
  const [vmEndTime, setVmEndTime] = useState("18:00");
  const [purpose, setPurpose] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [vmTarget, setVmTarget] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [filter, setFilter] = useState<BookingFilter>("all");
  const [search, setSearch] = useState("");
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
      setMessageOk(false);
      setMessage(
        e instanceof Error ? e.message : "Unable to load User workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("macmini:calendar-updated", refresh);
    const channel =
      "BroadcastChannel" in window
        ? new BroadcastChannel("macmini-calendar-updates")
        : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      window.removeEventListener("macmini:calendar-updated", refresh);
      channel?.close();
    };
  }, [load]);
  useEffect(() => {
    if (!message || !messageOk || modal) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message, messageOk, modal]);
  useEffect(() => {
    if (!modal && !cancelTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setModal(false);
      setCancelTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, cancelTarget]);
  const counts = useMemo(() => {
    const c = { all: bookings.length, upcoming: 0, completed: 0, cancelled: 0 };
    for (const b of bookings) c[bookingState(b)] += 1;
    return c;
  }, [bookings]);
  const nextBooking = useMemo(
    () =>
      bookings
        .filter((b) => bookingState(b) === "upcoming")
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0],
    [bookings],
  );
  const visibleBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings
      .filter((b) => filter === "all" || bookingState(b) === filter)
      .filter(
        (b) =>
          !q ||
          [b.stream?.name, b.practice?.name, b.purpose, b.startDate, b.endDate, ...(b.vms ?? []).map((v) => v.vmName)]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) =>
        filter === "upcoming" ? a.startDate.localeCompare(b.startDate) : b.startDate.localeCompare(a.startDate),
      );
  }, [bookings, filter, search]);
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
      setMessageOk(false);
      setMessage(
        "Complete Practice, Stream, Purpose, and a reason of at least 5 characters.",
      );
      return;
    }
    if (!vm) {
      setMessageOk(false);
      setMessage("Select an Approved VM for this booking.");
      return;
    }
    if (!start || !end || end < start) {
      setMessageOk(false);
      setMessage("The end date must be the same as or after the start date.");
      return;
    }
    if (!fullDay && (!startTime || !endTime || endTime <= startTime)) {
      setMessageOk(false);
      setMessage("The end time must be after the start time.");
      return;
    }
    if (!selected && vmScheduleEnabled && (vmStartTime < (fullDay ? "00:00" : startTime) || vmEndTime > (fullDay ? "23:59" : endTime) || vmStartTime >= vmEndTime)) {
      setMessageOk(false);
      setMessage("VM start/end times are required and must be inside the booking interval.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const payload = {
        practice_id: practice,
        stream_id: stream,
        template_id: vm,
        vm_schedule_enabled: vmScheduleEnabled,
        vm_start_time: vmScheduleEnabled ? vmStartTime : undefined,
        vm_end_time: vmScheduleEnabled ? vmEndTime : undefined,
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
      setModal(false);
      setMessage(body.message || "Booking saved.");
      setMessageOk(true);
      await load();
    } catch (e) {
      setMessageOk(false);
      setMessage(e instanceof Error ? e.message : "Booking failed.");
    } finally {
      setBusy(false);
    }
  }
    async function updateVmSchedule() {
      if(!vmTarget)return;
      setBusy(true);
      try {const response=await fetch(`/api/user/bookings/${vmTarget.bookingId}/vm-schedule`,{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({vm_schedule_enabled:vmScheduleEnabled,vm_start_time:vmStartTime,vm_end_time:vmEndTime})});const data=await json(response);setVmTarget(null);setMessageOk(true);setMessage(data.message||"VM schedule saved.");await load()}
      catch(e){setMessageOk(false);setMessage(e instanceof Error?e.message:"VM scheduling failed.")}
      finally{setBusy(false)}
    }
  function askCancel(b: Booking) {
    setCancelTarget(b);
    setCancelReason("");
    setCancelError("");
  }
  async function confirmCancel() {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 5) {
      setCancelError("Enter a reason of at least 5 characters.");
      return;
    }
    setBusy(true);
    try {
      await json(
        await fetch(`/api/user/bookings/${cancelTarget.bookingId}/cancel`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }),
      );
      setCancelTarget(null);
      setMessageOk(true);
      setMessage("Booking cancelled.");
      await load();
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : "Cancellation failed.");
    } finally {
      setBusy(false);
    }
  }
  const historical = (b: Booking) => b.endDate < key(new Date());
  if (page === "calendar") {
    return <AdminCalendarPage viewer="USER" section="calendar" />;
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
            {page === "dashboard" ? "User Dashboard" : "My Bookings"}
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
      {message && !modal && (
        <div
          role={messageOk ? "status" : "alert"}
          className={`mt-4 rounded-lg border p-3 text-sm ${messageOk ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}
        >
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
          {loading && (
            <div className="space-y-3" aria-busy="true" aria-label="Loading bookings">
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-24 animate-pulse rounded-xl bg-white/70" />
              ))}
            </div>
          )}
          {!loading && bookings.length > 0 && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([
                  ["all", "All bookings", "#2b1a8a"],
                  ["upcoming", "Upcoming", "#10b981"],
                  ["completed", "Completed", "#64748b"],
                  ["cancelled", "Cancelled", "#ef4444"],
                ] as const).map(([id, label, colour]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    aria-pressed={filter === id}
                    className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${
                      filter === id ? "ring-2 ring-brand-purple" : ""
                    }`}
                    style={{ borderTop: `4px solid ${colour}` }}
                  >
                    <p className="text-3xl font-extrabold text-brand-navy">{counts[id]}</p>
                    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                  </button>
                ))}
              </div>

              {nextBooking && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#1d1470] via-[#2b1a8a] to-brand-purple px-5 py-4 text-white">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-white/70">Next booking</p>
                    <p className="mt-1 text-lg font-extrabold">
                      {nextBooking.stream?.name ?? "Unknown stream"} · {nextBooking.practice?.name ?? "Unknown practice"}
                    </p>
                    <p className="text-sm text-white/80">
                      {nextBooking.startDate}
                      {nextBooking.endDate !== nextBooking.startDate ? ` to ${nextBooking.endDate}` : ""} ·{" "}
                      {nextBooking.fullDay ? "Full day" : `${nextBooking.startTime} to ${nextBooking.endTime}`}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-4 py-1.5 text-sm font-extrabold text-brand-navy">
                    {whenLabel(nextBooking)}
                  </span>
                </div>
              )}

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by stream, practice, VM or date"
                aria-label="Search bookings"
                className="h-11 w-full rounded-xl border bg-white px-4 text-sm"
              />

              {visibleBookings.length === 0 && (
                <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-600">
                  No bookings match this filter.{" "}
                  <button
                    type="button"
                    className="font-bold text-brand-purple underline"
                    onClick={() => {
                      setFilter("all");
                      setSearch("");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </>
          )}
          {!loading && bookings.length === 0 && !message && (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                <h2 className="text-lg font-bold text-slate-900">No bookings yet</h2>
                <p className="mt-2 text-sm text-slate-600">Bookings created by this account will appear here.</p>
                <button
                  type="button"
                  onClick={() => reset()}
                  className="mt-5 rounded-xl bg-blue-700 px-5 py-2.5 font-bold text-white"
                >
                  Create your first booking
                </button>
              </div>
            )}
            {visibleBookings.map((b) => (
            <article
              key={b.bookingId}
              className="rounded-xl border border-l-4 bg-white p-5"
              style={{ borderLeftColor: streamColour(b.stream?.name ?? "").dot }}
            >
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <b>{b.stream?.name ?? "Unknown stream"}</b>
                  <p className="text-sm text-slate-600">
                    {b.practice?.name ?? "Unknown practice"} · {(b.vms ?? []).map((v) => v.vmName).join(", ") || "No VMs"}
                  </p>
                  <p className="mt-1 text-sm">
                    {b.startDate} to {b.endDate} · {" "}
                    {b.fullDay ? "Full day" : `${b.startTime} to ${b.endTime}`}
                  </p>
                </div>
                <div className="text-right">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATE_STYLE[bookingState(b)]}`}>
                    {["CANCELLED", "REJECTED"].includes(b.status)
                      ? b.status
                      : historical(b)
                        ? "COMPLETED"
                        : b.status}
                  </span>
                  <p className="mt-2 text-xs font-semibold text-slate-500">{whenLabel(b)}</p>
                </div>
              </div>
              {!historical(b) &&
                !["CANCELLED", "REJECTED"].includes(b.status) && (
                  <div className="mt-4 flex gap-2">
                      {["SKIPPED","PENDING"].includes(b.vmExecutionStatus??"SKIPPED") && <button onClick={()=>{setVmTarget(b);setVmScheduleEnabled(Boolean(b.vmScheduledStartAt));setVmStartTime(b.vmScheduledStartAt?new Date(b.vmScheduledStartAt).toTimeString().slice(0,5):b.startTime);setVmEndTime(b.vmScheduledEndAt?new Date(b.vmScheduledEndAt).toTimeString().slice(0,5):b.endTime)}} className="rounded border border-indigo-300 px-4 py-2 font-bold text-indigo-700">{b.vmScheduledStartAt?"Change VM Schedule":"Schedule VM"}</button>}
                    <button
                      onClick={() => reset(b)}
                      className="rounded border border-blue-300 px-4 py-2 font-bold text-blue-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => askCancel(b)}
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
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-dialog-title"
            className="mx-auto my-6 max-w-2xl rounded-xl bg-white p-6"
          >
            <div className="flex justify-between">
              <h2 id="booking-dialog-title" className="text-xl font-bold">
                {selected ? "Edit booking" : "Create booking"}
              </h2>
              <button aria-label="Close" onClick={() => setModal(false)}>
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
                  <option value="">
                    {options.purposes.length === 0 ? "No purposes available" : "Select Purpose"}
                  </option>
                  {options.purposes.map((p) => (
                    <option key={p.purposeId}>{p.name}</option>
                  ))}
                </select>
                {options.purposes.length === 0 && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    No purposes are available for you yet. Ask an Admin to add an active USER purpose in
                    Calendar Configuration.
                  </p>
                )}
              </label>
              <label>
                Start Date
                <input
                  type="date"
                  min={key(new Date())}
                  value={start}
                  onChange={(e) => {
                    setStart(e.target.value);
                    if (end < e.target.value) setEnd(e.target.value);
                  }}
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
            {!selected && <section className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
              
<label className="flex items-center gap-3 font-bold text-slate-900">
  <input
    type="checkbox"
    checked={vmScheduleEnabled}
    onChange={event =>
      setVmScheduleEnabled(event.target.checked)
    }
    className="h-4 w-4"
  />
  Schedule VM during this booking (optional)
</label>

              <p className="text-xs text-slate-600">VM times are independent of the booking time and must remain inside it.</p>
              {vmScheduleEnabled && (
<div className="mt-3 grid grid-cols-2 gap-3">
                <label>VM Start Time<input required type="time" value={vmStartTime} min={fullDay ? "00:00" : startTime} max={fullDay ? "23:59" : endTime} onChange={e => setVmStartTime(e.target.value)} className="mt-1 h-11 w-full rounded border px-2" /></label>
                <label>VM End Time<input required type="time" value={vmEndTime} min={fullDay ? "00:00" : startTime} max={fullDay ? "23:59" : endTime} onChange={e => setVmEndTime(e.target.value)} className="mt-1 h-11 w-full rounded border px-2" /></label>
              </div>
)}
            </section>}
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
              <div role="alert"
                className="mt-3 rounded bg-red-50 p-3 text-red-800">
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
        {vmTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><section className="w-full max-w-lg rounded-xl bg-white p-6"><h2 className="text-xl font-bold">Schedule VM</h2><p className="mt-2 text-sm">{vmTarget.startDate}: {vmTarget.startTime} to {vmTarget.endTime}</p><label className="mt-4 flex gap-2"><input type="checkbox" checked={vmScheduleEnabled} onChange={e=>setVmScheduleEnabled(e.target.checked)}/> Enable VM scheduling</label>{vmScheduleEnabled&&<div className="mt-3 grid grid-cols-2 gap-3"><label>VM Start<input type="time" value={vmStartTime} min={vmTarget.startTime} max={vmTarget.endTime} onChange={e=>setVmStartTime(e.target.value)} className="mt-1 w-full rounded border p-2"/></label><label>VM End<input type="time" value={vmEndTime} min={vmStartTime} max={vmTarget.endTime} onChange={e=>setVmEndTime(e.target.value)} className="mt-1 w-full rounded border p-2"/></label></div>}<div className="mt-5 flex gap-3"><button onClick={()=>setVmTarget(null)} className="rounded border px-4 py-2">Cancel</button><button disabled={busy} onClick={()=>void updateVmSchedule()} className="rounded bg-indigo-700 px-4 py-2 font-bold text-white">Save VM Schedule</button></div></section></div>}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-dialog-title"
            className="w-full max-w-md rounded-xl bg-white p-6"
          >
            <h2 id="cancel-dialog-title" className="text-xl font-bold">
              Cancel this booking?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {cancelTarget.stream?.name ?? "Unknown stream"} · {cancelTarget.startDate} to{" "}
              {cancelTarget.endDate}
            </p>
            <label className="mt-4 block text-sm font-semibold">
              Reason (at least 5 characters)
              <textarea
                autoFocus
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={3}
                maxLength={500}
                className="mt-1 w-full rounded border p-3 font-normal"
              />
            </label>
            {cancelError && (
              <div role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">
                {cancelError}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="rounded border border-slate-300 px-4 py-2 font-bold"
              >
                Keep booking
              </button>
              <button
                disabled={busy}
                onClick={() => void confirmCancel()}
                className="rounded bg-red-600 px-4 py-2 font-bold text-white disabled:opacity-60"
              >
                {busy ? "Cancelling..." : "Cancel booking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

