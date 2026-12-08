import { ChevronDown, ChevronUp, ChevronsUpDown, Plus } from "lucide-react";
import { streamColour, useStreamColours } from "./streamColours";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type CalendarBooking = {
  bookingId?: string;
  practice?: { name?: string };
  practiceName?: string | null;
  stream?: { name?: string };
  streamName?: string | null;
  startDate: string;
  endDate: string;
  status?: string;
  removedAt?: string | null;
};

type CalendarBlock = {
  block_id?: string;
  practice_name?: string;
  stream_name?: string;
  start_date: string;
  end_date: string;
};

type CalendarResponse = {
  bookings?: CalendarBooking[];
  blocks?: CalendarBlock[];
  detail?: unknown;
};

type DayItem = { key: string; label: string; stream: string };

type Props = {
  onOpenCalendar: (date: string) => void;
};

const INACTIVE = new Set(["CANCELLED", "REJECTED", "REMOVED", "DENIED"]);

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function chipLabel(practice?: string | null, stream?: string | null) {
  return [practice, stream].filter(Boolean).join(" · ") || "Calendar block";
}

export function DateWheelCard({ onOpenCalendar }: Props) {
  useStreamColours();
  const today = useMemo(() => new Date(), []);
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthName = today.toLocaleDateString(undefined, { month: "long" });

  const [selected, setSelected] = useState(today.getDate());
  const [bookings, setBookings] = useState<CalendarBooking[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/full-calendar?year=${year}&month=${month}`,
        { credentials: "include" },
      );
      const text = await response.text();
      let body: CalendarResponse = {};

      try {
        body = text ? (JSON.parse(text) as CalendarResponse) : {};
      } catch {
        body = {};
      }

      if (!response.ok) {
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : "Unable to load the calendar.",
        );
      }

      setBookings(body.bookings ?? []);
      setBlocks(body.blocks ?? []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load the calendar.",
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);

    return () => window.clearTimeout(timer);
  }, [load]);

  /** Items (Practice · Stream) that block each day of the month. */
  const itemsByDay = useMemo(() => {
    const map: DayItem[][] = Array.from({ length: daysInMonth + 1 }, () => []);

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toIso(year, month, day);
      const seen = new Set<string>();

      const add = (key: string, label: string, stream: string) => {
        if (seen.has(label)) return;
        seen.add(label);
        map[day].push({ key, label, stream });
      };

      for (const block of blocks) {
        if (block.start_date <= iso && block.end_date >= iso) {
          add(
            block.block_id || `block-${day}-${seen.size}`,
            chipLabel(block.practice_name, block.stream_name),
            block.stream_name ?? "",
          );
        }
      }

      for (const booking of bookings) {
        const status = (booking.status ?? "").toUpperCase();

        if (booking.removedAt || INACTIVE.has(status)) continue;

        if (booking.startDate <= iso && booking.endDate >= iso) {
          add(
            booking.bookingId || `booking-${day}-${seen.size}`,
            chipLabel(
              booking.practice?.name ?? booking.practiceName,
              booking.stream?.name ?? booking.streamName,
            ),
            booking.stream?.name ?? booking.streamName ?? "",
          );
        }
      }
    }

    return map;
  }, [blocks, bookings, daysInMonth, month, year]);

  const step = useCallback(
    (delta: number) => {
      setSelected((current) => ((current - 1 + delta + daysInMonth) % daysInMonth) + 1);
    },
    [daysInMonth],
  );

  // Mouse wheel and touch swipe move the wheel, one day per gesture.
  const stackRef = useRef<HTMLDivElement | null>(null);
  const lastMove = useRef(0);

  useEffect(() => {
    const element = stackRef.current;

    if (!element) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();

      const now = Date.now();

      if (now - lastMove.current < 220 || Math.abs(event.deltaY) < 4) return;

      lastMove.current = now;
      step(event.deltaY > 0 ? 1 : -1);
    };

    let startY = 0;

    const onTouchStart = (event: TouchEvent) => {
      startY = event.touches[0].clientY;
    };

    const onTouchEnd = (event: TouchEvent) => {
      const delta = startY - event.changedTouches[0].clientY;

      if (Math.abs(delta) > 36) step(delta > 0 ? 1 : -1);
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("touchstart", onTouchStart, { passive: true });
    element.addEventListener("touchend", onTouchEnd, { passive: true });

    return () => {
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("touchstart", onTouchStart);
      element.removeEventListener("touchend", onTouchEnd);
    };
  }, [step, loading]);

  const isoOf = (day: number) => toIso(year, month, day);
  const dateOf = (day: number) => new Date(year, month - 1, day);

  const wrap = (offset: number) =>
    ((selected - 1 + offset + daysInMonth * 4) % daysInMonth) + 1;

  const offsets = [-2, -1, 0, 1, 2];

  return (
    <section
      aria-label="Calendar blocks by day"
      className="overflow-hidden rounded-[2rem] border border-slate-200 bg-gradient-to-b from-white to-[#f1eefc] p-6 shadow-[0_24px_60px_-28px_rgba(45,27,143,.35)]"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="h-3.5 w-3.5 rounded-full bg-brand-purple" />

          <h2 className="text-base font-extrabold uppercase tracking-wide text-brand-navy sm:text-lg">
            {monthName} {year}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous day"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <ChevronUp className="h-5 w-5" />
          </button>

          <span
            aria-live="polite"
            className="whitespace-nowrap rounded-xl bg-brand-navy px-3 py-1.5 text-sm font-bold text-white"
          >
            {pad(selected)} / {daysInMonth}
          </span>

          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next day"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
        </div>
      </header>

      {error ? (
        <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-bold">Calendar unavailable</p>
          <p className="mt-1">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-bold"
          >
            Retry
          </button>
        </div>
      ) : (
        <div
          ref={stackRef}
          tabIndex={0}
          aria-busy={loading}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              step(1);
            }

            if (event.key === "ArrowUp") {
              event.preventDefault();
              step(-1);
            }
          }}
          className="relative mx-auto mt-4 h-[26rem] select-none overflow-hidden rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-brand-purple/20"
        >
          {/* soft rings behind the cards */}
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-slate-300/80" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[19rem] w-[19rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-200" />

          {offsets.map((offset) => {
            const day = wrap(offset);
            const items = itemsByDay[day] ?? [];
            const abs = Math.abs(offset);
            const centre = offset === 0;
            const date = dateOf(day);
            // Only today's card is coloured, wherever it sits in the wheel.
            const isToday = day === today.getDate();
            const weekday = date.toLocaleDateString(undefined, { weekday: "long" });
            const translate = offset * (abs === 2 ? 82 : 122);
            const width = centre ? "88%" : abs === 1 ? "76%" : "64%";
            const height = centre ? "15.5rem" : abs === 1 ? "8.5rem" : "7rem";

            return (
              <div
                key={offset}
                aria-hidden={!centre}
                onClick={() => (centre ? onOpenCalendar(isoOf(day)) : step(offset))}
                className={[
                  "absolute left-1/2 top-1/2 cursor-pointer rounded-3xl border px-5 py-4 transition-all duration-300 ease-out",
                  isToday
                    ? "border-transparent bg-gradient-to-br from-[#1d1470] via-[#2b1a8a] to-brand-purple shadow-[0_20px_44px_-18px_rgba(45,27,143,.7)]"
                    : centre
                      ? "border-brand-purple/30 shadow-[0_20px_44px_-18px_rgba(45,27,143,.35)]"
                      : "border-slate-200 shadow-md",
                  isToday ? "" : "bg-white",
                ].join(" ")}
                style={{
                  width,
                  height,
                  zIndex: 10 - abs,
                  ...(isToday
                    ? { backgroundImage: "linear-gradient(135deg, #1d1470 0%, #2b1a8a 55%, #9b2a86 100%)", backgroundColor: "#2b1a8a" }
                    : { backgroundColor: "#ffffff" }),
                  transform: `translate(-50%, calc(-50% + ${translate}px))`,
                }}
              >
                {!centre && (
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-3xl bg-white ${isToday ? "opacity-20" : abs === 1 ? "opacity-50" : "opacity-75"}`}
                  />
                )}

                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold ${
                      isToday
                        ? centre ? "text-lg text-white/80" : "text-sm text-white/70"
                        : centre ? "text-lg text-slate-500" : "text-sm text-slate-400"
                    }`}
                  >
                    {weekday}
                  </span>

                  {isToday ? (
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold tracking-wide text-brand-navy">
                      TODAY
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-400">Day {day}</span>
                  )}
                </div>

                <p
                  className={`text-center font-extrabold leading-none ${
                    isToday ? "text-white" : "text-brand-navy"
                  } ${
                    centre ? "mt-3 text-5xl" : "mt-1 text-2xl"
                  }`}
                >
                  {date.toLocaleDateString(undefined, { month: "short" })} {day}
                </p>

                {centre && (
                  <p className={`mt-1 text-center text-lg font-bold ${isToday ? "text-white/70" : "text-slate-400"}`}>{year}</p>
                )}

                <div className={`flex flex-col items-center gap-1.5 ${centre ? "mt-4" : "mt-2"}`}>
                  {items.length === 0 ? (
                    <span className={`text-xs font-medium ${isToday ? "text-white/75" : "text-slate-400"}`}>No calendar blocks</span>
                  ) : (
                    items.slice(0, centre ? 2 : 1).map((item) => {
                      const colour = streamColour(item.stream);
                      return (
                      <span
                        key={item.key}
                        className="flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold"
                        style={{
                          backgroundColor: colour.bg,
                          borderColor: colour.border,
                          color: colour.text,
                        }}
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: colour.dot }} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      );
                    })
                  )}

                  {items.length > (centre ? 2 : 1) && (
                    <span className={`text-xs font-bold ${isToday ? "text-white/90" : "text-brand-purple"}`}>
                      +{items.length - (centre ? 2 : 1)} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <footer className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm">
        <span className="flex items-center gap-2 font-medium text-slate-500">
          <ChevronsUpDown className="h-4 w-4 text-brand-purple" />
          Swipe / scroll {daysInMonth}-day loop
        </span>

        <button
          type="button"
          onClick={() => onOpenCalendar(isoOf(selected))}
          className="flex items-center gap-1 font-bold text-brand-purple hover:underline"
        >
          <Plus className="h-4 w-4" />
          Block Practice
        </button>
      </footer>
    </section>
  );
}
