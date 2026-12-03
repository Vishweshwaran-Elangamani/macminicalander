import { CalendarCheck, CalendarDays, Clock3, Server, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type OccupiedVm = {
  templateId: string;
  displayName?: string;
  vmName?: string;
};

type OccupancyBooking = {
  bookingId: string;
  practiceName: string;
  streamName: string;
  status: string;
  fullDay: boolean;
  startTime?: string;
  endTime?: string;
  bookedBy: {
    fullName: string;
    email: string;
  };
  vms: OccupiedVm[];
};

type OccupancyDay = {
  label: "yesterday" | "today" | "tomorrow";
  date: string;
  bookingCount: number;
  occupiedVmCount: number;
  bookings: OccupancyBooking[];
};

type OccupancyResponse = {
  days?: OccupancyDay[];
  detail?: string;
};

type ThreeDayOccupancyCardProps = {
  onOpenCalendar: (date: string) => void;
};

async function readResponse(response: Response): Promise<OccupancyResponse> {
  const body = await response.text();

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as OccupancyResponse;
  } catch {
    return {
      detail: body.trim() || `Request failed with HTTP ${response.status}.`,
    };
  }
}

function formatDate(value: string) {
  if (!value) {
    return "";
  }

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function weekday(value: string) {
  if (!value) {
    return "";
  }

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
  });
}

const ORDER: OccupancyDay["label"][] = ["yesterday", "today", "tomorrow"];

type PracticeGroup = { practice: string; bookings: OccupancyBooking[] };

/** Group the day's bookings by Practice so it is clear who blocks what. */
function groupByPractice(bookings: OccupancyBooking[]): PracticeGroup[] {
  const groups = new Map<string, OccupancyBooking[]>();

  for (const booking of bookings) {
    const name = booking.practiceName || "Unknown Practice";
    groups.set(name, [...(groups.get(name) ?? []), booking]);
  }

  return Array.from(groups, ([practice, items]) => ({
    practice,
    bookings: items,
  }));
}

function labelText(label: OccupancyDay["label"]) {
  if (label === "today") {
    return "Today";
  }

  if (label === "yesterday") {
    return "Yesterday";
  }

  return "Tomorrow";
}

function bookingTime(booking: OccupancyBooking) {
  if (booking.fullDay) {
    return "Full day occupied";
  }

  if (booking.startTime && booking.endTime) {
    return `${booking.startTime} to ` + booking.endTime;
  }

  return "Time unavailable";
}

