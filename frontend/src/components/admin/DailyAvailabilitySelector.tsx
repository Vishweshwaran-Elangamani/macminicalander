import { useCallback, useEffect, useMemo, useState } from "react";

export type SelectedDailySlot = {
  date: string;
  start_time: string;
  end_time: string;
};

type OccupiedPeriod = {
  startTime: string;
  endTime: string;
};

type AvailabilityDay = {
  date: string;
  occupied: OccupiedPeriod[];
  fullyOccupied: boolean;
};

type AvailabilityResponse = {
  days?: AvailabilityDay[];
  detail?:
    | string
    | {
        message?: string;
      };
};

type DailyDraft = {
  startTime: string;
  endTime: string;
};

type Props = {
  startDate: string;
  endDate: string;
  fullDay: boolean;
  commonStartTime: string;
  commonEndTime: string;
  onChange: (slots: SelectedDailySlot[]) => void;
  onValidityChange: (valid: boolean) => void;
  endpoint?: string;
  requestContext?: Record<string, string>;
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function overlaps(
  selectedStart: string,
  selectedEnd: string,
  occupiedStart: string,
  occupiedEnd: string,
) {
  return selectedStart < occupiedEnd && selectedEnd > occupiedStart;
}

function conflictsForTime(
  day: AvailabilityDay,
  startTime: string,
  endTime: string,
) {
  const occupied: OccupiedPeriod[] = Array.isArray(day.occupied)
    ? day.occupied
    : [];

  return occupied.filter((period) =>
    overlaps(startTime, endTime, period.startTime, period.endTime),
  );
}

export function DailyAvailabilitySelector({
  startDate,
  endDate,
  fullDay,
  commonStartTime,
  commonEndTime,
  onChange,
  onValidityChange,
  endpoint = "/api/admin/admin-team-calendar/range-time-availability",
  requestContext = {},
}: Props) {
  const [days, setDays] = useState<AvailabilityDay[]>([]);
  const [sameTime, setSameTime] = useState(true);
  const [dailyDrafts, setDailyDrafts] = useState<Record<string, DailyDraft>>(
    {},
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAvailability = useCallback(async () => {
    if (!startDate || !endDate || endDate < startDate) {
      setDays([]);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          start_date: startDate,
          end_date: endDate,
          ...requestContext,
        }),
      });

      const body = (await response.json()) as AvailabilityResponse;

      if (!response.ok) {
        const message =
          typeof body.detail === "string"
            ? body.detail
            : body.detail?.message || "Unable to check date availability.";

        throw new Error(message);
      }

      const receivedDays = body.days || [];

      setDays(receivedDays);

      setDailyDrafts((current) => {
        const next: Record<string, DailyDraft> = {};

        for (const day of receivedDays) {
          next[day.date] = current[day.date] || {
            startTime: commonStartTime || "09:00",
            endTime: commonEndTime || "18:00",
          };
        }

        return next;
      });
    } catch (requestError) {
      setDays([]);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to check date availability.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    commonEndTime,
    commonStartTime,
    endDate,
    requestContext,
    startDate,
    endpoint,
  ]);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadAvailability();
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [loadAvailability]);

  const evaluation = useMemo(() => {
    const slots: SelectedDailySlot[] = [];
    const invalidDates: Array<{
      date: string;
      startTime: string;
      endTime: string;
      conflicts: OccupiedPeriod[];
      invalidTime: boolean;
    }> = [];

    for (const day of days) {
      const draft = sameTime
        ? {
            startTime: fullDay ? "00:00" : commonStartTime,
            endTime: fullDay ? "23:59" : commonEndTime,
          }
        : dailyDrafts[day.date] || {
            startTime: "09:00",
            endTime: "18:00",
          };

      const invalidTime =
        !draft.startTime || !draft.endTime || draft.endTime <= draft.startTime;

      const conflicts = invalidTime
        ? []
        : conflictsForTime(day, draft.startTime, draft.endTime);

      if (invalidTime || conflicts.length > 0) {
        invalidDates.push({
          date: day.date,
          startTime: draft.startTime,
          endTime: draft.endTime,
          conflicts,
          invalidTime,
        });
      }

      slots.push({
        date: day.date,
        start_time: draft.startTime,
        end_time: draft.endTime,
      });
    }

    return {
      slots,
      invalidDates,
      valid: days.length > 0 && invalidDates.length === 0 && !loading && !error,
    };
  }, [
    commonEndTime,
    commonStartTime,
    dailyDrafts,
    days,
    error,
    fullDay,
    loading,
    sameTime,
  ]);

  useEffect(() => {
    onChange(evaluation.valid ? evaluation.slots : []);

    onValidityChange(evaluation.valid);
  }, [evaluation.slots, evaluation.valid, onChange, onValidityChange]);

  function updateDailyTime(
    date: string,
    field: "startTime" | "endTime",
    value: string,
  ) {
    setDailyDrafts((current) => ({
      ...current,
      [date]: {
        ...(current[date] || {
          startTime: "09:00",
          endTime: "18:00",
        }),
        [field]: value,
      },
    }));
  }

  return (
    <section className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-950">
            Date range time validation
          </h3>

          <p className="mt-1 text-xs leading-5 text-slate-600">
            Occupied times are shown for each date. A conflicting time cannot be
            booked.
          </p>
        </div>

        {!fullDay && days.length > 1 && (
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-blue-200 bg-white px-4 py-3">
            <input
              type="checkbox"
              checked={sameTime}
              onChange={(event) => {
                setSameTime(event.target.checked);
              }}
            />

            <span>
              <strong className="block text-sm">
                Use same time for every date
              </strong>

              <span className="block text-xs text-slate-500">
                Turn off to set a different time for each date.
              </span>
            </span>
          </label>
        )}
      </div>

      {loading && (
        <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          Checking every selected date...
        </p>
      )}

      {error && (
        <div className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <strong className="block">Availability could not be loaded</strong>

          <span className="mt-1 block">{error}</span>

          <button
            type="button"
            onClick={() => {
              void loadAvailability();
            }}
            className="mt-3 rounded bg-red-700 px-3 py-2 font-bold text-white"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          {sameTime && evaluation.invalidDates.length > 0 && (
            <div
              role="alert"
              className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-4 text-sm text-red-900"
            >
              <strong className="block text-base">
                Choose another common time
              </strong>

              <p className="mt-1">
                The selected time is unavailable on the dates listed below.
              </p>

              <div className="mt-3 max-h-44 space-y-2 overflow-y-auto overscroll-contain pr-2">
                {evaluation.invalidDates.map((item) => (
                  <div
                    key={item.date}
                    className="rounded border border-red-200 bg-white p-3"
                  >
                    <strong>{formatDate(item.date)}</strong>

                    {item.invalidTime ? (
                      <span className="mt-1 block">
                        End Time must be later than Start Time.
                      </span>
                    ) : (
                      <span className="mt-1 block">
                        Occupied:{" "}
                        {item.conflicts
                          .map(
                            (period) =>
                              `${period.startTime} to ${period.endTime}`,
                          )
                          .join(", ")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto overscroll-contain pr-2">
            {days.map((day) => {
              const draft = sameTime
                ? {
                    startTime: fullDay ? "00:00" : commonStartTime,
                    endTime: fullDay ? "23:59" : commonEndTime,
                  }
                : dailyDrafts[day.date] || {
                    startTime: "09:00",
                    endTime: "18:00",
                  };

              const invalidTime =
                !draft.startTime ||
                !draft.endTime ||
                draft.endTime <= draft.startTime;

              const conflicts = invalidTime
                ? []
                : conflictsForTime(day, draft.startTime, draft.endTime);

              const dateInvalid = invalidTime || conflicts.length > 0;

              return (
                <article
                  key={day.date}
                  className={[
                    "rounded-lg border bg-white p-4",
                    dateInvalid
                      ? "border-red-400"
                      : day.occupied.length > 0
                        ? "border-amber-300"
                        : "border-emerald-300",
                  ].join(" ")}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{formatDate(day.date)}</strong>

                    <span
                      className={[
                        "rounded-full px-2 py-1 text-xs font-bold",
                        dateInvalid
                          ? "bg-red-100 text-red-800"
                          : day.occupied.length > 0
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800",
                      ].join(" ")}
                    >
                      {dateInvalid
                        ? "Choose another time"
                        : day.occupied.length > 0
                          ? "Time restriction"
                          : "Available"}
                    </span>
                  </div>

                  {day.occupied.length > 0 ? (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <span className="text-xs font-bold text-amber-900">
                        Occupied on this date
                      </span>

                      <div className="mt-2 flex flex-wrap gap-2">
                        {day.occupied.map((period) => (
                          <span
                            key={`${period.startTime}-${period.endTime}`}
                            className="rounded bg-amber-200 px-2 py-1 text-xs font-bold text-amber-950"
                          >
                            {period.startTime} to {period.endTime}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs font-semibold text-emerald-700">
                      No occupied time on this date.
                    </p>
                  )}

                  {!sameTime && !fullDay && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label>
                        <span className="text-xs font-bold">Start Time</span>

                        <input
                          type="time"
                          value={draft.startTime}
                          onChange={(event) =>
                            updateDailyTime(
                              day.date,
                              "startTime",
                              event.target.value,
                            )
                          }
                          className="mt-1 h-10 w-full rounded border border-slate-300 px-2"
                        />
                      </label>

                      <label>
                        <span className="text-xs font-bold">End Time</span>

                        <input
                          type="time"
                          value={draft.endTime}
                          min={draft.startTime}
                          onChange={(event) =>
                            updateDailyTime(
                              day.date,
                              "endTime",
                              event.target.value,
                            )
                          }
                          className="mt-1 h-10 w-full rounded border border-slate-300 px-2"
                        />
                      </label>
                    </div>
                  )}

                  {!sameTime && dateInvalid && (
                    <div
                      role="alert"
                      className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800"
                    >
                      {invalidTime
                        ? `Choose a valid time for ${formatDate(
                            day.date,
                          )}. End Time must be later than Start Time.`
                        : `This time overlaps ${conflicts
                            .map(
                              (period) =>
                                `${period.startTime} to ${period.endTime}`,
                            )
                            .join(", ")}. Choose another time for ${formatDate(
                            day.date,
                          )}.`}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {evaluation.valid && (
            <div className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
              All selected dates and times are available.
            </div>
          )}
        </>
      )}
    </section>
  );
}
