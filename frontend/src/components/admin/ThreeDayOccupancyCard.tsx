import { CalendarDays, Clock3, Server, UserRound } from "lucide-react";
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
      <section className="mt-6 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
        <p className="font-bold text-slate-950">Loading VM occupancy...</p>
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

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-950">VM Occupancy</h2>

          <p className="mt-1 text-sm text-slate-600">
            Yesterday, today, and tomorrow booking activity.
          </p>
        </div>

        <CalendarDays className="h-7 w-7 text-blue-700" />
      </header>

      <div className="grid gap-0 lg:grid-cols-3">
        {days.map((day) => {
          const today = day.label === "today";

          return (
            <button
              key={day.label}
              type="button"
              onClick={() => onOpenCalendar(day.date)}
              className={[
                "min-w-0 border-b p-5 text-left transition hover:bg-blue-50 lg:border-b-0 lg:border-r",
                today
                  ? "bg-blue-700 text-white hover:bg-blue-800"
                  : "bg-white text-slate-950",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={[
                      "text-xs font-bold uppercase tracking-[0.18em]",
                      today ? "text-blue-100" : "text-slate-500",
                    ].join(" ")}
                  >
                    {labelText(day.label)}
                  </span>

                  <h3
                    className={[
                      "mt-1 font-bold",
                      today ? "text-2xl" : "text-lg",
                    ].join(" ")}
                  >
                    {formatDate(day.date)}
                  </h3>
                </div>

                {today && (
                  <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                    TODAY
                  </span>
                )}
              </div>

              <div
                className={[
                  "mt-5 grid grid-cols-2 gap-3 rounded-xl p-4",
                  today ? "bg-white/10" : "bg-slate-50",
                ].join(" ")}
              >
                <div>
                  <span
                    className={[
                      "text-xs",
                      today ? "text-blue-100" : "text-slate-500",
                    ].join(" ")}
                  >
                    Occupied VMs
                  </span>

                  <strong className="mt-1 block text-2xl">
                    {day.occupiedVmCount}
                  </strong>
                </div>

                <div>
                  <span
                    className={[
                      "text-xs",
                      today ? "text-blue-100" : "text-slate-500",
                    ].join(" ")}
                  >
                    Bookings
                  </span>

                  <strong className="mt-1 block text-2xl">
                    {day.bookingCount}
                  </strong>
                </div>
              </div>

              <div className="mt-4 max-h-64 space-y-3 overflow-y-auto overscroll-contain pr-1">
                {day.bookings.length === 0 ? (
                  <p
                    className={[
                      "rounded-lg border p-3 text-sm",
                      today
                        ? "border-white/20 bg-white/10 text-blue-50"
                        : "border-slate-200 bg-slate-50 text-slate-600",
                    ].join(" ")}
                  >
                    No occupied bookings.
                  </p>
                ) : (
                  day.bookings.slice(0, 4).map((booking) => (
                    <div
                      key={booking.bookingId}
                      className={[
                        "rounded-xl border p-3",
                        today
                          ? "border-white/20 bg-white/10"
                          : "border-slate-200 bg-slate-50",
                      ].join(" ")}
                    >
                      <strong className="block truncate">
                        {booking.streamName}
                      </strong>

                      <span
                        className={[
                          "mt-1 block truncate text-xs",
                          today ? "text-blue-100" : "text-slate-600",
                        ].join(" ")}
                      >
                        {booking.practiceName}
                      </span>

                      {booking.vms.map((vm) => (
                        <span
                          key={vm.templateId}
                          className={[
                            "mt-2 flex items-center gap-2 text-xs font-semibold",
                            today ? "text-white" : "text-emerald-800",
                          ].join(" ")}
                        >
                          <Server className="h-3.5 w-3.5" />

                          {vm.vmName || vm.displayName || "Approved VM"}
                        </span>
                      ))}

                      <span
                        className={[
                          "mt-2 flex items-center gap-2 text-xs",
                          today ? "text-blue-100" : "text-slate-600",
                        ].join(" ")}
                      >
                        <Clock3 className="h-3.5 w-3.5" />

                        {bookingTime(booking)}
                      </span>

                      <span
                        className={[
                          "mt-1 flex items-center gap-2 text-xs",
                          today ? "text-blue-100" : "text-slate-600",
                        ].join(" ")}
                      >
                        <UserRound className="h-3.5 w-3.5" />
                        Booked by {booking.bookedBy.fullName}
                      </span>
                    </div>
                  ))
                )}

                {day.bookings.length > 4 && (
                  <p
                    className={[
                      "text-xs font-bold",
                      today ? "text-blue-100" : "text-blue-700",
                    ].join(" ")}
                  >
                    +{day.bookings.length - 4} more booking(s)
                  </p>
                )}
              </div>

              <span
                className={[
                  "mt-4 block text-xs font-bold",
                  today ? "text-white" : "text-blue-700",
                ].join(" ")}
              >
                Open Common Calendar
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
