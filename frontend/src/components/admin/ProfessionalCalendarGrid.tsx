import { streamColour } from "./streamColours";
import {
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

export type CalendarGridBooking = {
  bookingId: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  fullDay?: boolean;
  bookingType?: "STREAM" | "ADMIN_TEAM";
  isAdminBooking?: boolean;
  status: string;
  purpose?: string | null;
  reason?: string | null;
  stream?: {
    streamId: string;
    name: string;
  };

  streamName?: string | null;
  practice?: {
    practiceId: string;
    name: string;
  };

  practiceName?: string | null;
  createdBy?: {
    fullName: string;
    email: string;
    role: string;
  };
};

function gridStreamName(booking: CalendarGridBooking) {
  return (
    safeStreamName(booking)?.trim() ||
    booking.streamName?.trim() ||
    (booking.bookingType === "ADMIN_TEAM" ? "All Streams" : "Unknown Stream")
  );
}

function gridPracticeName(booking: CalendarGridBooking) {
  return (
    safePracticeName(booking)?.trim() ||
    booking.practiceName?.trim() ||
    (booking.bookingType === "ADMIN_TEAM" ? "Admin Team" : "Unknown Practice")
  );
}

function safeStreamName(booking: CalendarGridBooking): string {
  const nestedName = booking.stream?.name;

  const flatName = booking.streamName;

  if (typeof nestedName === "string" && nestedName.trim()) {
    return nestedName.trim();
  }

  if (typeof flatName === "string" && flatName.trim()) {
    return flatName.trim();
  }

  return booking.bookingType === "ADMIN_TEAM"
    ? "All Streams"
    : "Unknown Stream";
}

function safePracticeName(booking: CalendarGridBooking): string {
  const nestedName = booking.practice?.name;

  const flatName = booking.practiceName;

  if (typeof nestedName === "string" && nestedName.trim()) {
    return nestedName.trim();
  }

  if (typeof flatName === "string" && flatName.trim()) {
    return flatName.trim();
  }

  return booking.bookingType === "ADMIN_TEAM"
    ? "Admin Team"
    : "Unknown Practice";
}

type SelectionPhase = "idle" | "selecting-end" | "complete";

type DateRange = {
  start: string;
  end: string;
};

type ProfessionalCalendarGridProps = {
  year: number;
  month: number;
  bookings: CalendarGridBooking[];
  colorForStatus?: (status: string) => string;
  onRangeConfirm: (startDate: string, endDate: string) => void;
  onBookingOpen: (booking: CalendarGridBooking, clickedDate: string) => void;
};

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function toDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function fromDateKey(value: string) {
  const [yearValue, monthValue, dayValue] = value.split("-").map(Number);

  return new Date(yearValue, monthValue - 1, dayValue);
}

function normalizeRange(first: string, second: string): DateRange {
  if (first.localeCompare(second) <= 0) {
    return {
      start: first,
      end: second,
    };
  }

  return {
    start: second,
    end: first,
  };
}

function formatDate(value: string) {
  return fromDateKey(value).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function createMonthGrid(year: number, month: number) {
  const firstDay = new Date(year, month - 1, 1);
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - firstDay.getDay());

  // Render through the week containing day 7 of the following month.
  const nextMonthDaySeven = new Date(year, month, 7);
  const gridEnd = new Date(nextMonthDaySeven);
  gridEnd.setDate(
    nextMonthDaySeven.getDate() + (6 - nextMonthDaySeven.getDay()),
  );

  const days: Date[] = [];
  const cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function bookingWindowEnd(today: Date) {
  return new Date(today.getFullYear(), today.getMonth() + 1, 7);
}

export function ProfessionalCalendarGrid({
  year,
  month,
  bookings,
  onRangeConfirm,
  onBookingOpen,
}: ProfessionalCalendarGridProps) {
  const [phase, setPhase] = useState<SelectionPhase>("idle");

  const [startDate, setStartDate] = useState("");

  const [endDate, setEndDate] = useState("");

  const [hoverDate, setHoverDate] = useState("");

  const [expandedDates, setExpandedDates] = useState<Set<string>>(
    () => new Set(),
  );

  const [selectionMessage, setSelectionMessage] = useState("");

  const days = useMemo(() => createMonthGrid(year, month), [month, year]);

  const currentDate = new Date();
  const today = toDateKey(currentDate);
  const maximumBookableDate = toDateKey(bookingWindowEnd(currentDate));

  const displayRange = useMemo<DateRange | null>(() => {
    if (!startDate) {
      return null;
    }

    if (endDate) {
      return normalizeRange(startDate, endDate);
    }

    if (phase === "selecting-end" && hoverDate) {
      return normalizeRange(startDate, hoverDate);
    }

    return {
      start: startDate,
      end: startDate,
    };
  }, [endDate, hoverDate, phase, startDate]);

  const fullyOccupiedDatesInRange = useMemo(() => {
    if (!displayRange) {
      return [];
    }

    const occupied = new Set<string>();

    const blockingStatuses = new Set([
      "CONFIRMED",
      "ADMIN_BOOKING",
      "ADMIN_TEAM",
      "OVERRIDDEN",
      "CONFLICT_RESOLVED",
      "REMOVED_BLOCKED",
    ]);

    for (const booking of bookings) {
      if (!blockingStatuses.has(booking.status)) {
        continue;
      }

      const isFullyOccupied =
        booking.status === "REMOVED_BLOCKED" ||
        Boolean(booking.fullDay) ||
        (booking.startTime === "00:00" && booking.endTime === "23:59");

      if (!isFullyOccupied) {
        continue;
      }

      if (
        booking.endDate < displayRange.start ||
        booking.startDate > displayRange.end
      ) {
        continue;
      }

      const firstDate =
        booking.startDate > displayRange.start
          ? booking.startDate
          : displayRange.start;

      const lastDate =
        booking.endDate < displayRange.end ? booking.endDate : displayRange.end;

      const current = fromDateKey(firstDate);

      const rangeEnd = fromDateKey(lastDate);

      while (current <= rangeEnd) {
        occupied.add(toDateKey(current));

        current.setDate(current.getDate() + 1);
      }
    }

    return Array.from(occupied).sort();
  }, [bookings, displayRange]);

  const timedOccupiedDatesInRange = useMemo(() => {
    if (!displayRange) {
      return [];
    }

    const occupied = new Set<string>();

    const activeStatuses = new Set([
      "CONFIRMED",
      "ADMIN_BOOKING",
      "ADMIN_TEAM",
      "OVERRIDDEN",
      "CONFLICT_RESOLVED",
    ]);

    for (const booking of bookings) {
      if (!activeStatuses.has(booking.status)) {
        continue;
      }

      const isFullDay =
        Boolean(booking.fullDay) ||
        (booking.startTime === "00:00" && booking.endTime === "23:59");

      if (isFullDay) {
        continue;
      }

      if (
        booking.endDate < displayRange.start ||
        booking.startDate > displayRange.end
      ) {
        continue;
      }

      const firstDate =
        booking.startDate > displayRange.start
          ? booking.startDate
          : displayRange.start;

      const lastDate =
        booking.endDate < displayRange.end ? booking.endDate : displayRange.end;

      const current = fromDateKey(firstDate);

      const rangeEnd = fromDateKey(lastDate);

      while (current <= rangeEnd) {
        const date = toDateKey(current);

        if (!fullyOccupiedDatesInRange.includes(date)) {
          occupied.add(date);
        }

        current.setDate(current.getDate() + 1);
      }
    }

    return Array.from(occupied).sort();
  }, [bookings, displayRange, fullyOccupiedDatesInRange]);

  const selectedRangeIsUnavailable = fullyOccupiedDatesInRange.length > 0;

  const unavailableDatesInRange = useMemo(() => {
    if (!displayRange) {
      return [];
    }

    const unavailable = new Set<string>();

    const blockingStatuses = new Set([
      "CONFIRMED",
      "ADMIN_BOOKING",
      "ADMIN_TEAM",
      "OVERRIDDEN",
      "CONFLICT_RESOLVED",
      "REMOVED_BLOCKED",
    ]);

    for (const booking of bookings) {
      if (!blockingStatuses.has(booking.status)) {
        continue;
      }

      const blocksFullDay =
        booking.status === "REMOVED_BLOCKED" ||
        Boolean(booking.fullDay) ||
        (booking.startTime === "00:00" && booking.endTime === "23:59");

      if (!blocksFullDay) {
        continue;
      }

      if (
        booking.endDate < displayRange.start ||
        booking.startDate > displayRange.end
      ) {
        continue;
      }

      const firstDate =
        booking.startDate > displayRange.start
          ? booking.startDate
          : displayRange.start;

      const finalDate =
        booking.endDate < displayRange.end ? booking.endDate : displayRange.end;

      const cursor = fromDateKey(firstDate);

      const last = fromDateKey(finalDate);

      while (cursor <= last) {
        unavailable.add(toDateKey(cursor));

        cursor.setDate(cursor.getDate() + 1);
      }
    }

    return Array.from(unavailable).sort();
  }, [bookings, displayRange]);

  const timedBookingDatesInRange = useMemo(() => {
    if (!displayRange) {
      return [];
    }

    const timedDates = new Set<string>();

    const activeStatuses = new Set([
      "CONFIRMED",
      "ADMIN_BOOKING",
      "ADMIN_TEAM",
      "OVERRIDDEN",
      "CONFLICT_RESOLVED",
    ]);

    for (const booking of bookings) {
      if (!activeStatuses.has(booking.status)) {
        continue;
      }

      const isFullDay =
        Boolean(booking.fullDay) ||
        (booking.startTime === "00:00" && booking.endTime === "23:59");

      if (isFullDay) {
        continue;
      }

      if (
        booking.endDate < displayRange.start ||
        booking.startDate > displayRange.end
      ) {
        continue;
      }

      const firstDate =
        booking.startDate > displayRange.start
          ? booking.startDate
          : displayRange.start;

      const finalDate =
        booking.endDate < displayRange.end ? booking.endDate : displayRange.end;

      const cursor = fromDateKey(firstDate);

      const last = fromDateKey(finalDate);

      while (cursor <= last) {
        const date = toDateKey(cursor);

        if (!unavailableDatesInRange.includes(date)) {
          timedDates.add(date);
        }

        cursor.setDate(cursor.getDate() + 1);
      }
    }

    return Array.from(timedDates).sort();
  }, [bookings, displayRange, unavailableDatesInRange]);

  const rangeIsUnavailable = unavailableDatesInRange.length > 0;

  const rangeHasTimedBookings = timedBookingDatesInRange.length > 0;

  void rangeHasTimedBookings;

  // Older compatibility values retained while
  // the Calendar uses unavailableDatesInRange and
  // timedBookingDatesInRange for the active UI.
  void selectionMessage;
  void timedOccupiedDatesInRange;
  void rangeIsUnavailable;

  function clearSelection() {
    setPhase("idle");
    setStartDate("");
    setEndDate("");
    setHoverDate("");
    setSelectionMessage("");
  }

  function beginSelection(selectedDate: string) {
    setStartDate(selectedDate);

    setEndDate("");
    setHoverDate("");

    setPhase("selecting-end");
  }

  function handleDateSelection(selectedDate: string) {
    if (phase === "idle" || phase === "complete" || !startDate) {
      beginSelection(selectedDate);

      return;
    }

    const normalized = normalizeRange(startDate, selectedDate);

    setStartDate(normalized.start);

    setEndDate(normalized.end);

    setHoverDate("");

    setPhase("complete");
  }

  function changeEndDate() {
    if (!startDate || selectedRangeIsUnavailable) {
      return;
    }

    setEndDate("");
    setHoverDate("");

    setPhase("selecting-end");
  }

  function confirmSelection() {
    if (!startDate) {
      setSelectionMessage("Select a date before continuing.");
      return;
    }

    if (unavailableDatesInRange.length > 0) {
      setSelectionMessage(
        "Booking is not allowed because " +
          "the selected range contains " +
          "fully occupied or blocked dates: " +
          unavailableDatesInRange.map(formatDate).join(", ") +
          ". Clear the range and choose " +
          "different dates.",
      );
      return;
    }

    setSelectionMessage("");

    const normalized = normalizeRange(startDate, endDate || startDate);

    onRangeConfirm(normalized.start, normalized.end);

    clearSelection();
  }

  function toggleExpandedDate(selectedDate: string) {
    setExpandedDates((current) => {
      const updated = new Set(current);

      if (updated.has(selectedDate)) {
        updated.delete(selectedDate);
      } else {
        updated.add(selectedDate);
      }

      return updated;
    });
  }

  function bookingsForDate(date: string) {
    return bookings.filter(
      (booking) =>
        booking.startDate <= date &&
        booking.endDate >= date &&
        !["REMOVED_OPEN", "CANCELLED", "REJECTED"].includes(booking.status),
    );
  }

  return (
    <section>
      {phase !== "idle" && (
        <div
          id="calendar-range-controls"
          className="m-4 rounded-xl border border-blue-300 bg-blue-50 p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CalendarRange className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

              <div>
                <p className="font-bold text-blue-950">
                  {phase === "selecting-end"
                    ? "Select an end date"
                    : "Date range selected"}
                </p>

                <p className="mt-1 text-sm text-blue-800">
                  {phase === "selecting-end"
                    ? `${formatDate(
                        startDate,
                      )}. Select another date, or continue for a one-day booking.`
                    : `${formatDate(startDate)} to ${formatDate(endDate)}`}
                </p>

                <p className="mt-1 text-xs leading-5 text-blue-700">
                  Gray dates belong to another month and cannot be selected.
                  Reverse date ranges are corrected automatically.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {phase === "complete" && (
                <button
                  type="button"
                  onClick={changeEndDate}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-300 bg-white px-4 py-2 font-bold text-blue-800 transition hover:bg-blue-100"
                >
                  <RotateCcw className="h-4 w-4" />
                  Change End Date
                </button>
              )}

              <button
                type="button"
                onClick={clearSelection}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-300 bg-white px-4 py-2 font-bold text-blue-800 transition hover:bg-blue-100"
              >
                <X className="h-4 w-4" />
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmSelection}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-bold text-white shadow-sm transition hover:bg-blue-800"
              >
                <Check className="h-4 w-4" />

                {phase === "selecting-end"
                  ? "Book This Date"
                  : "Continue Booking"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <div className="min-w-[840px]">
          <div className="grid grid-cols-7 border-l border-t border-slate-300">
            {WEEKDAYS.map((weekday) => (
              <div
                key={weekday}
                className="border-b border-r border-slate-300 bg-slate-100 px-3 py-3 text-center"
              >
                <span className="hidden text-xs font-bold uppercase tracking-wide text-slate-600 sm:inline">
                  {weekday}
                </span>

                <span className="text-xs font-bold uppercase tracking-wide text-slate-600 sm:hidden">
                  {weekday.slice(0, 3)}
                </span>
              </div>
            ))}

            {days.map((day) => {
              const date = toDateKey(day);

              const isCurrentMonth =
                day.getFullYear() === year && day.getMonth() === month - 1;

              const isToday = date === today;

              const isPast = date < today;

              const followingMonth = new Date(year, month, 1);
              const isNextMonthFirstSeven =
                day.getFullYear() === followingMonth.getFullYear() &&
                day.getMonth() === followingMonth.getMonth() &&
                day.getDate() <= 7;

              const isInsideDisplayedBookingWindow =
                isCurrentMonth || isNextMonthFirstSeven;

              const isSelectable =
                isInsideDisplayedBookingWindow &&
                !isPast &&
                date <= maximumBookableDate;

              const isStart = displayRange?.start === date;

              const isEnd = displayRange?.end === date;

              const isInRange =
                isSelectable &&
                Boolean(displayRange) &&
                date >= displayRange!.start &&
                date <= displayRange!.end;

              // Load booking cards for current month and next month days 1-7.
              const dateBookings = isInsideDisplayedBookingWindow
                ? bookingsForDate(date)
                : [];

              const isExpanded = expandedDates.has(date);

              const visibleBookings = isExpanded
                ? dateBookings
                : dateBookings.slice(0, 3);

              const hiddenBookingCount = Math.max(dateBookings.length - 3, 0);

              const hasFullDayBooking = dateBookings.some(
                (booking) =>
                  Boolean(booking.fullDay) ||
                  (booking.startTime === "00:00" &&
                    booking.endTime === "23:59"),
              );

              const timedBookings = dateBookings
                .filter(
                  (booking) =>
                    !booking.fullDay && booking.startTime && booking.endTime,
                )
                .map((booking) => ({
                  start: booking.startTime || "00:00",
                  end: booking.endTime || "23:59",
                }))
                .sort((first, second) =>
                  first.start.localeCompare(second.start),
                );

              const mergedOccupiedPeriods: Array<{
                start: string;
                end: string;
              }> = [];

              for (const occupied of timedBookings) {
                const previous =
                  mergedOccupiedPeriods[mergedOccupiedPeriods.length - 1];

                if (!previous || occupied.start > previous.end) {
                  mergedOccupiedPeriods.push({
                    ...occupied,
                  });
                } else if (occupied.end > previous.end) {
                  previous.end = occupied.end;
                }
              }

              const availablePeriods: string[] = [];

              if (!hasFullDayBooking) {
                let availableFrom = "00:00";

                for (const occupied of mergedOccupiedPeriods) {
                  if (availableFrom < occupied.start) {
                    availablePeriods.push(
                      `${availableFrom} to ${occupied.start}`,
                    );
                  }

                  if (occupied.end > availableFrom) {
                    availableFrom = occupied.end;
                  }
                }

                if (availableFrom < "23:59") {
                  availablePeriods.push(`${availableFrom} to 23:59`);
                }
              }

              const availabilityLabel = hasFullDayBooking
                ? "Full day occupied"
                : timedBookings.length > 0
                  ? "Time available"
                  : "Available";

              const cellClass = [
                "relative min-h-36 border-b border-r border-slate-300 p-2 text-left align-top transition-colors duration-150",
                isSelectable
                  ? "cursor-pointer " + "hover:!bg-blue-50"
                  : "cursor-not-allowed " + "text-slate-400",
                !isInsideDisplayedBookingWindow
                  ? "!bg-slate-200 opacity-55"
                  : "",
                isPast && isCurrentMonth
                  ? "!bg-slate-200 opacity-60"
                  : "",
                isSelectable && !isInRange
                  ? "!bg-emerald-50/30"
                  : "",
                isInRange
                  ? "!bg-blue-100 " +
                    "shadow-[inset_0_2px_0_rgba(37,99,235,0.22),inset_0_-2px_0_rgba(37,99,235,0.22)]"
                  : "",
                isStart && isSelectable
                  ? "!bg-blue-200 " +
                    "z-[1] ring-2 " +
                    "ring-inset " +
                    "ring-blue-700"
                  : "",
                isEnd && !isStart && isSelectable
                  ? "!bg-blue-200 " +
                    "z-[1] ring-2 " +
                    "ring-inset " +
                    "ring-blue-700"
                  : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={date}
                  role={isSelectable ? "button" : undefined}
                  tabIndex={isSelectable ? 0 : -1}
                  aria-disabled={!isSelectable}
                  aria-label={
                    isSelectable
                      ? `Select ${formatDate(date)}`
                      : `${formatDate(date)}, unavailable`
                  }
                  onClick={() => {
                    if (isSelectable && !hasFullDayBooking) {
                      handleDateSelection(date);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (
                      isSelectable &&
                      !hasFullDayBooking &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();

                      handleDateSelection(date);
                    }
                  }}
                  onMouseEnter={() => {
                    if (isSelectable && phase === "selecting-end") {
                      setHoverDate(date);
                    }
                  }}
                  onMouseLeave={() => {
                    if (phase === "selecting-end") {
                      setHoverDate("");
                    }
                  }}
                  className={cellClass}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={[
                        "inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm font-bold",
                        isToday && isCurrentMonth
                          ? "bg-blue-700 " + "text-white"
                          : "",
                        isInsideDisplayedBookingWindow
                          ? "text-slate-950"
                          : "text-slate-400",
                      ].join(" ")}
                    >
                      {day.getDate()}
                    </span>

                    {isPast && isCurrentMonth && (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500">
                        Past
                      </span>
                    )}

                    {!isCurrentMonth && (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500">
                        {day.toLocaleString(undefined, {
                          month: "short",
                        })}
                      </span>
                    )}
                  </div>

                  {isSelectable && (
                    <div
                      className={[
                        "mt-2 rounded-md border px-2 py-1.5 text-xs font-bold",
                        hasFullDayBooking
                          ? "border-red-300 " + "bg-red-50 " + "text-red-800"
                          : timedBookings.length > 0
                            ? "border-amber-300 " +
                              "bg-amber-50 " +
                              "text-amber-800"
                            : "border-emerald-300 " +
                              "bg-emerald-50 " +
                              "text-emerald-800",
                      ].join(" ")}
                    >
                      <span className="block">
                        Availability: {availabilityLabel}
                      </span>

                      {!hasFullDayBooking &&
                        timedBookings.length > 0 &&
                        availablePeriods.length > 0 && (
                          <span className="mt-1 block font-normal">
                            {availablePeriods.slice(0, 2).join(", ")}
                          </span>
                        )}
                    </div>
                  )}

                  <div className="mt-2 space-y-1">
                    {visibleBookings.map((booking) => (
                      <button
                        type="button"
                        key={booking.bookingId}
                        onClick={(event) => {
                          event.stopPropagation();

                          onBookingOpen(booking, date);
                        }}
                        className="block w-full rounded border border-l-4 px-2 py-1.5 text-left text-xs shadow-sm transition hover:brightness-95"
                        style={{
                          backgroundColor: streamColour(gridStreamName(booking)).bg,
                          borderColor: streamColour(gridStreamName(booking)).border,
                          borderLeftColor: streamColour(gridStreamName(booking)).dot,
                          color: streamColour(gridStreamName(booking)).text,
                        }}
                      >
                        <span className="block truncate text-sm font-bold">
                          {gridStreamName(booking) === "All Streams"
                            ? "Admin Team"
                            : gridStreamName(booking)}
                        </span>

                        <span className="mt-0.5 block truncate text-[11px] font-medium opacity-80">
                          {gridPracticeName(booking)}

                          {booking.purpose ? ` · ${booking.purpose}` : ""}
                        </span>

                        {!["CONFIRMED", "ADMIN_BOOKING", "COMPLETED"].includes(booking.status) && (
                          <span className="mt-1 inline-flex rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                            {booking.status.replace(/_/g, " ")}
                          </span>
                        )}

                        {booking.fullDay ||
                        (booking.startTime === "00:00" &&
                          booking.endTime === "23:59") ? (
                          <span className="mt-1 inline-flex rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                            Full day occupied
                          </span>
                        ) : booking.startTime ? (
                          <span className="mt-1 inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            {booking.startTime}
                            {" to "}
                            {booking.endTime}
                          </span>
                        ) : null}

                        {(booking.status === "REMOVED_BLOCKED" ||
                          booking.isAdminBooking ||
                          booking.bookingType === "ADMIN_TEAM" ||
                          booking.createdBy?.role?.toUpperCase() === "ADMIN" ||
                          booking.createdBy?.role?.toUpperCase() ===
                            "SUPERADMIN" ||
                          gridStreamName(booking) === "All Streams") && (
                          <span className="mt-1 inline-flex rounded-md border border-blue-300 bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-900">
                            {booking.status === "REMOVED_BLOCKED"
                              ? "Admin occupied · blocked"
                              : "Admin occupied"}
                          </span>
                        )}

                        {booking.createdBy?.fullName && (
                          <span className="mt-1 block truncate text-[10px] text-slate-500">
                            Booked by {booking.createdBy.fullName}
                          </span>
                        )}
                      </button>
                    ))}

                    {hiddenBookingCount > 0 && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();

                          toggleExpandedDate(date);
                        }}
                        aria-expanded={isExpanded}
                        className="flex w-full items-center justify-between rounded-md bg-blue-50 px-2 py-1.5 text-left text-xs font-bold text-blue-700 transition hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <span>
                          {isExpanded
                            ? "Show less"
                            : `+${hiddenBookingCount} more`}
                        </span>

                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {phase !== "idle" && (
        <aside
          className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-end justify-center"
          aria-label="Selected date booking controls"
        >
          <div className="relative flex items-end">
            <div
              className={[
                "mb-2 mr-[-16px] max-w-[390px] rounded-2xl border bg-white/95 py-3 pl-4 pr-20 shadow-2xl backdrop-blur",
                unavailableDatesInRange.length > 0
                  ? "border-red-400"
                  : timedBookingDatesInRange.length > 0
                    ? "border-amber-400"
                    : "border-blue-300",
              ].join(" ")}
            >
              <button
                type="button"
                aria-label="Close selected date popup"
                title="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  clearSelection();
                }}
                className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-2xl font-bold leading-none text-slate-600 shadow-md transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-400"
              >
                <span aria-hidden="true" className="-mt-0.5">
                  —
                </span>
              </button>

              <p
                className={[
                  "text-sm font-bold",
                  unavailableDatesInRange.length > 0
                    ? "text-red-800"
                    : timedBookingDatesInRange.length > 0
                      ? "text-amber-900"
                      : "text-blue-950",
                ].join(" ")}
              >
                {unavailableDatesInRange.length > 0
                  ? "This range cannot be booked"
                  : timedBookingDatesInRange.length > 0
                    ? "Choose an available time"
                    : phase === "complete"
                      ? "Selected range is ready"
                      : "Start date selected"}
              </p>

              {unavailableDatesInRange.length > 0 ? (
                <div
                  role="alert"
                  className="mt-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs leading-5 text-red-800"
                >
                  <strong className="block">
                    Fully occupied or blocked date:
                  </strong>

                  <span className="block">
                    {unavailableDatesInRange.map(formatDate).join(", ")}
                  </span>

                  <span className="mt-1 block">
                    Clear this range and choose dates that do not include an
                    occupied day.
                  </span>
                </div>
              ) : timedBookingDatesInRange.length > 0 ? (
                <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  <strong className="block">
                    Timed bookings already exist:
                  </strong>

                  <span className="block">
                    {timedBookingDatesInRange.map(formatDate).join(", ")}
                  </span>

                  <span className="mt-1 block">
                    Continue to the booking form and choose a free time. An
                    occupied time will be rejected.
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {phase === "complete"
                    ? `${formatDate(startDate)} to ${formatDate(endDate)}`
                    : `${formatDate(
                        startDate,
                      )}. Select an end date or book this date.`}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={clearSelection}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  Clear and choose another
                </button>

                <button
                  type="button"
                  onClick={confirmSelection}
                  disabled={unavailableDatesInRange.length > 0}
                  aria-disabled={unavailableDatesInRange.length > 0}
                  title={
                    unavailableDatesInRange.length > 0
                      ? "Booking is blocked because " +
                        "the selected range contains " +
                        "a fully occupied date."
                      : undefined
                  }
                  className={[
                    "rounded-lg px-4 py-2 text-xs font-bold text-white shadow-sm transition",
                    unavailableDatesInRange.length > 0
                      ? "cursor-not-allowed " + "bg-red-300"
                      : "bg-blue-700 " +
                        "hover:bg-blue-800 " +
                        "active:bg-blue-900",
                  ].join(" ")}
                >
                  {unavailableDatesInRange.length > 0
                    ? "Range unavailable"
                    : timedBookingDatesInRange.length > 0
                      ? "Choose available time"
                      : phase === "complete"
                        ? "Book this range"
                        : "Book this date"}
                </button>
              </div>
            </div>

            <img
              src="/images/calendar-character.png"
              alt=""
              aria-hidden="true"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
              className="pointer-events-none relative z-10 h-28 w-24 shrink-0 object-contain drop-shadow-xl"
            />
          </div>
        </aside>
      )}
    </section>
  );
}