export function ThreeDayOccupancyCard({
  onOpenCalendar,
}: ThreeDayOccupancyCardProps) {
  const [days, setDays] = useState<OccupancyDay[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/completion/dashboard-occupancy",
        {
          credentials: "include",
        },
      );

      const body = await readResponse(response);

      if (!response.ok) {
        throw new Error(body.detail || "Unable to load VM occupancy.");
      }

      setDays(body.days || []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load VM occupancy.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [load]);

  if (loading) {
    return (
      <section
        aria-busy="true"
        aria-label="Loading VM occupancy"
        className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.45fr_1fr]"
      >
        {[0, 1, 2].map((n) => (
          <div
            key={n}
            className={`animate-pulse rounded-3xl bg-white/70 ${n === 1 ? "h-80" : "h-64"}`}
          />
        ))}
      </section>
    );
  }

  if (error) {
    return (
      <section className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6">
        <p className="font-bold text-red-900">VM occupancy unavailable</p>

        <p className="mt-2 text-sm text-red-800">{error}</p>

        <button
          type="button"
          onClick={() => {
            void load();
          }}
          className="mt-4 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-bold text-red-800"
        >
          Retry
        </button>
      </section>
    );
  }

  const ordered = ORDER.map((label) =>
    days.find((day) => day.label === label),
  ).filter((day): day is OccupancyDay => Boolean(day));

  return (
    <section className="mt-6">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-brand-navy">Calendar blocks</h2>

          <p className="mt-1 text-sm text-slate-600">
            Which Practices and Streams block the calendar: yesterday, today
            and tomorrow.
          </p>
        </div>

        <CalendarDays className="hidden h-7 w-7 text-brand-purple sm:block" />
      </header>

      <div className="mt-4 grid items-stretch gap-4 lg:grid-cols-[1fr_1.45fr_1fr]">
        {ordered.map((day) => {
          const today = day.label === "today";
          const groups = groupByPractice(day.bookings);
          const streams = new Set(
            day.bookings.map((b) => `${b.practiceName}/${b.streamName}`),
          ).size;
          const limit = today ? 6 : 3;
          let shown = 0;

          return (
            <button
              key={day.label}
              type="button"
              onClick={() => onOpenCalendar(day.date)}
              className={[
                "flex min-w-0 flex-col rounded-3xl border text-left transition hover:-translate-y-0.5",
                // Today first on small screens, centre on large screens
                today ? "order-first lg:order-none" : "",
                today
                  ? "border-transparent bg-gradient-to-br from-[#1d1470] via-[#2b1a8a] to-brand-purple p-7 text-white shadow-[0_28px_60px_-24px_rgba(45,27,143,.7)] lg:py-9"
                  : "border-slate-200 bg-white p-5 text-slate-950 shadow-md hover:shadow-lg",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={[
                      "text-xs font-bold uppercase tracking-[0.18em]",
                      today ? "text-white/70" : "text-slate-500",
                    ].join(" ")}
                  >
                    {labelText(day.label)}
                  </span>

                  <h3
                    className={[
                      "mt-1 font-bold",
                      today ? "text-3xl" : "text-xl",
                    ].join(" ")}
                  >
                    {weekday(day.date)}, {formatDate(day.date)}
                  </h3>
                </div>

                <span
                  className={[
                    "shrink-0 rounded-full px-3 py-1 text-xs font-bold",
                    day.bookings.length === 0
                      ? today
                        ? "bg-white/15 text-white"
                        : "bg-emerald-50 text-emerald-700"
                      : today
                        ? "bg-white text-brand-navy"
                        : "bg-brand-purple/10 text-brand-purple",
                  ].join(" ")}
                >
                  {day.bookings.length === 0 ? "Free" : "Blocked"}
                </span>
              </div>

              <div
                className={[
                  "mt-5 grid gap-3 rounded-2xl p-4",
                  today ? "grid-cols-4 bg-white/10" : "grid-cols-3 bg-slate-50",
                ].join(" ")}
              >
                {[
                  ["Practices", groups.length],
                  ["Streams", streams],
                  ["VMs", day.occupiedVmCount],
                  ...(today ? [["Bookings", day.bookingCount]] : []),
                ].map(([name, value]) => (
                  <div key={name}>
                    <span
                      className={[
                        "block text-[0.7rem] font-semibold uppercase tracking-wide",
                        today ? "text-white/70" : "text-slate-500",
                      ].join(" ")}
                    >
                      {name}
                    </span>

                    <strong className={`mt-0.5 block ${today ? "text-3xl" : "text-2xl"}`}>
                      {value}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex-1 space-y-3">
                {day.bookings.length === 0 ? (
                  <div
                    className={[
                      "flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-8 text-center",
                      today
                        ? "border-white/30 text-white/85"
                        : "border-slate-300 text-slate-500",
                    ].join(" ")}
                  >
                    <CalendarCheck className="h-7 w-7" />

                    <p className="mt-2 text-sm font-semibold">
                      Nothing is blocked
                    </p>

                    <p className="mt-0.5 text-xs">
                      {today
                        ? "The calendar is free today."
                        : "The calendar is free this day."}
                    </p>
                  </div>
                ) : (
                  groups.map((group) => {
                    const items = group.bookings.filter(() => {
                      shown += 1;

                      return shown <= limit;
                    });

                    if (items.length === 0) {
                      return null;
                    }

                    return (
                      <div key={group.practice}>
                        <p
                          className={[
                            "mb-1.5 truncate text-xs font-bold uppercase tracking-wide",
                            today ? "text-[#f6a6dd]" : "text-brand-purple",
                          ].join(" ")}
                        >
                          {group.practice}
                        </p>

                        <div className="space-y-2">
                          {items.map((booking) => (
                            <div
                              key={booking.bookingId}
                              className={[
                                "rounded-xl border p-3",
                                today
                                  ? "border-white/15 bg-white/10"
                                  : "border-slate-200 bg-slate-50",
                              ].join(" ")}
                            >
                              <strong className="block truncate">
                                {booking.streamName}
                              </strong>

                              {booking.vms.map((vm) => (
                                <span
                                  key={vm.templateId}
                                  className={[
                                    "mt-1.5 flex items-center gap-2 text-xs font-semibold",
                                    today ? "text-white" : "text-emerald-800",
                                  ].join(" ")}
                                >
                                  <Server className="h-3.5 w-3.5 shrink-0" />

                                  <span className="truncate">
                                    {vm.vmName || vm.displayName || "Approved VM"}
                                  </span>
                                </span>
                              ))}

                              <span
                                className={[
                                  "mt-1.5 flex items-center gap-2 text-xs",
                                  today ? "text-white/80" : "text-slate-600",
                                ].join(" ")}
                              >
                                <Clock3 className="h-3.5 w-3.5 shrink-0" />

                                {bookingTime(booking)}
                              </span>

                              {today && (
                                <span className="mt-1 flex items-center gap-2 text-xs text-white/80">
                                  <UserRound className="h-3.5 w-3.5 shrink-0" />
                                  Booked by {booking.bookedBy?.fullName ?? "Unknown"}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}

                {day.bookings.length > limit && (
                  <p
                    className={[
                      "text-xs font-bold",
                      today ? "text-white/90" : "text-brand-purple",
                    ].join(" ")}
                  >
                    +{day.bookings.length - limit} more booking(s)
                  </p>
                )}
              </div>

              <span
                className={[
                  "mt-4 block text-xs font-bold",
                  today ? "text-white" : "text-brand-purple",
                ].join(" ")}
              >
                Open Common Calendar →
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
