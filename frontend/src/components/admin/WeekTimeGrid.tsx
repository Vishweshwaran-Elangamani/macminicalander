import { useEffect, useMemo, useRef, useState } from "react";

import { dateOfIso, isoOfDate } from "./calendarBus";
import {
  gridPracticeName,
  gridStreamName,
  type CalendarGridBooking,
} from "./ProfessionalCalendarGrid";
import { streamCard, streamColour } from "./streamColours";

const HOUR_HEIGHT = 40;
const HIDDEN = ["REMOVED_OPEN", "CANCELLED", "REJECTED"];

type Props = {
  days: Date[];
  bookings: CalendarGridBooking[];
  onBookingOpen: (booking: CalendarGridBooking, date: string) => void;
  /** Click or drag on empty space: the date plus a start and end time ("HH:MM"). */
  onSlotClick: (date: string, startTime: string, endTime: string) => void;
  loading?: boolean;
};

type Placed = {
  booking: CalendarGridBooking;
  start: number;
  end: number;
  lane: number;
  lanes: number;
};

type Popover = { booking: CalendarGridBooking; iso: string; top: number; left: number };

function minutes(time?: string | null, fallback = 0) {
  if (!time) return fallback;
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isAllDay(b: CalendarGridBooking) {
  return Boolean(b.fullDay) || (b.startTime === "00:00" && b.endTime === "23:59") || !b.startTime;
}

function hourLabel(h: number) {
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

const SNAP = 30;
const snapMinutes = (value: number) => Math.min(1410, Math.max(0, Math.floor(value / SNAP) * SNAP));
const clock = (value: number) =>
  value >= 1440 ? "23:59" : `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

function displayName(b: CalendarGridBooking) {
  const name = gridStreamName(b);
  return name === "All Streams" ? "Admin Team" : name;
}

function Avatar({ name, accent, size = 20 }: { name: string; accent: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-white font-extrabold shadow-sm"
      style={{ width: size, height: size, fontSize: size * 0.45, color: accent }}
    >
      {(name.trim()[0] || "?").toUpperCase()}
    </span>
  );
}

/** Places overlapping bookings side by side. */
function layout(items: CalendarGridBooking[]): Placed[] {
  const sorted = items
    .map((booking) => ({
      booking,
      start: minutes(booking.startTime),
      end: Math.max(minutes(booking.endTime, 1440), minutes(booking.startTime) + 30),
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -1;
  const close = () => {
    const lanes = cluster.reduce((max, item) => Math.max(max, item.lane + 1), 1);
    cluster.forEach((item) => (item.lanes = lanes));
    placed.push(...cluster);
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.start >= clusterEnd) close();
    const taken = new Set(cluster.filter((c) => c.end > item.start).map((c) => c.lane));
    let lane = 0;
    while (taken.has(lane)) lane += 1;
    cluster.push({ ...item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  close();
  return placed;
}

export function WeekTimeGrid({ days, bookings, onBookingOpen, onSlotClick, loading }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [popover, setPopover] = useState<Popover | null>(null);
  const [ghost, setGhost] = useState<{ iso: string; hour: number } | null>(null);
  const [drag, setDrag] = useState<{ iso: string; anchor: number; current: number } | null>(null);
  const todayIso = isoOfDate(new Date());

  useEffect(() => {
    if (!scroller.current) return;
    // Show the current time when this period contains today, otherwise start at 7 AM.
    const today = new Date();
    const containsToday = days.some((d) => isoOfDate(d) === isoOfDate(today));
    const target = containsToday
      ? ((today.getHours() * 60 + today.getMinutes()) / 60) * HOUR_HEIGHT - 140
      : 7 * HOUR_HEIGHT - 8;
    scroller.current.scrollTop = Math.max(0, target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!popover) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPopover(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [popover]);

  function openPopover(event: React.MouseEvent<HTMLElement>, booking: CalendarGridBooking, iso: string) {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 300;
    const left =
      rect.right + 12 + width < window.innerWidth ? rect.right + 12 : Math.max(12, rect.left - width - 12);
    const top = Math.min(Math.max(12, rect.top), window.innerHeight - 380);
    setPopover({ booking, iso, top, left });
  }

  const perDay = useMemo(
    () =>
      days.map((day) => {
        const iso = isoOfDate(day);
        const list = bookings.filter(
          (b) => b.startDate <= iso && b.endDate >= iso && !HIDDEN.includes(b.status),
        );
        return {
          day,
          iso,
          allDay: list.filter(isAllDay),
          timed: layout(list.filter((b) => !isAllDay(b))),
        };
      }),
    [days, bookings],
  );

  const columns = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_HEIGHT;
  const maxAllDay = Math.max(0, ...perDay.map((d) => d.allDay.length));

  return (
    <div className="overflow-x-auto px-3 pb-4 sm:px-4">
      <div
        className="p-1 sm:p-2"
        style={{ minWidth: days.length > 1 ? 900 : 0 }}
      >
        <div className="grid gap-2" style={{ gridTemplateColumns: columns }}>
          <div />
          {perDay.map(({ day, iso, allDay }) => {
            const today = iso === todayIso;
            const full = allDay.length > 0;
            return (
              <div
                key={iso}
                className={`rounded-xl py-2 text-center ${today ? "text-white" : "text-brand-navy"}`}
                style={today ? { backgroundColor: "#1d1470" } : { backgroundColor: "#f6f7fb", border: "1px solid #e8eaf2" }}
              >
                <p className={`text-[11px] font-bold uppercase tracking-wider ${today ? "text-white/70" : "text-slate-500"}`}>
                  {day.toLocaleString(undefined, { weekday: "short" })}
                </p>
                <p className="text-2xl font-extrabold leading-tight">{day.getDate()}</p>
                {full && (
                  <span
                    className={`mt-0.5 inline-block rounded-full px-2 py-px text-[9px] font-extrabold uppercase tracking-wide ${today ? "bg-white/20 text-white" : "bg-rose-100 text-rose-700"}`}
                  >
                    Full day booked
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {maxAllDay > 0 && (
          <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: columns }}>
            <p className="pt-2 text-right text-[10px] font-semibold text-slate-400">All day</p>
            {perDay.map(({ iso, allDay }) => (
              <div key={iso} className="space-y-1.5">
                {allDay.map((b) => {
                  const c = streamCard(gridStreamName(b));
                  return (
                    <button
                      key={b.bookingId}
                      type="button"
                      onClick={(event) => openPopover(event, b, iso)}
                      className="flex w-full items-center gap-2 truncate rounded-xl px-2.5 py-1.5 text-left text-xs font-extrabold shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      style={{ backgroundColor: c.bg, color: c.text, borderLeft: `4px solid ${c.accent}` }}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.accent }} />
                      <span className="truncate">{displayName(b)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <div className="relative mt-3">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-start justify-center rounded-2xl bg-white/70 pt-24">
            <span className="flex items-center gap-3 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-brand-navy shadow-lg">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-purple border-t-transparent" />
              Loading calendar…
            </span>
          </div>
        )}
        {!loading && perDay.every((d) => d.allDay.length === 0 && d.timed.length === 0) && (
          <p className="pointer-events-none absolute inset-x-0 top-6 z-10 text-center text-sm font-semibold text-slate-400">
            No bookings in this period. Click any time slot to book it.
          </p>
        )}
        <div ref={scroller} className="max-h-[720px] overflow-y-auto rounded-2xl">
          <div className="grid gap-2" style={{ gridTemplateColumns: columns }}>
            <div className="relative" style={{ height: HOUR_HEIGHT * 24 }}>
              {Array.from({ length: 24 }, (_, h) => (
                <span
                  key={h}
                  className={`absolute right-1 text-[10px] font-semibold text-slate-400 ${h === 0 ? "" : "-translate-y-1/2"}`}
                  style={{ top: h * HOUR_HEIGHT }}
                >
                  {hourLabel(h)}
                </span>
              ))}
            </div>

            {perDay.map(({ iso, timed, allDay }) => {
              const past = iso < todayIso;
              const fullDay = allDay.length > 0;
              return (
                <div
                  key={iso}
                  role="button"
                  tabIndex={past ? -1 : 0}
                  aria-label={`Book ${iso}`}
                  onPointerDown={(event) => {
                    if (past || event.button !== 0) return;
                    if ((event.target as HTMLElement).closest("button")) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const minute = snapMinutes(((event.clientY - rect.top) / HOUR_HEIGHT) * 60);
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setPopover(null);
                    setDrag({ iso, anchor: minute, current: minute });
                  }}
                  onPointerMove={(event) => {
                    if (!drag || drag.iso !== iso) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const minute = snapMinutes(((event.clientY - rect.top) / HOUR_HEIGHT) * 60);
                    setDrag((prev) => (prev && prev.current !== minute ? { ...prev, current: minute } : prev));
                  }}
                  onPointerUp={() => {
                    if (!drag || drag.iso !== iso) return;
                    const moved = drag.anchor !== drag.current;
                    const low = Math.min(drag.anchor, drag.current);
                    const high = Math.max(drag.anchor, drag.current) + SNAP;
                    // A plain click books the whole hour that was clicked.
                    const startMin = moved ? low : Math.floor(drag.anchor / 60) * 60;
                    const endMin = moved ? high : startMin + 60;
                    setDrag(null);
                    const nowMin = now.getHours() * 60 + now.getMinutes();
                    if (iso === todayIso && endMin <= nowMin) return;
                    onSlotClick(iso, clock(startMin), clock(endMin));
                  }}
                  onPointerCancel={() => setDrag(null)}
                  onMouseMove={(event) => {
                    if (past || drag) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const hour = Math.min(23, Math.max(0, Math.floor((event.clientY - rect.top) / HOUR_HEIGHT)));
                    setGhost((prev) => (prev && prev.iso === iso && prev.hour === hour ? prev : { iso, hour }));
                  }}
                  onMouseLeave={() => setGhost(null)}
                  onKeyDown={(event) => {
                    if (!past && (event.key === "Enter" || event.key === " ")) {
                      event.preventDefault();
                      onSlotClick(iso, "09:00", "10:00");
                    }
                  }}
                  className={`relative rounded-2xl ${past ? "cursor-not-allowed" : "cursor-pointer"} ${iso === todayIso ? "ring-1 ring-inset ring-brand-navy/40" : ""}`}
                  style={{
                    touchAction: "pan-y",
                    userSelect: "none",
                    height: HOUR_HEIGHT * 24,
                    backgroundColor: past ? "#f7f7fa" : fullDay ? "#fff6f7" : iso === todayIso ? "#f4f6ff" : "#ffffff",
                    border: "1px solid #e8eaf2",
                    backgroundImage: fullDay
                      ? `repeating-linear-gradient(135deg, rgba(244,63,94,.07) 0 8px, transparent 8px 16px), repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, #f3d6dc ${HOUR_HEIGHT - 1}px, #f3d6dc ${HOUR_HEIGHT}px)`
                      : `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_HEIGHT - 1}px, #e3e6ef ${HOUR_HEIGHT - 1}px, #e3e6ef ${HOUR_HEIGHT}px)`,
                  }}
                >
                  {drag && drag.iso === iso && (
                    <div
                      className="pointer-events-none absolute left-1 right-1 z-10 flex items-start justify-center rounded-xl border-2 border-brand-purple bg-brand-purple/20 pt-1 text-[11px] font-extrabold text-brand-purple"
                      style={{
                        top: (Math.min(drag.anchor, drag.current) / 60) * HOUR_HEIGHT + 1,
                        height: ((Math.abs(drag.current - drag.anchor) + SNAP) / 60) * HOUR_HEIGHT - 2,
                      }}
                    >
                      {clock(Math.min(drag.anchor, drag.current))} – {clock(Math.max(drag.anchor, drag.current) + SNAP)}
                    </div>
                  )}

                  {ghost && !drag && ghost.iso === iso && !past && (
                    <div
                      className="pointer-events-none absolute left-1 right-1 flex items-center justify-center rounded-xl border-2 border-dashed border-brand-purple/50 bg-brand-purple/10 text-[11px] font-bold text-brand-purple"
                      style={{ top: ghost.hour * HOUR_HEIGHT + 1, height: HOUR_HEIGHT - 2 }}
                    >
                      + Book {String(ghost.hour).padStart(2, "0")}:00
                    </div>
                  )}

                  {timed.map(({ booking, start, end, lane, lanes }) => {
                    const c = streamCard(gridStreamName(booking));
                    const height = Math.max(((end - start) / 60) * HOUR_HEIGHT - 3, 24);
                    const compact = height < 44;
                    const by = booking.createdBy?.fullName ?? "";
                    return (
                      <button
                        key={booking.bookingId}
                        type="button"
                        onClick={(event) => openPopover(event, booking, iso)}
                        className={`absolute flex overflow-hidden rounded-xl text-left shadow-sm transition hover:z-10 hover:-translate-y-0.5 hover:shadow-lg ${compact ? "items-center gap-1.5 px-2 py-0" : "flex-col rounded-2xl px-2.5 py-1.5"}`}
                        style={{
                          top: (start / 60) * HOUR_HEIGHT + 2,
                          height,
                          left: `calc(${(lane / lanes) * 100}% + 3px)`,
                          width: `calc(${100 / lanes}% - 6px)`,
                          backgroundColor: c.bg,
                          color: c.text,
                          borderLeft: `4px solid ${c.accent}`,
                        }}
                      >
                        {!compact && (
                          <span className="block truncate text-[10px] font-semibold opacity-75">
                            {booking.startTime} – {booking.endTime}
                          </span>
                        )}
                        <b className="block truncate text-xs">{displayName(booking)}</b>
                        {compact && (
                          <span className="shrink-0 text-[10px] font-semibold opacity-75">
                            {booking.startTime}
                          </span>
                        )}
                        {height >= 64 && (
                          <span className="mt-0.5 block truncate text-[11px] opacity-80">
                            {booking.purpose || gridPracticeName(booking)}
                          </span>
                        )}
                        {height >= 84 && by && (
                          <span className="mt-auto pt-1">
                            <Avatar name={by} accent={c.accent} />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {iso === todayIso && (
                    <div className="pointer-events-none absolute left-0 right-0 z-10 flex items-center" style={{ top: nowTop }}>
                      <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
                      <span className="h-0.5 flex-1 bg-rose-500" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        </div>
      </div>

      {popover && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPopover(null)} />
          <div
            role="dialog"
            aria-label="Booking summary"
            className="fixed z-50 w-[300px] rounded-3xl bg-white p-5 shadow-[0_30px_60px_-20px_rgba(45,27,143,.55)]"
            style={{ top: popover.top, left: popover.left }}
          >
            {(() => {
              const b = popover.booking;
              const card = streamCard(gridStreamName(b));
              const colour = streamColour(gridStreamName(b));
              const by = b.createdBy?.fullName ?? "";
              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-lg font-extrabold text-brand-navy">{displayName(b)}</h4>
                    <button
                      type="button"
                      aria-label="Close"
                      onClick={() => setPopover(null)}
                      className="rounded-full px-2 text-xl leading-none text-slate-400 hover:bg-slate-100"
                    >
                      ×
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-700">
                    {dateOfIso(popover.iso).toLocaleDateString(undefined, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {isAllDay(b) ? "All day" : `${b.startTime} – ${b.endTime}`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold"
                      style={{ backgroundColor: colour.bg, color: colour.text }}
                    >
                      {gridPracticeName(b)}
                    </span>
                    {b.purpose && (
                      <span className="rounded-full bg-[#eee9ff] px-3 py-1 text-xs font-bold text-[#4f2fe0]">
                        {b.purpose}
                      </span>
                    )}
                    {!["CONFIRMED", "ADMIN_BOOKING", "COMPLETED"].includes(b.status) && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                        {b.status.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>
                  {by && (
                    <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
                      <Avatar name={by} accent={card.accent} size={32} />
                      <div className="text-sm">
                        <p className="font-bold text-brand-navy">{by}</p>
                        <p className="text-xs text-slate-500">Booked by</p>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPopover(null);
                      onBookingOpen(b, popover.iso);
                    }}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold text-white"
                    style={{ backgroundImage: "linear-gradient(135deg,#1d1470,#6d4aff 60%,#c026d3)" }}
                  >
                    View booking →
                  </button>
                </>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
