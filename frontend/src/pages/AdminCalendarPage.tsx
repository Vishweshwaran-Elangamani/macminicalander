import { streamCard, useStreamColours } from "../components/admin/streamColours";
import {
  dateOfIso,
  isoOfDate,
  onCalendarGoto,
  publishCalendarState,
  type CalendarMode,
} from "../components/admin/calendarBus";
import { WeekTimeGrid } from "../components/admin/WeekTimeGrid";
import { gridStreamName } from "../components/admin/ProfessionalCalendarGrid";
import { ProfessionalCalendarGrid } from "../components/admin/ProfessionalCalendarGrid";
import { StreamApprovedVmsPanel } from "../components/admin/StreamApprovedVmsPanel";
import {
  DailyAvailabilitySelector,
  type SelectedDailySlot,
} from "../components/admin/DailyAvailabilitySelector";
import { useCallback, useEffect, useState, useMemo, useRef } from "react";
import {
  CalendarDays,
  List,
  Plus,
  Info,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  AdminPageTabs,
  type AdminPageTab,
} from "../components/admin/AdminPageTabs";
import { PageLog } from "../components/admin/PageLog";
type VM = { templateId: string; vmName: string };
type B = {
  vmScheduledStartAt?: string | null;
  vmScheduledEndAt?: string | null;
  vmExecutionStatus?: string;

  bookingId: string;
  createdBy?: { fullName: string; email: string; role: string };
  bookedBy?: { fullName: string; email: string };
  bookingType?: "STREAM" | "ADMIN_TEAM";
  purpose?: string | null;
  practice: { practiceId: string; name: string };
  practiceName?: string | null;
  stream: { streamId: string; name: string };
  streamName?: string | null;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  fullDay?: boolean;
    status: string;
    reason: string | null;
  decisionReason: string | null;
  isAdminBooking: boolean;
  removedAt: string | null;
  removedOpenForBooking: boolean | null;
  vms: VM[];
  overrideHistory: unknown[];
  sourceConflictRequestId?: string | null;
  conflictRequestLocked?: boolean;
  conflictRequestLockedReason?: string | null;
};
type Block = {
  block_id: string;
  practice_id: string;
  fabric_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  created_by_email: string;
  practice_name: string;
  stream_name: string;
};
type P = { practice_id: string; name: string };
type S = { fabric_id: string; practice_id: string; name: string };
type Purpose = { purposeId: string; name: string; description: string | null };
type ConflictPriority = {
  priorityId: string;
  name: string;
  score: number;
  responseMinutes: number;
  finalDecisionBufferMinutes: number;
};

type ApiDetail =
  | string
  | {
      message?: string;
    };

type BaseApiResponse = {
  detail?: ApiDetail;
  message?: string;
};

type CalendarApiResponse = BaseApiResponse & {
  bookings?: B[];
  blocks?: Block[];
};

type PracticeApiItem = {
  practice_id?: string;
  practiceId?: string;
  name: string;
  status?: string;
  code?: string;
  month?: string;
  maximumBookingDays?: number;
  maximum_booking_days?: number;
  usedBookingDays?: number;
  used_booking_days?: number;
  requestedNewDays?: number;
  requested_new_days?: number;
};

type StreamApiItem = {
  fabric_id?: string;
  streamId?: string;
  practice_id?: string;
  practiceId?: string;
  name: string;
  status?: string;
};

type CalendarFilterResponse = BaseApiResponse & {
  practices?: PracticeApiItem[];
  streams?: StreamApiItem[];
};

type PurposeApiResponse = BaseApiResponse & {
  purposes?: Purpose[];
};

type CalendarActionResponse = BaseApiResponse & {
  bookingId?: string;
  booking_id?: string;
  eventId?: string;
  event_id?: string;
  status?: string;

  code?: string;
  month?: string;

  maximumBookingDays?: number;
  maximum_booking_days?: number;

  usedBookingDays?: number;
  used_booking_days?: number;

  requestedNewDays?: number;
  requested_new_days?: number;
};

async function j<T extends BaseApiResponse>(response: Response): Promise<T> {
  const body = await response.text();

  if (!body.trim()) {
    return {
      detail: response.ok
        ? ""
        : "The server returned an empty " + `HTTP ${response.status} response.`,
    } as T;
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    return {
      detail:
        body.trim() || "The server returned " + `HTTP ${response.status}.`,
    } as T;
  }
}

function apiErrorMessage(data: BaseApiResponse, fallback: string) {
  if (typeof data.detail === "string" && data.detail.trim()) {
    return data.detail;
  }

  if (
    data.detail &&
    typeof data.detail === "object" &&
    typeof data.detail.message === "string" &&
    data.detail.message.trim()
  ) {
    return data.detail.message;
  }

  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }

  return fallback;
}

const colors: Record<string, string> = {
  CONFIRMED: "border-emerald-500 bg-emerald-50",
  ADMIN_BOOKING: "border-blue-900 bg-blue-50",
  WAITING: "border-amber-500 bg-amber-50",
  CONFLICT_REQUEST: "border-red-600 bg-red-50",
  OVERRIDDEN: "border-purple-600 bg-purple-50",
  CONFLICT_RESOLVED: "border-teal-500 bg-teal-50",
  CANCELLED: "border-slate-400 bg-slate-50",
  REMOVED_OPEN: "border-lime-500 bg-lime-50",
  REMOVED_BLOCKED: "border-slate-800 bg-slate-100",
  COMPLETED: "border-blue-500 bg-blue-50",
};

function isActiveCalendarBooking(booking: B) {
  return !["REMOVED_OPEN", "REMOVED_BLOCKED", "CANCELLED", "REJECTED"].includes(
    booking.status,
  );
}

function bookingIsFullDay(booking: B) {
  return (
    Boolean(booking.fullDay) ||
    (booking.startTime === "00:00" && booking.endTime === "23:59")
  );
}

function calendarDatesBetween(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || endDate < startDate) {
    return [];
  }

  const dates: string[] = [];

  const cursor = new Date(startDate + "T00:00:00.000Z");

  const finalDate = new Date(endDate + "T00:00:00.000Z");

  while (cursor <= finalDate) {
    dates.push(cursor.toISOString().slice(0, 10));

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

function rangesOverlap(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
) {
  return firstStart <= secondEnd && firstEnd >= secondStart;
}

function timesOverlap(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
) {
  return firstStart < secondEnd && firstEnd > secondStart;
}

function bookingBatchId(booking: B | null) {
  if (!booking?.reason) {
    return "";
  }

  const match = booking.reason.match(/\[batch=([^\]]+)\]/);

  return match?.[1]?.trim() || "";
}

function bookingHasEnded(endDate: string, endTime?: string) {
  if (!endDate) {
    return false;
  }

  const now = new Date();

  const todayKey = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  if (endDate < todayKey) {
    return true;
  }

  if (endDate > todayKey) {
    return false;
  }

  /*
   * A booking ending today remains actionable
   * until its configured end time passes.
   */
  if (!endTime) {
    return false;
  }

  const currentTime = [
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
  ].join(":");

  return endTime < currentTime;
}

const FILTER_CLASS = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700";

type CalendarViewer = "ADMIN" | "USER";
type AdminCalendarPageProps = {
  viewer?: CalendarViewer;
  /** "calendar" shows only the calendar, "bookings" only the bookings list. */
  section?: "calendar" | "bookings";
};
export function AdminCalendarPage({
  viewer = "ADMIN",
  section,
}: AdminCalendarPageProps) {
  useStreamColours();
  const isUserViewer = viewer === "USER";
  const lastCalendarLoadKey = useRef("");

  const calendarLoadInProgress = useRef(false);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const silentRefresh = useRef(false);
  const [hiddenStreams, setHiddenStreams] = useState<string[]>([]);
  const [attentionOnly, setAttentionOnly] = useState(false);

  const [ownedBookingIds, setOwnedBookingIds] = useState<Set<string>>(
    () => new Set<string>(),
  );
  const now = new Date(),
    [tab, setTab] = useState<AdminPageTab>("records"),
    [viewChoice, setView] = useState<"calendar" | "list">("calendar"),
    [mode, setMode] = useState<CalendarMode>(() =>
      typeof window !== "undefined" && window.innerWidth < 768 ? "day" : "week",
    ),
    [anchor, setAnchor] = useState(() => isoOfDate(new Date())),
    // Opens on the Week view; bookings load from the month the week starts in.
    weekStartNow = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()),
    [year, setYear] = useState(weekStartNow.getFullYear()),
    [month, setMonth] = useState(weekStartNow.getMonth() + 1),
    [bookings, setBookings] = useState<B[]>([]),
    [practices, setPractices] = useState<P[]>([]),
    [streams, setStreams] = useState<S[]>([]),
    [purposes, setPurposes] = useState<Purpose[]>([]),
    [practice, setPractice] = useState(""),
    [stream, setStream] = useState(""),
    [status, setStatus] = useState(""),
    [email, setEmail] = useState(""),
    [selected, setSelected] = useState<B | null>(null),
    [dialog, setDialog] = useState<"booking" | "action" | "legend" | null>(
      null,
    ),
    [action, setAction] = useState(""),
    [reason, setReason] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [allow, setAllow] = useState(false),
    [bookingType, setBookingType] = useState<"STREAM" | "ADMIN_TEAM">(
      viewer === "USER" ? "STREAM" : "ADMIN_TEAM",
    ),
    [purpose, setPurpose] = useState(""),
    [startTime, setStartTime] = useState("09:00"),
    [endTime, setEndTime] = useState("18:00"),
    [vmScheduleEnabled, setVmScheduleEnabled] = useState(false),
    [vmStartTime, setVmStartTime] = useState("09:00"),
    [vmEndTime, setVmEndTime] = useState("18:00"),
    [openDates, setOpenDates] = useState(true),
    [message, setMessage] = useState("");
  // The Common Calendar and Bookings pages share this component but must not
  // look the same: each one is locked to its own view.
  const view: "calendar" | "list" =
    section === "bookings" ? "list" : section === "calendar" ? "calendar" : viewChoice;
  const [bookingPractice, setBookingPractice] = useState("");
  const [vmScheduleDialog, setVmScheduleDialog] = useState(false);

  const [bookingStream, setBookingStream] = useState("");

  const [, setUserVmOptions] =
    useState<Record<string, VM[]>>({});



  const [fullDay, setFullDay] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  /* Week / Day / Month navigation shared with the sidebar mini calendar. */
  function weekDays(iso: string, count: number) {
    const d = dateOfIso(iso);
    const first = new Date(d);
    if (count === 7) first.setDate(d.getDate() - d.getDay());
    return Array.from({ length: count }, (_, k) => {
      const x = new Date(first);
      x.setDate(first.getDate() + k);
      return x;
    });
  }

  function goToDate(iso: string, nextMode?: CalendarMode) {
    const d = dateOfIso(iso);
    const m = nextMode ?? mode;
    setAnchor(iso);
    if (nextMode) setMode(nextMode);
    // Bookings are loaded for the shown month and the next one, so a week
    // starting in the previous month must load from that earlier month.
    const first = m === "week" ? weekDays(iso, 7)[0] : d;
    setYear(first.getFullYear());
    setMonth(first.getMonth() + 1);
  }

  function shiftPeriod(direction: 1 | -1) {
    if (mode === "month") {
      const target = new Date(year, month - 1 + direction, 1);
      setYear(target.getFullYear());
      setMonth(target.getMonth() + 1);
      setAnchor(isoOfDate(target));
      return;
    }
    const d = dateOfIso(anchor);
    d.setDate(d.getDate() + direction * (mode === "week" ? 7 : 1));
    goToDate(isoOfDate(d));
  }

  const busyDates = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookings ?? []) {
      if (["REMOVED_OPEN", "CANCELLED", "REJECTED"].includes(b.status)) continue;
      const d = dateOfIso(b.startDate);
      const end = dateOfIso(b.endDate);
      for (let guard = 0; d <= end && guard < 62; guard += 1) {
        set.add(isoOfDate(d));
        d.setDate(d.getDate() + 1);
      }
    }
    return [...set];
  }, [bookings]);

  useEffect(() => {
    publishCalendarState({ anchor, mode, busy: busyDates });
  }, [anchor, mode, busyDates]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        dialog ||
        (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) ||
        target?.isContentEditable
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "arrowleft") shiftPeriod(-1);
      else if (key === "arrowright") shiftPeriod(1);
      else if (key === "t") goToDate(isoOfDate(new Date()));
      else if (key === "m") goToDate(anchor, "month");
      else if (key === "w") goToDate(anchor, "week");
      else if (key === "d") goToDate(anchor, "day");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, mode, year, month, dialog]);

  const visibleBookings = useMemo(
    () =>
      (bookings ?? []).filter(
        (b) =>
          !hiddenStreams.includes(gridStreamName(b)) &&
          (!attentionOnly ||
            !["CONFIRMED", "ADMIN_BOOKING", "COMPLETED"].includes(b.status)),
      ),
    [bookings, hiddenStreams, attentionOnly],
  );

  const periodSummary = useMemo(() => {
    const first = mode === "month" ? new Date(year, month - 1, 1) : weekDays(anchor, mode === "week" ? 7 : 1)[0];
    const last =
      mode === "month"
        ? new Date(year, month, 0)
        : weekDays(anchor, mode === "week" ? 7 : 1)[mode === "week" ? 6 : 0];
    const from = isoOfDate(first);
    const to = isoOfDate(last);
    const list = (bookings ?? []).filter(
      (b) =>
        b.startDate <= to &&
        b.endDate >= from &&
        !["REMOVED_OPEN", "CANCELLED", "REJECTED"].includes(b.status),
    );
    return {
      total: list.length,
      streams: new Set(list.map((b) => gridStreamName(b))).size,
      pending: list.filter((b) => !["CONFIRMED", "ADMIN_BOOKING", "COMPLETED"].includes(b.status)).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, mode, anchor, year, month]);

  useEffect(
    () =>
      onCalendarGoto((iso) => {
        goToDate(iso, mode === "month" ? "week" : mode);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode],
  );

  const [monthlyBookingLimit, setMonthlyBookingLimit] = useState<{
    month: string;
    maximumBookingDays: number;
    usedBookingDays: number;
    requestedNewDays: number;
    remainingBookingDays?: number;
  } | null>(null);

  const [occurrenceDate, setOccurrenceDate] = useState("");

  const [selectedRemoveDates, setSelectedRemoveDates] = useState<string[]>([]);

  const [removeScope, setRemoveScope] = useState<
    "THIS_DATE" | "THIS_AND_FUTURE" | "SELECTED_DATES" | "ENTIRE_SERIES"
  >("THIS_DATE");

  const [dailySlots, setDailySlots] = useState<SelectedDailySlot[]>([]);

  const [dailySlotsValid, setDailySlotsValid] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [conflictPriorities, setConflictPriorities] = useState<
    ConflictPriority[]
  >([]);
  const [conflictPractice, setConflictPractice] = useState("");
  const [conflictStream, setConflictStream] = useState("");
  const [conflictDate, setConflictDate] = useState("");
  const [conflictStartTime, setConflictStartTime] = useState("09:00");
  const [conflictEndTime, setConflictEndTime] = useState("10:00");
  const [conflictPriorityId, setConflictPriorityId] = useState("");
  const [conflictNotes, setConflictNotes] = useState("");
  const [conflictSubmitting, setConflictSubmitting] = useState(false);

  const conflictStreams = useMemo(
    () => streams.filter((item) => item.practice_id === conflictPractice),
    [conflictPractice, streams],
  );

  async function openConflictRequest() {
    if (!selected) return;
    try {
      const response = await fetch("/api/conflict-priorities", {
        credentials: "include",
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.detail || "Unable to load priorities.");
      const nextPriorities = Array.isArray(payload.priorities)
        ? payload.priorities
        : [];
      setConflictPriorities(nextPriorities);
      setConflictPriorityId(nextPriorities[0]?.priorityId || "");
      setConflictPractice(practices[0]?.practice_id || "");
      setConflictStream("");
      setConflictDate(selected.startDate);
      setConflictStartTime(
        selected.fullDay ? "00:00" : selected.startTime || "09:00",
      );
      setConflictEndTime(
        selected.fullDay ? "23:59" : selected.endTime || "18:00",
      );
      setConflictNotes("");
      setMessage("");
      setConflictOpen(true);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to open conflict request.",
      );
    }
  }

  async function submitConflictRequest() {
    if (!selected) return;
    if (
      !conflictPractice ||
      !conflictStream ||
      !conflictPriorityId ||
      conflictNotes.trim().length < 5
    ) {
      setMessage(
        "Select your Practice, Stream, priority, and enter notes containing at least 5 characters.",
      );
      return;
    }
    setConflictSubmitting(true);
    setMessage("");
    try {
      const response = await fetch("/api/user/conflict-requests", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selected.bookingId,
          requesterPracticeId: conflictPractice,
          requesterStreamId: conflictStream,
          requestedDate: conflictDate,
          requestedStartTime: conflictStartTime,
          requestedEndTime: conflictEndTime,
          priorityId: conflictPriorityId,
          notes: conflictNotes.trim(),
        }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.detail || "Unable to send conflict request.");
      setConflictOpen(false);
      setSelected(null);
      setMessage(payload.message || "Conflict request sent successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to send conflict request.",
      );
    } finally {
      setConflictSubmitting(false);
    }
  }

  const visibleActionMessage =
    action === "remove" &&
    message.toLowerCase().includes("past dates cannot be booked")
      ? ""
      : message;

  const load = useCallback(async () => {
    const calendarLoadKey = [viewer, year, month].join(":");

    if (lastCalendarLoadKey.current === calendarLoadKey) {
      return;
    }

    lastCalendarLoadKey.current = calendarLoadKey;
    if (calendarLoadInProgress.current) {
      return;
    }

    calendarLoadInProgress.current = true;
    if (!silentRefresh.current) setCalendarLoading(true);

    try {
      if (isUserViewer) {
        const [calendarResponse, optionsResponse] = await Promise.all([
          fetch(`/api/user/calendar?year=${year}&month=${month}`, {
            credentials: "include",
          }),
          fetch("/api/user/options", { credentials: "include" }),
        ]);
        const calendarData = await j<CalendarApiResponse>(calendarResponse);
        const optionData = await j<
          BaseApiResponse & {
            practices?: Array<{
              practiceId: string;
              name: string;
              streams: Array<{ streamId: string; name: string; vms: VM[] }>;
            }>;
            purposes?: Purpose[];
          }
        >(optionsResponse);
        if (!calendarResponse.ok || !optionsResponse.ok) {
          throw new Error(
            apiErrorMessage(
              calendarData,
              apiErrorMessage(optionData, "Unable to load Calendar data."),
            ),
          );
        }
        const nextPractices: P[] = [];
        const nextStreams: S[] = [];
        const vmMap: Record<string, VM[]> = {};
        for (const item of optionData.practices || []) {
          nextPractices.push({ practice_id: item.practiceId, name: item.name });
          for (const child of item.streams) {
            nextStreams.push({
              fabric_id: child.streamId,
              practice_id: item.practiceId,
              name: child.name,
            });
            vmMap[child.streamId] = child.vms;
          }
        }
        setBookings(calendarData.bookings ?? []);
        setPractices(nextPractices ?? []);
        setStreams(nextStreams ?? []);
        setPurposes(optionData.purposes ?? []);
        setUserVmOptions(vmMap);
        return;
      }
      const query = new URLSearchParams({
        year: String(year),
        month: String(month),
      });
      if (practice) query.set("practice_id", practice);
      if (stream) query.set("stream_id", stream);
      if (status) query.set("status", status);
      if (email) query.set("user_email", email);
      /*
       * The Admin calendar renders next month's days 1-7 in the current
       * month grid. Load both the displayed month and the following month,
       * then merge the responses so booking cards also appear in those cells.
       */
      const nextMonthDate = new Date(year, month, 1);
      const nextMonthQuery = new URLSearchParams({
        year: String(nextMonthDate.getFullYear()),
        month: String(nextMonthDate.getMonth() + 1),
      });
      if (practice) nextMonthQuery.set("practice_id", practice);
      if (stream) nextMonthQuery.set("stream_id", stream);
      if (status) nextMonthQuery.set("status", status);
      if (email) nextMonthQuery.set("user_email", email);

      const [
        calendarResponse,
        nextMonthCalendarResponse,
        filterResponse,
        purposeResponse,
        practiceResponse,
        streamResponse,
      ] = await Promise.all([
        fetch(`/api/admin/full-calendar?${query}`, { credentials: "include" }),
        fetch(`/api/admin/full-calendar?${nextMonthQuery}`, {
          credentials: "include",
        }),
        fetch("/api/admin/full-calendar/filters", { credentials: "include" }),
        fetch("/api/admin/calendar-purposes", { credentials: "include" }),
        fetch("/api/admin/practices", { credentials: "include" }),
        fetch("/api/admin/streams", { credentials: "include" }),
      ]);
      const calendarData = await j<CalendarApiResponse>(calendarResponse);
      const nextMonthCalendarData = await j<CalendarApiResponse>(
        nextMonthCalendarResponse,
      );
      const filterData = await j<CalendarFilterResponse>(filterResponse);
      const purposeData = await j<PurposeApiResponse>(purposeResponse);
      const practiceData = await j<CalendarFilterResponse>(practiceResponse);
      const streamData = await j<CalendarFilterResponse>(streamResponse);
      if (
        !calendarResponse.ok ||
        !nextMonthCalendarResponse.ok ||
        !filterResponse.ok ||
        !purposeResponse.ok ||
        !practiceResponse.ok ||
        !streamResponse.ok
      ) {
        throw new Error(
          apiErrorMessage(
            calendarData,
            apiErrorMessage(
              filterData,
              apiErrorMessage(
                purposeData,
                apiErrorMessage(
                  practiceData,
                  apiErrorMessage(streamData, "Unable to load Calendar data."),
                ),
              ),
            ),
          ),
        );
      }
      const mergedBookings = new Map<string, B>();
      for (const booking of [
        ...(calendarData.bookings ?? []),
        ...(nextMonthCalendarData.bookings ?? []),
      ]) {
        /*
         * reservationId/bookingId is stable across both month responses.
         * The fallback key prevents duplicate cards if a booking spans months.
         */
        const key =
          booking.bookingId ||
          [
            booking.createdBy?.email ?? booking.bookedBy?.email ?? "unknown",
            booking.startDate,
            booking.endDate,
            booking.startTime ?? "",
            booking.endTime ?? "",
          ].join(":");
        mergedBookings.set(key, booking);
      }
      setBookings([...mergedBookings.values()]);
      const practiceMap = new Map<string, P>();
      for (const item of [
        ...(practiceData.practices || []),
        ...(filterData.practices || []),
      ]) {
        const id = item.practice_id || item.practiceId || "";
        if (id && (!item.status || item.status === "ACTIVE"))
          practiceMap.set(id, { practice_id: id, name: item.name });
      }
      const streamMap = new Map<string, S>();
      for (const item of [
        ...(streamData.streams || []),
        ...(filterData.streams || []),
      ]) {
        const id = item.fabric_id || item.streamId || "";
        const parent = item.practice_id || item.practiceId || "";
        if (id && parent && (!item.status || item.status === "ACTIVE"))
          streamMap.set(id, {
            fabric_id: id,
            practice_id: parent,
            name: item.name,
          });
      }
      setPractices(
        Array.from(practiceMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setStreams(
        Array.from(streamMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setPurposes(purposeData.purposes ?? []);
    } finally {
      calendarLoadInProgress.current = false;
      setCalendarLoading(false);
    }
  }, [email, isUserViewer, month, practice, status, stream, viewer, year]);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const availabilityEndpoint = isUserViewer
    ? "/api/user/range-time-availability"
    : bookingType === "STREAM"
      ? "/api/admin/full-calendar/range-time-availability"
      : "/api/admin/admin-team-calendar/range-time-availability";

  const selectedBookingId = selected?.bookingId;

  const availabilityRequestContext = useMemo<Record<string, string>>((): Record<
    string,
    string
  > => {
    if (isUserViewer || bookingType === "STREAM") {
      return {
        practice_id: bookingPractice,
        stream_id: bookingStream,
        ...(isUserViewer && selectedBookingId
          ? { exclude_reservation_id: selectedBookingId }
          : {}),
      };
    }

    return {
      booking_type: "ADMIN_TEAM",
    };
  }, [
    bookingPractice,
    bookingStream,
    bookingType,
    isUserViewer,
    selectedBookingId,
  ]);

  const availableBookingStreams = (streams ?? []).filter(
    (item) => item.practice_id === bookingPractice,
  );

  const selectedBatchId = bookingBatchId(selected);

  const selectedBatchBookings = selectedBatchId
    ? (bookings ?? []).filter(
        (booking) =>
          bookingBatchId(booking) === selectedBatchId &&
          ![
            "REMOVED_OPEN",
            "REMOVED_BLOCKED",
            "CANCELLED",
            "REJECTED",
          ].includes(booking.status),
      )
    : selected
      ? [selected]
      : [];

  const selectedSeriesStart =
    selectedBatchBookings.length > 0
      ? selectedBatchBookings.map((booking) => booking.startDate).sort()[0]
      : selected?.startDate || "";

  const selectedSeriesEnd =
    selectedBatchBookings.length > 0
      ? selectedBatchBookings
          .map((booking) => booking.endDate)
          .sort()
          .at(-1) || ""
      : selected?.endDate || "";

  const selectedHasRelatedDates =
    Boolean(selected) &&
    (selectedBatchBookings.length > 1 ||
      selected!.startDate !== selected!.endDate);

  const selectedBookedDates = Array.from(
    new Set(
      selectedBatchBookings.flatMap((booking) =>
        calendarDatesBetween(booking.startDate, booking.endDate),
      ),
    ),
  ).sort();

  const conflictingBookings = (bookings ?? []).filter((booking) => {
    if (
      dialog !== "booking" ||
      !start ||
      !end ||
      !isActiveCalendarBooking(booking)
    ) {
      return false;
    }

    if (!rangesOverlap(start, end, booking.startDate, booking.endDate)) {
      return false;
    }

    /*
     * Admin Team bookings apply to every Practice and Stream.
     * Stream bookings conflict only inside the selected Stream,
     * except an existing Admin Team booking blocks all Streams.
     */
    if (bookingType === "STREAM") {
      const existingBlocksAllStreams =
        booking.bookingType === "ADMIN_TEAM" ||
        booking.status === "ADMIN_TEAM" ||
        (booking.stream?.name ?? booking.streamName ?? "") === "All Streams";

      if (
        !existingBlocksAllStreams &&
        (booking.stream?.streamId ?? "") !== bookingStream
      ) {
        return false;
      }
    }

    if (fullDay || bookingIsFullDay(booking)) {
      return true;
    }

    const existingStartTime = booking.startTime || "00:00";

    const existingEndTime = booking.endTime || "23:59";

    return timesOverlap(startTime, endTime, existingStartTime, existingEndTime);
  });

  /*
   * Do not block confirmation using the common Start Time and End Time.
   *
   * DailyAvailabilitySelector validates each selected date using its
   * effective per-date time. The backend performs the authoritative
   * conflict check again during final creation.
   *
   * The previous calculation used the common time for the complete
   * date range, which incorrectly blocked an available override such
   * as 14:00-18:00 when an existing booking occupied 09:00-12:00.
   */
  const bookingHasConflict = false;

  const conflictSummary = conflictingBookings.slice(0, 5).map((booking) => {
    const bookingTime = bookingIsFullDay(booking)
      ? "Full day"
      : `${booking.startTime || "00:00"} to ${booking.endTime || "23:59"}`;

    return `${booking.startDate} to ${booking.endDate}, ${bookingTime}, ${
      (booking.stream?.name ?? booking.streamName ?? "") === "All Streams"
        ? "Admin Team"
        : booking.stream.name
    }`;
  });

  function selectedRangeDates(rangeStart: string, rangeEnd: string): string[] {
    const dates: string[] = [];

    const cursor = new Date(`${rangeStart}T00:00:00.000Z`);

    const lastDate = new Date(`${rangeEnd}T00:00:00.000Z`);

    while (cursor <= lastDate) {
      dates.push(cursor.toISOString().slice(0, 10));

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return dates;
  }

  async function validateUserSelectedRange(
    rangeStart: string,
    rangeEnd: string,
  ): Promise<boolean> {
    /*
     * Admin and Superadmin do not have a monthly limit.
     */
    if (!isUserViewer) {
      return true;
    }

    const selectedDates = selectedRangeDates(rangeStart, rangeEnd);

    const months = Array.from(
      new Set(selectedDates.map((date) => date.slice(0, 7))),
    ).sort();

    for (const selectedMonth of months) {
      const response = await fetch(
        `/api/user/booking-limit-status?month=${selectedMonth}`,
        {
          credentials: "include",
        },
      );

      const body = await response.json();

      if (!response.ok) {
        setMessage(
          body.detail || "Unable to validate the monthly booking limit.",
        );

        return false;
      }

      const bookedDates = new Set<string>(
        body.bookedDates ?? body.booked_dates ?? [],
      );

      const selectedNewDates = selectedDates.filter(
        (date) => date.slice(0, 7) === selectedMonth && !bookedDates.has(date),
      );

      const maximumBookingDays = Number(
        body.maximumBookingDays ?? body.maximum_booking_days ?? 0,
      );

      const usedBookingDays = Number(
        body.usedBookingDays ?? body.used_booking_days ?? bookedDates.size,
      );

      const remainingBookingDays = Number(
        body.remainingBookingDays ??
          body.remaining_booking_days ??
          Math.max(0, maximumBookingDays - usedBookingDays),
      );

      if (selectedNewDates.length > remainingBookingDays) {
        setMonthlyBookingLimit({
          month: selectedMonth,
          maximumBookingDays,
          usedBookingDays,
          requestedNewDays: selectedNewDates.length,
          remainingBookingDays,
        });

        setMessage("");

        return false;
      }
    }

    return true;
  }

  function openDialog(target: "booking" | "action" | "legend") {
    if (target === "booking") {
      setSelected(null);
      setAction("");
      setReason("");
      setAllow(false);
      setOpenDates(true);

      setBookingType(isUserViewer ? "STREAM" : "ADMIN_TEAM");
      setDailySlots([]);
      setDailySlotsValid(false);
      setDailySlots([]);

      setPurpose("");
      setBookingPractice("");
      setBookingStream("");

      setFullDay(true);
      setStartTime("00:00");
      setEndTime("23:59");
    }

    if (target === "action") {
      setReason("");
      setAllow(false);
      setOpenDates(true);
    }

    setMessage("");
    setDialog(target);
  }

    function openVmSchedule(booking: B) {
      setSelected(booking);
      setVmScheduleEnabled(Boolean(booking.vmScheduledStartAt));
      setVmStartTime(booking.vmScheduledStartAt ? new Date(booking.vmScheduledStartAt).toTimeString().slice(0,5) : (booking.startTime || "09:00"));
      setVmEndTime(booking.vmScheduledEndAt ? new Date(booking.vmScheduledEndAt).toTimeString().slice(0,5) : (booking.endTime || "18:00"));
      setMessage("");
      setVmScheduleDialog(true);
    }
    async function saveVmSchedule() {
      if(!selected)return;
      setSubmitting(true);
      try {
        const response=await fetch(`/api/${isUserViewer ? "user/bookings" : "admin/full-calendar/bookings"}/${selected.bookingId}/vm-schedule`,{method:"PUT",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({vm_schedule_enabled:vmScheduleEnabled,vm_start_time:vmStartTime,vm_end_time:vmEndTime})});
        const data=await response.json();
        if(!response.ok)throw new Error(data.detail || "Unable to update VM schedule.");
        setVmScheduleDialog(false);setSelected(null);setMessage("");lastCalendarLoadKey.current="";await load();
      }catch(e){setMessage(e instanceof Error?e.message:"Unable to schedule VM.")}
      finally{setSubmitting(false)}
    }
  function openBookingAction(nextAction: "override" | "remove") {
    if (!selected) {
      return;
    }

    setAction(nextAction);

    if (isUserViewer && nextAction === "override") {
      setBookingType("STREAM");
      setPurpose(selected.purpose || "");
      setBookingPractice(selected.practice?.practiceId || "");
      setBookingStream(selected.stream?.streamId || "");
      setStart(selected.startDate);
      setEnd(selected.endDate);
      setStartTime(selected.startTime || "09:00");
      setEndTime(selected.endTime || "18:00");
      setFullDay(
        Boolean(selected.fullDay) ||
          (selected.startTime === "00:00" && selected.endTime === "23:59"),
      );
      setDailySlots([]);
      setDailySlotsValid(false);
      setReason("");
      setAllow(false);
      setOpenDates(true);
      setMessage("");
      setDialog("booking");
      return;
    }

    setStart(selected.startDate);

    setEnd(selected.endDate);

    setStartTime(selected.startTime || "09:00");

    setEndTime(selected.endTime || "18:00");

    setFullDay(
      Boolean(selected.fullDay) ||
        (selected.startTime === "00:00" && selected.endTime === "23:59"),
    );

    setReason("");
    setAllow(false);
    setOpenDates(true);

    if (nextAction === "remove") {
      setRemoveScope("THIS_DATE");

      if (!occurrenceDate) {
        setOccurrenceDate(selected.startDate);
      }
    }

    setMessage("");
    setDialog("action");
  }

  const todayDateKey = (() => {
    const current = new Date();

    return [
      current.getFullYear(),
      String(current.getMonth() + 1).padStart(2, "0"),
      String(current.getDate()).padStart(2, "0"),
    ].join("-");
  })();

  const hasValidReason = reason.trim().length >= 5;

  const hasValidDateRange =
    Boolean(start) &&
    Boolean(end) &&
    start >= todayDateKey &&
    end >= todayDateKey &&
    end >= start;

  const hasValidTimeRange =
    fullDay ||
    (Boolean(startTime) &&
      Boolean(endTime) &&
      (start !== end || endTime > startTime));

  const timeValidationMessage = fullDay
    ? ""
    : !startTime || !endTime
      ? "Select both Start Time and End Time."
      : start === end && endTime <= startTime
        ? "End Time must be later than " + "Start Time for a one-day booking."
        : "";

  const hasValidBookingFields =
    dialog === "booking" &&
    Boolean(purpose) &&
    hasValidDateRange &&
    hasValidTimeRange &&
    (bookingType === "ADMIN_TEAM"
      ? dailySlotsValid && (dailySlots?.length ?? 0) > 0
      : Boolean(bookingPractice) &&
        Boolean(bookingStream) &&
        !bookingHasConflict);

  const hasValidActionFields =
    dialog === "action" &&
    Boolean(selected) &&
    Boolean(action) &&
    (action !== "override" || (hasValidDateRange && hasValidTimeRange));

  // user-owned-bookings-security
  useEffect(() => {
    if (!isUserViewer) {
      return;
    }

    let cancelled = false;

    async function loadOwnedBookings() {
      try {
        const response = await fetch("/api/user/bookings", {
          credentials: "include",
        });

        const payload = (await response.json()) as {
          bookings?: Array<{
            bookingId?: string;
            reservationId?: string;
          }>;
        };

        if (!response.ok) {
          throw new Error("Unable to load owned bookings.");
        }

        if (cancelled) {
          return;
        }

        const identifiers = (payload.bookings ?? [])
          .map((booking) => booking.bookingId ?? booking.reservationId ?? "")
          .filter(Boolean);

        setOwnedBookingIds(new Set(identifiers));
      } catch {
        if (!cancelled) {
          setOwnedBookingIds(new Set<string>());
        }
      }
    }

    void loadOwnedBookings();

    return () => {
      cancelled = true;
    };
  }, [isUserViewer, bookings]);

  // live-common-calendar-refresh
  useEffect(() => {
    let disposed = false;
    let refreshRunning = false;

    async function refreshCalendar() {
      if (
        disposed ||
        refreshRunning ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      refreshRunning = true;

      try {
        lastCalendarLoadKey.current = "";
        silentRefresh.current = true;
        await load();
      } catch {
        // Existing Calendar error handling remains
        // responsible for displaying load failures.
      } finally {
        silentRefresh.current = false;
        refreshRunning = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void refreshCalendar();
      }
    }

    function handleWindowFocus() {
      void refreshCalendar();
    }

    const intervalId = window.setInterval(() => {
      void refreshCalendar();
    }, 2000);

    document.addEventListener("visibilitychange", handleVisibilityChange);

    window.addEventListener("focus", handleWindowFocus);

    return () => {
      disposed = true;

      window.clearInterval(intervalId);

      document.removeEventListener("visibilitychange", handleVisibilityChange);

      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [load]);

  const canConfirm =
    hasValidReason && (hasValidBookingFields || hasValidActionFields);

  async function handleConfirm() {
    setMessage("");

    if (reason.trim().length < 5) {
      setMessage("Reason must contain at least 5 characters.");
      return;
    }

    if (dialog === "booking" && !purpose) {
      setMessage("Select a booking Purpose.");
      return;
    }

    if (start && start < todayDateKey) {
      setMessage("Past dates cannot be booked.");
      return;
    }

    if (end && end < todayDateKey) {
      setMessage("Past dates cannot be booked.");
      return;
    }

    if (!start || !end) {
      setMessage("Select the Start Date and End Date.");
      return;
    }

    if (end < start) {
      setMessage("End Date cannot be before Start Date.");
      return;
    }

    if (!fullDay && (!startTime || !endTime)) {
      setMessage("Select the Start Time and End Time.");
      return;
    }

    if (!fullDay && start === end && endTime <= startTime) {
      setMessage(
        "For a one-day booking, End Time " + "must be later than Start Time.",
      );
      return;
    }

    if (dialog === "booking" && bookingType === "STREAM" && !bookingPractice) {
      setMessage("Select a Practice.");
      return;
    }

    if (dialog === "booking" && bookingType === "STREAM" && !bookingStream) {
      setMessage("Select a Stream.");
      return;
    }

    if (
      dialog === "booking" &&
      bookingType === "ADMIN_TEAM" &&
      (!dailySlotsValid || (dailySlots?.length ?? 0) === 0)
    ) {
      setMessage(
        "One or more dates conflict with an occupied time. " +
          "Choose another time for the listed dates.",
      );
      return;
    }

    setSubmitting(true);
    setMessage("Submitting Calendar action...");

    try {
      await submit();
    } catch (requestError) {
      lastCalendarLoadKey.current = "";

      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Calendar action failed.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submit() {
    if (reason.trim().length < 5) {
      setMessage("Reason must contain at least 5 characters.");
      return;
    }

    if (!start || !end) {
      setMessage("Select the start and end dates.");
      return;
    }

    if (!startTime || !endTime) {
      setMessage("Select the start and end times.");
      return;
    }

    if (end < start) {
      setMessage("End Date cannot be before Start Date.");
      return;
    }

    if (start === end && endTime <= startTime) {
      setMessage(
        "For a one-day booking, End Time " + "must be later than Start Time.",
      );
      return;
    }

    let url = "";
    let method = "POST";

    let body: Record<string, unknown> = {
      reason: reason.trim(),
    };

    if (dialog === "booking") {
      if (!purpose) {
        setMessage("Select a booking Purpose.");
        return;
      }

      if (bookingType === "ADMIN_TEAM") {
        if (!dailySlotsValid || (dailySlots?.length ?? 0) === 0) {
          setMessage(
            "Resolve the conflicting dates and times before confirming.",
          );
          return;
        }

        url = "/api/admin/admin-team-calendar/range-time-bookings";

        body = {
          purpose,
          reason: reason.trim(),
          daily_times: dailySlots,
        };
      } else {
        if (!bookingPractice) {
          setMessage("Select a Practice.");
          return;
        }

        if (!bookingStream) {
          setMessage("Select a Stream.");
          return;
        }
        if (!selected && vmScheduleEnabled && (vmStartTime < (fullDay ? "00:00" : startTime) || vmEndTime > (fullDay ? "23:59" : endTime) || vmStartTime >= vmEndTime)) {
          setMessage("VM schedule must fit inside the booked time, with start before end.");
          return;
        }
        if (isUserViewer) {
          url = selected
            ? `/api/user/bookings/${selected.bookingId}`
            : "/api/user/bookings";
          method = selected ? "PUT" : "POST";
          body = {
            practice_id: bookingPractice,
            stream_id: bookingStream,
            purpose,
            vm_schedule_enabled: vmScheduleEnabled,
        vm_start_time: vmScheduleEnabled ? vmStartTime : undefined,
            vm_end_time: vmScheduleEnabled ? vmEndTime : undefined,
            start_date: start,
            end_date: end,
            start_time: fullDay ? "00:00" : startTime,
            end_time: fullDay ? "23:59" : endTime,
            full_day: fullDay,
            daily_times: dailySlots.map((slot) => ({
              date: slot.date,
              start_time: slot.start_time,
              end_time: slot.end_time,
              full_day: fullDay,
            })),
            reason: reason.trim(),
          };
        } else {
          url = "/api/admin/full-calendar/reservations";
          body = {
            booking_type: "STREAM",
            purpose,
            practice_id: bookingPractice,
            stream_id: bookingStream,
            template_ids: [],
            vm_schedule_enabled: vmScheduleEnabled,
        vm_start_time: vmScheduleEnabled ? vmStartTime : undefined,
            vm_end_time: vmScheduleEnabled ? vmEndTime : undefined,
            start_date: start,
            end_date: end,
            start_time: fullDay ? "00:00" : startTime,
            end_time: fullDay ? "23:59" : endTime,
            full_day: fullDay,
            daily_times: dailySlots.map((slot) => ({
              date: slot.date,
              start_time: slot.start_time,
              end_time: slot.end_time,
              full_day: fullDay,
            })),
            reason: reason.trim(),
          };
        }
      }
    } else if (dialog === "action" && selected) {
      const isAdminTeamBooking =
        selected.bookingType === "ADMIN_TEAM" ||
        selected.status === "ADMIN_TEAM" ||
        (selected.practice?.name === "Admin Team" &&
          selected.stream?.name === "All Streams");

      if (isAdminTeamBooking && action === "remove") {
        url =
          "/api/admin/admin-team-calendar/" + selected.bookingId + "/remove";

        method = "POST";

        body = {
          reason: reason.trim(),
          open_for_booking: openDates,
          remove_scope: isAdminTeamBooking
            ? removeScope
            : selected.startDate === selected.endDate
              ? "ENTIRE_SERIES"
              : removeScope,
          occurrence_date: occurrenceDate || selected.startDate,
        };
      } else if (isAdminTeamBooking && action === "override") {
        url = "/api/admin/admin-team-calendar/" + selected.bookingId;

        method = "PUT";

        body = {
          purpose: selected.purpose || "Admin Team Booking",
          start_date: start,
          end_date: end,
          start_time: fullDay ? "00:00" : startTime,
          end_time: fullDay ? "23:59" : endTime,
          full_day: fullDay,
          daily_times: dailySlots.map((slot) => ({
            date: slot.date,
            start_time: slot.start_time,
            end_time: slot.end_time,
            full_day: fullDay,
          })),
          reason: reason.trim(),
        };
      } else {
        url =
          "/api/admin/full-calendar/" +
          "bookings/" +
          selected.bookingId +
          "/" +
          action;

        if (action === "override") {
          method = "PUT";

          body = {
            start_date: start,
            end_date: end,
            start_time: fullDay ? "00:00" : startTime,
            end_time: fullDay ? "23:59" : endTime,
            full_day: fullDay,
            daily_times: dailySlots.map((slot) => ({
              date: slot.date,
              start_time: slot.start_time,
              end_time: slot.end_time,
              full_day: fullDay,
            })),
            reason: reason.trim(),
            allow_conflict: allow,
          };
        } else if (action === "remove") {
          body = {
            reason: reason.trim(),
            open_for_booking: openDates,
          };
        }
      }
    }

    if (!url) {
      setMessage("No Calendar action was selected.");
      return;
    }

    try {
      if (
        !isUserViewer &&
        dialog === "action" &&
        action === "remove" &&
        selected &&
        removeScope === "SELECTED_DATES"
      ) {
        const targets = selectedBatchBookings.filter((booking) =>
          selectedRemoveDates.includes(booking.startDate),
        );

        if (targets.length === 0) {
          throw new Error("Select at least one booked date to remove.");
        }

        for (const target of targets) {
          const targetIsAdminTeam =
            target.bookingType === "ADMIN_TEAM" ||
            target.status === "ADMIN_TEAM" ||
            ((target.practice?.name ?? target.practiceName ?? "") ===
              "Admin Team" &&
              (target.stream?.name ?? target.streamName ?? "") ===
                "All Streams");

          const targetUrl = targetIsAdminTeam
            ? `/api/admin/admin-team-calendar/${target.bookingId}/remove`
            : `/api/admin/full-calendar/bookings/${target.bookingId}/remove`;

          const targetResponse = await fetch(targetUrl, {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              reason: reason.trim(),
              open_for_booking: openDates,
              remove_scope: "THIS_DATE",
              occurrence_date: target.startDate,
            }),
          });

          const targetData = await j<CalendarActionResponse>(targetResponse);

          if (!targetResponse.ok) {
            throw new Error(
              apiErrorMessage(
                targetData,
                `Unable to remove ${target.startDate}.`,
              ),
            );
          }
        }

        setDialog(null);
        setSelected(null);
        setAction("");
        setReason("");
        setSelectedRemoveDates([]);
        setMessage("");

        await load();
        return;
      }

      // user-cancel-request-routing-begin
      if (
        isUserViewer &&
        dialog === "action" &&
        action === "remove" &&
        selected
      ) {
        url = `/api/user/bookings/${selected.bookingId}/cancel`;

        method = "POST";

        body = {
          reason: reason.trim(),
          selected_dates:
            removeScope === "SELECTED_DATES"
              ? selectedRemoveDates
              : removeScope === "THIS_DATE"
                ? [occurrenceDate || selected.startDate]
                : selectedBookedDates,
        };
      }
      // user-cancel-request-routing-end

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await j<CalendarActionResponse>(response);

      if (!response.ok && data.code === "MONTHLY_BOOKING_LIMIT_REACHED") {
        const maximumBookingDays =
          data.maximumBookingDays ?? data.maximum_booking_days ?? 0;

        const usedBookingDays =
          data.usedBookingDays ?? data.used_booking_days ?? 0;

        const requestedNewDays =
          data.requestedNewDays ?? data.requested_new_days ?? 0;

        setMonthlyBookingLimit({
          month: data.month ?? "",
          maximumBookingDays,
          usedBookingDays,
          requestedNewDays,
          remainingBookingDays: Math.max(
            0,
            maximumBookingDays - usedBookingDays,
          ),
        });

        setMessage("");
        return;
      }

      if (!response.ok) {
        const failureMessage = apiErrorMessage(data, "Calendar action failed.");

        setMessage(failureMessage);

        throw new Error(failureMessage);
      }

      setMessage(
        typeof data.message === "string"
          ? data.message
          : "Calendar updated successfully.",
      );

      setDialog(null);
      setSelected(null);
      setAction("");
      setReason("");
      setMessage("");

      await load();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Calendar action failed.",
      );
    }
  }

  return (
    <AdminPageTabs activeTab={tab} onChange={setTab} recordsLabel="Calendar">
      {tab === "page-log" ? (
        <PageLog pageKey="calendar" />
      ) : (
        <>
          <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
              <div>
                <b className="block text-xl font-extrabold text-brand-navy">
                  {(() => {
                    if (mode === "day")
                      return dateOfIso(anchor).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                    if (mode === "month")
                      return new Date(year, month - 1, 1).toLocaleString(undefined, { month: "long", year: "numeric" });
                    const days = weekDays(anchor, 7);
                    const first = days[0];
                    const last = days[6];
                    return first.getMonth() === last.getMonth()
                      ? first.toLocaleString(undefined, { month: "long", year: "numeric" })
                      : `${first.toLocaleString(undefined, { month: "short" })} – ${last.toLocaleString(undefined, { month: "short", year: "numeric" })}`;
                  })()}
                </b>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                    {periodSummary.total} booking{periodSummary.total === 1 ? "" : "s"}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                    {periodSummary.streams} stream{periodSummary.streams === 1 ? "" : "s"}
                  </span>
                  {(periodSummary.pending > 0 || attentionOnly) && (
                    <button
                      type="button"
                      aria-pressed={attentionOnly}
                      onClick={() => setAttentionOnly((v) => !v)}
                      title={attentionOnly ? "Show all bookings" : "Show only bookings that need attention"}
                      className={`rounded-md px-2 py-0.5 font-bold transition ${attentionOnly ? "bg-amber-500 text-white" : "bg-amber-100 text-amber-800 hover:bg-amber-200"}`}
                    >
                      {periodSummary.pending} pending{attentionOnly ? " · showing only" : ""}
                    </button>
                  )}
                </span>
                {mode === "week" && (
                  <span className="text-xs font-semibold text-slate-500">
                    {weekDays(anchor, 7)[0].toLocaleString(undefined, { day: "numeric", month: "short" })} –{" "}
                    {weekDays(anchor, 7)[6].toLocaleString(undefined, { day: "numeric", month: "short" })}
                  </span>
                )}
              </div>

              <div className={`flex rounded-xl bg-slate-100 p-1 text-sm font-bold ${section === "bookings" ? "hidden" : ""}`} role="tablist" aria-label="Calendar view">
                {(["month", "week", "day"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => {
                      setView("calendar");
                      if (m === "month") {
                        setMode("month");
                        const d = dateOfIso(anchor);
                        setYear(d.getFullYear());
                        setMonth(d.getMonth() + 1);
                      } else {
                        goToDate(anchor, m);
                      }
                    }}
                    className={`rounded-lg px-4 py-1.5 capitalize transition ${
                      mode === m ? "bg-brand-navy text-white shadow" : "text-slate-500 hover:text-brand-navy"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goToDate(isoOfDate(new Date()))}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-brand-navy hover:bg-slate-50"
                >
                  Today
                </button>
                <button
                  aria-label="Previous"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  onClick={() => shiftPeriod(-1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label="Next"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  onClick={() => shiftPeriod(1)}
                >
                  <ChevronRight />
                </button>
                <span className="mx-1 h-6 w-px bg-slate-200" />
                <button
                  onClick={() => {
                    setStart("");
                    setEnd("");
                    setMessage("");
                    openDialog("booking");
                  }}
                  className="flex h-10 items-center gap-2 rounded-lg bg-brand-navy px-4 text-sm font-bold text-white hover:opacity-90"
                >
                  <Plus />
                  New Booking
                </button>
                <button
                  onClick={() => openDialog("legend")}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <Info />
                </button>
              </div>
            </div>
            <div
              className={
                isUserViewer
                  ? "hidden"
                  : "flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3"
              }
            >
              {bookingType === "STREAM" && (
                <>
                  <select
                className={FILTER_CLASS}
                    value={practice}
                    onChange={(e) => {
                      setPractice(e.target.value);
                      setStream("");
                    }}
                  >
                    <option value="">All Practices</option>
                    {(practices ?? []).map((p) => (
                      <option key={p.practice_id} value={p.practice_id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                className={FILTER_CLASS}
                    value={stream}
                    onChange={(e) => setStream(e.target.value)}
                  >
                    <option value="">All Streams</option>
                    {streams
                      .filter((s) => !practice || s.practice_id === practice)
                      .map((s) => (
                        <option key={s.fabric_id} value={s.fabric_id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </>
              )}
              <select
                className={FILTER_CLASS}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {Object.keys(colors).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <input
                className={FILTER_CLASS}
                placeholder="User email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <div className={`h-10 rounded-lg border border-slate-200 bg-white p-1 ${section ? "hidden" : "flex"}`} role="group" aria-label="Calendar or list">
                <button
                  type="button"
                  aria-label="Calendar view"
                  aria-pressed={view === "calendar"}
                  onClick={() => setView("calendar")}
                  className={`rounded-lg px-3 transition ${view === "calendar" ? "bg-brand-navy text-white" : "text-slate-500 hover:text-brand-navy"}`}
                >
                  <CalendarDays className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={view === "list"}
                  onClick={() => setView("list")}
                  className={`rounded-lg px-3 transition ${view === "list" ? "bg-brand-navy text-white" : "text-slate-500 hover:text-brand-navy"}`}
                >
                  <List className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-2.5">
              {Array.from(
                new Set(
                  (bookings ?? []).map(
                    (b) =>
                      b.stream?.name ??
                      b.streamName ??
                      (b.bookingType === "ADMIN_TEAM" ? "All Streams" : "Unknown Stream"),
                  ),
                ),
              )
                .sort()
                .map((name) => {
                  return (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={!hiddenStreams.includes(name)}
                      title={hiddenStreams.includes(name) ? "Click to show" : "Click to hide"}
                      onClick={() =>
                        setHiddenStreams((prev) =>
                          prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
                        )
                      }
                      className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-semibold transition ${hiddenStreams.includes(name) ? "border-dashed border-slate-300 bg-white text-slate-400" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: hiddenStreams.includes(name) ? "#cbd5e1" : streamCard(name).accent }}
                      />
                      <span className={hiddenStreams.includes(name) ? "line-through" : ""}>
                        {name === "All Streams" ? "Admin Team (all streams)" : name}
                      </span>
                    </button>
                  );
                })}
              {(hiddenStreams.length > 0 || attentionOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setHiddenStreams([]);
                    setAttentionOnly(false);
                  }}
                  className="rounded-md px-2.5 py-1 text-xs font-bold text-brand-navy underline underline-offset-2"
                >
                  Show all
                </button>
              )}
            </div>
            {view === "calendar" && mode !== "month" ? (
              <WeekTimeGrid
                days={weekDays(anchor, mode === "week" ? 7 : 1)}
                bookings={visibleBookings}
                onBookingOpen={(booking, clickedDate) => {
                  setOccurrenceDate(clickedDate);
                  setRemoveScope("THIS_DATE");
                  setSelectedRemoveDates([clickedDate]);
                  setSelected(booking as B);
                }}
                loading={calendarLoading}
                onSlotClick={async (date, slotStart, slotEnd) => {
                  const allowed = await validateUserSelectedRange(date, date);
                  if (!allowed) return;
                  setStart(date);
                  setEnd(date);
                  setMessage("");
                  openDialog("booking");
                  // Pre-fill the time that was clicked or dragged.
                  setFullDay(false);
                  setStartTime(slotStart);
                  setEndTime(slotEnd);
                }}
              />
            ) : view === "calendar" ? (
              <ProfessionalCalendarGrid
                key={`${year}-${month}`}
                year={year}
                month={month}
                bookings={visibleBookings}
                onRangeConfirm={async (confirmedStart, confirmedEnd) => {
                  const allowed = await validateUserSelectedRange(
                    confirmedStart,
                    confirmedEnd,
                  );

                  if (!allowed) {
                    return;
                  }

                  setStart(confirmedStart);
                  setEnd(confirmedEnd);
                  setMessage("");
                  openDialog("booking");
                }}
                onBookingOpen={(booking, clickedDate) => {
                  setOccurrenceDate(clickedDate);
                  setRemoveScope("THIS_DATE");
                  setSelectedRemoveDates([clickedDate]);
                  setSelected(booking as B);
                }}
              />
            ) : (
              <div className="divide-y">
                {(bookings ?? []).map((b) => (
                  <button
                    key={b.bookingId}
                    onClick={(event) => {
                      event.stopPropagation();
                      setOccurrenceDate(b.startDate);
                      setRemoveScope("THIS_DATE");
                      setSelected(b);
                    }}
                    className={`grid w-full grid-cols-6 gap-3 border-l-4 p-4 text-left ${colors[b.status] || ""}`}
                  >
                    <b>
                      {b.startDate} → {b.endDate}
                    </b>
                    <span>
                      {b.createdBy?.fullName ||
                        b.bookedBy?.fullName ||
                        "Unknown creator"}
                      <br />
                      {b.createdBy?.email ||
                        b.bookedBy?.email ||
                        "Email unavailable"}
                    </span>
                    <span>
                      {b.practice?.name ?? b.practiceName ?? "Unknown Practice"}
                    </span>
                    <span>
                      {b.stream?.name ??
                        b.streamName ??
                        (b.bookingType === "ADMIN_TEAM"
                          ? "All Streams"
                          : "Unknown Stream")}
                    </span>
                    <span>
                      {(b.vms ?? []).map((v) => v.vmName).join(", ") ||
                        "No VMs"}
                    </span>
                    <b>{b.status}</b>
                  </button>
                ))}
              </div>
            )}
          </section>
            {vmScheduleDialog && selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"><section className="w-full max-w-lg rounded-xl bg-white p-6"><h2 className="text-xl font-bold">Schedule VM for Booking</h2><p className="mt-2 text-sm">Booking: {selected.startDate} {selected.startTime} to {selected.endTime}</p><label className="mt-4 flex gap-2"><input type="checkbox" checked={vmScheduleEnabled} onChange={e=>setVmScheduleEnabled(e.target.checked)}/> Enable VM scheduling</label>{vmScheduleEnabled && <div className="mt-4 grid grid-cols-2 gap-3"><label>VM Start<input type="time" value={vmStartTime} min={selected.startTime ?? "00:00"} max={selected.endTime ?? "23:59"} onChange={e=>setVmStartTime(e.target.value)} className="mt-1 w-full rounded border p-2"/></label><label>VM End<input type="time" value={vmEndTime} min={vmStartTime} max={selected.endTime ?? "23:59"} onChange={e=>setVmEndTime(e.target.value)} className="mt-1 w-full rounded border p-2"/></label></div>}{message && <p role="alert" className="mt-3 text-red-700">{message}</p>}<div className="mt-5 flex gap-3"><button type="button" onClick={()=>{setVmScheduleDialog(false);setMessage("")}} className="rounded border px-4 py-2">Cancel</button><button type="button" disabled={submitting} onClick={()=>void saveVmSchedule()} className="rounded bg-indigo-700 px-4 py-2 font-bold text-white">Save VM Schedule</button></div></section></div>}
          {selected && dialog !== "action" && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
              <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded bg-white p-6">
                <div className="flex justify-between">
                  <h2 className="text-xl font-bold">Booking Details</h2>
                  <button onClick={() => setSelected(null)}>
                    <X />
                  </button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <p>
                    <b>Created By:</b>{" "}
                    {selected.createdBy?.fullName ||
                      selected.bookedBy?.fullName ||
                      "Unknown creator"}
                    <br />
                    {selected.createdBy?.email ||
                      selected.bookedBy?.email ||
                      "Email unavailable"}
                  </p>
                  <p>
                    <b>Status:</b> {selected.status}
                  </p>
                  <p>
                    <b>Practice:</b>{" "}
                    {selected.practice?.name ||
                      selected.practiceName ||
                      "Unknown Practice"}
                  </p>
                  <p>
                    <b>Stream:</b>{" "}
                    {selected.stream?.name ||
                      selected.streamName ||
                      (selected.bookingType === "ADMIN_TEAM"
                        ? "All Streams"
                        : "Unknown Stream")}
                  </p>
                  <p>
                    <b>Start:</b> {selected.startDate}{" "}
                    {selected.startTime || "09:00"}
                  </p>

                  <p>
                    <b>End:</b> {selected.endDate} {selected.endTime || "18:00"}
                  </p>
                  <p>
                    <b>Reason:</b> {selected.reason || "-"}
                  </p>
                </div>
                  {(isUserViewer ? ownedBookingIds.has(selected.bookingId) : true) && selected.bookingType !== "ADMIN_TEAM" && ["SKIPPED","PENDING"].includes(selected.vmExecutionStatus ?? "SKIPPED") && !bookingHasEnded(selected.endDate,selected.endTime ?? undefined) && (
                    <button type="button" onClick={()=>openVmSchedule(selected)} className="mt-4 rounded-lg bg-indigo-700 px-4 py-3 font-bold text-white">{selected.vmScheduledStartAt ? "Change VM Schedule" : "Schedule VM"}</button>
                  )}
                
<div
  data-vm-scheduling-details="true"
  className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50 p-4"
>
  <h3 className="text-sm font-bold text-slate-900">
    VM Scheduling Details
  </h3>

  {selected.vmScheduledStartAt &&
   selected.vmScheduledEndAt ? (
    <div className="mt-3 space-y-3">
      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
        VM Scheduled
      </span>

      <p className="text-sm text-slate-800">
        <strong>VM Start:</strong>{" "}
        {new Date(selected.vmScheduledStartAt).toLocaleString("en-IN")}
      </p>

      <p className="text-sm text-slate-800">
        <strong>VM End:</strong>{" "}
        {new Date(selected.vmScheduledEndAt).toLocaleString("en-IN")}
      </p>

      <p className="text-sm text-slate-800">
        <strong>VM Status:</strong>{" "}
        {selected.vmExecutionStatus ?? "PENDING"}
      </p>
    </div>
  ) : (
    <p className="mt-3 text-sm text-slate-600">
      VM Not Scheduled. No automatic VM creation is scheduled
      for this booking.
    </p>
  )}
</div>

<div className="mt-5 grid gap-2 sm:grid-cols-3">
                  {(isUserViewer
                    ? ownedBookingIds.has(selected.bookingId) &&
                      selected.status !== "ADMIN_TEAM" &&
                      !selected.isAdminBooking &&
                      (selected.status === "CONFIRMED" ||
                        selected.status === "OVERRIDDEN")
                      ? ["override", "remove"]
                      : []
                    : selected.status === "ADMIN_BOOKING" ||
                        selected.status === "ADMIN_TEAM" ||
                        selected.status === "CONFIRMED" ||
                        selected.status === "OVERRIDDEN"
                      ? ["override", "remove"]
                      : selected.status === "CONFLICT_REQUEST" ||
                          selected.status === "FUTURE_REQUEST" ||
                          selected.status === "WAITING"
                        ? ["approve", "reject"]
                        : []
                  ) /**
                   * hide-ended-booking-actions
                   */
                    .filter(
                      () =>
                        selected &&
                        !bookingHasEnded(
                          selected.endDate,
                          selected.endTime ?? undefined,
                        ),
                    )
                    .map((x) => (
                      <button
                        key={x}
                        type="button"
                        onClick={() => {
                          openBookingAction(x as "override" | "remove");
                        }}
                        className={[
                          "rounded-lg border p-4 text-left transition",
                          x === "remove"
                            ? "border-red-300 " +
                              "bg-red-50 " +
                              "text-red-800 " +
                              "hover:bg-red-100"
                            : "border-blue-700 " +
                              "bg-blue-700 " +
                              "text-white " +
                              "hover:bg-blue-800",
                        ].join(" ")}
                      >
                        <span className="block font-bold">
                          {x === "override" ? "Edit booking" : "Remove booking"}
                        </span>

                        <span className="mt-1 block text-xs opacity-80">
                          {x === "override"
                            ? "Change the booking " + "date, time, or duration."
                            : "Remove this booking " +
                              "while preserving history."}
                        </span>
                      </button>
                    ))}
                </div>
                {isUserViewer &&
                  !ownedBookingIds.has(selected.bookingId) &&
                  !selected.conflictRequestLocked &&
                  selected.status !== "ADMIN_TEAM" &&
                  !bookingHasEnded(
                    selected.endDate,
                    selected.endTime ?? undefined,
                  ) && (
                    <button
                      type="button"
                      onClick={() => void openConflictRequest()}
                      className="mt-4 w-full rounded-lg bg-amber-600 px-4 py-3 font-bold text-white hover:bg-amber-700"
                    >
                      Request occupied time
                    </button>
                  )}
                {isUserViewer && selected.conflictRequestLocked && (
                  <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                    <p className="font-bold">Conflict request unavailable</p>
                    <p className="mt-1">{selected.conflictRequestLockedReason || "This interval was already assigned through an approved conflict request and cannot be requested again."}</p>
                  </div>
                )}
                {(selected.overrideHistory?.length ?? 0) > 0 && (
                  <div className="mt-5">
                    <b>Override History</b>
                    <pre className="mt-2 overflow-auto rounded bg-slate-950 p-3 text-xs text-white">
                      {JSON.stringify(selected.overrideHistory, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
          {conflictOpen && selected && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold">Request occupied time</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Select a time completely inside the occupied booking.
                    </p>
                  </div>
                  <button type="button" onClick={() => setConflictOpen(false)}>
                    <X />
                  </button>
                </div>
                <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
                  <b>Occupied booking:</b> {selected.startDate} ·{" "}
                  {selected.fullDay
                    ? "00:00 to 23:59"
                    : `${selected.startTime} to ${selected.endTime}`}
                  <br />
                  <b>Booking owner:</b>{" "}
                  {selected.createdBy?.fullName ||
                    selected.bookedBy?.fullName ||
                    "Unknown creator"}
                  <br />
                  <b>Team:</b> {selected.practice?.name} /{" "}
                  {selected.stream?.name}
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label>
                    <span className="text-sm font-bold">Your Practice</span>
                    <select
                      value={conflictPractice}
                      onChange={(e) => {
                        setConflictPractice(e.target.value);
                        setConflictStream("");
                      }}
                      className="mt-1 h-11 w-full rounded border px-3"
                    >
                      <option value="">Select Practice</option>
                      {practices.map((item) => (
                        <option key={item.practice_id} value={item.practice_id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="text-sm font-bold">Your Stream</span>
                    <select
                      value={conflictStream}
                      onChange={(e) => setConflictStream(e.target.value)}
                      className="mt-1 h-11 w-full rounded border px-3"
                    >
                      <option value="">Select Stream</option>
                      {conflictStreams.map((item) => (
                        <option key={item.fabric_id} value={item.fabric_id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="text-sm font-bold">Requested date</span>
                    <input
                      type="date"
                      min={selected.startDate}
                      max={selected.endDate}
                      value={conflictDate}
                      onChange={(e) => setConflictDate(e.target.value)}
                      className="mt-1 h-11 w-full rounded border px-3"
                    />
                  </label>
                  <label>
                    <span className="text-sm font-bold">Priority</span>
                    <select
                      value={conflictPriorityId}
                      onChange={(e) => setConflictPriorityId(e.target.value)}
                      className="mt-1 h-11 w-full rounded border px-3"
                    >
                      <option value="">Select Priority</option>
                      {conflictPriorities.map((item) => (
                        <option key={item.priorityId} value={item.priorityId}>
                          {item.name} · score {item.score} · SLA{" "}
                          {item.responseMinutes} min
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="text-sm font-bold">From time</span>
                    <input
                      type="time"
                      min={
                        selected.fullDay
                          ? "00:00"
                          : selected.startTime || "00:00"
                      }
                      max={
                        selected.fullDay ? "23:59" : selected.endTime || "23:59"
                      }
                      value={conflictStartTime}
                      onChange={(e) => setConflictStartTime(e.target.value)}
                      className="mt-1 h-11 w-full rounded border px-3"
                    />
                  </label>
                  <label>
                    <span className="text-sm font-bold">To time</span>
                    <input
                      type="time"
                      min={conflictStartTime}
                      max={
                        selected.fullDay ? "23:59" : selected.endTime || "23:59"
                      }
                      value={conflictEndTime}
                      onChange={(e) => setConflictEndTime(e.target.value)}
                      className="mt-1 h-11 w-full rounded border px-3"
                    />
                  </label>
                </div>
                <label className="mt-4 block">
                  <span className="text-sm font-bold">Notes</span>
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={conflictNotes}
                    onChange={(e) => setConflictNotes(e.target.value)}
                    className="mt-1 w-full rounded border p-3"
                    placeholder="Explain why the occupied time is required"
                  />
                </label>
                {message && (
                  <div className="mt-3 rounded bg-red-50 p-3 text-red-800">
                    {message}
                  </div>
                )}
                <button
                  type="button"
                  disabled={conflictSubmitting}
                  onClick={() => void submitConflictRequest()}
                  className="mt-5 w-full rounded-lg bg-amber-600 py-3 font-bold text-white disabled:bg-slate-400"
                >
                  {conflictSubmitting ? "Sending..." : "Send conflict request"}
                </button>
              </div>
            </div>
          )}
          {dialog && dialog !== "legend" && (
            <div
              className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/70 p-4"
              onWheel={(event) => {
                event.stopPropagation();
              }}
            >
              <div className="mx-auto my-4 max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-xl bg-white p-6 shadow-2xl">
                <div className="flex justify-between">
                  <h2 className="text-xl font-bold">
                    {dialog === "booking"
                      ? isUserViewer && selected
                        ? "Edit Stream Booking"
                        : bookingType === "ADMIN_TEAM"
                          ? "Create Admin Team Booking"
                          : "Create Stream Booking"
                      : action === "override"
                        ? "Edit booking"
                        : action === "remove"
                          ? "Remove booking"
                          : "Booking action"}
                  </h2>
                  <button type="button" onClick={() => setDialog(null)}>
                    <X />
                  </button>
                </div>

                {/* remove-past-message-guard */}
                {message &&
                  !(
                    action === "remove" &&
                    message === "Past dates cannot be booked"
                  ) && (
                    <p className="mt-3 rounded bg-red-50 p-3">
                      {visibleActionMessage}
                    </p>
                  )}

                {dialog === "booking" && (
                  <>
                    {!isUserViewer && (
                      <label className="mt-4 block">
                        <span className="text-sm font-bold">Booking Type</span>
                        <select
                          value={bookingType}
                          onChange={(event) =>
                            setBookingType(
                              event.target.value as "STREAM" | "ADMIN_TEAM",
                            )
                          }
                          className="mt-2 h-11 w-full rounded border px-3"
                        >
                          <option value="STREAM">Stream Booking</option>
                          <option value="ADMIN_TEAM">Admin Team Booking</option>
                        </select>
                      </label>
                    )}
                    <label className="mt-3 block">
                      <span className="text-sm font-bold">Purpose</span>
                      <select
                        value={purpose}
                        onChange={(event) => setPurpose(event.target.value)}
                        className="mt-2 h-11 w-full rounded border px-3"
                      >
                        <option value="">Select purpose</option>
                        {(purposes ?? []).map((item) => (
                          <option key={item.purposeId} value={item.purposeId}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {bookingType === "STREAM" && (
                      <div className="mt-3 space-y-3">
                        <label className="block">
                          <span className="text-sm font-bold">Practice</span>

                          <select
                            value={bookingPractice}
                            onChange={(event) => {
                              setBookingPractice(event.target.value);

                              setBookingStream("");
                            }}
                            className="mt-2 h-11 w-full rounded border border-slate-300 px-3"
                          >
                            <option value="">Select Practice</option>

                            {(practices ?? []).map((item) => (
                              <option
                                key={item.practice_id}
                                value={item.practice_id}
                              >
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block">
                          <span className="text-sm font-bold">Stream</span>

                          <select
                            value={bookingStream}
                            onChange={(event) => {
                              setBookingStream(event.target.value);
                            }}
                            className="mt-2 h-11 w-full rounded border border-slate-300 px-3 disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="">
                              {bookingPractice
                                ? (availableBookingStreams?.length ?? 0) > 0
                                  ? "Select Stream"
                                  : "No active Streams available"
                                : "Select Practice first"}
                            </option>

                            {(availableBookingStreams ?? []).map((item) => (
                              <option
                                key={item.fabric_id}
                                value={item.fabric_id}
                              >
                                {item.name}
                              </option>
                            ))}
                          </select>

                          {bookingStream && (
                            
<StreamApprovedVmsPanel streamId={bookingStream} />
                          )}

                          {bookingPractice &&
                            (availableBookingStreams?.length ?? 0) === 0 && (
                              <p className="mt-2 text-xs text-amber-700">
                                The selected Practice has no active Streams.
                              </p>
                            )}
                        </label>
                      </div>
                    )}

                    {dialog === "booking" && bookingType === "STREAM" && !selected && (
                      <section className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
                        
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

                        <p className="mt-1 text-xs text-slate-600">Separate from the booking slot. The VM will start and end within each booked day's interval.</p>
                        {vmScheduleEnabled && (
<div className="mt-3 grid grid-cols-2 gap-3">
                          <label className="text-sm font-bold">VM Start Time<input required type="time" value={vmStartTime} min={fullDay ? "00:00" : startTime} max={fullDay ? "23:59" : endTime} onChange={e => setVmStartTime(e.target.value)} className="mt-1 h-11 w-full rounded-lg border bg-white px-2" /></label>
                          <label className="text-sm font-bold">VM End Time<input required type="time" value={vmEndTime} min={fullDay ? "00:00" : startTime} max={fullDay ? "23:59" : endTime} onChange={e => setVmEndTime(e.target.value)} className="mt-1 h-11 w-full rounded-lg border bg-white px-2" /></label>
                        </div>
)}
                        <p className="mt-2 text-xs text-slate-600">Allowed: {fullDay ? "00:00" : startTime} to {fullDay ? "23:59" : endTime}. Both booking boundaries are inclusive.</p>
                      </section>
                    )}

                    {(dialog === "booking" || action === "override") && (
                      <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <input
                          type="checkbox"
                          checked={fullDay}
                          onChange={(event) => {
                            setFullDay(event.target.checked);

                            if (event.target.checked) {
                              setStartTime("00:00");
                              setEndTime("23:59");
                            } else {
                              setStartTime("09:00");
                              setEndTime("18:00");
                            }
                          }}
                          className="mt-1"
                        />

                        <span>
                          <strong>Full Day</strong>

                          <span className="mt-1 block text-xs text-slate-500">
                            Disable Full Day when the booking is needed only for
                            specific hours.
                          </span>
                        </span>
                      </label>
                    )}

                    {(dialog === "booking" || action === "override") && (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label>
                          <span className="text-xs font-bold">Start Date</span>
                          <input
                            type="date"
                            value={start}
                            onChange={(event) => setStart(event.target.value)}
                            className="mt-1 h-11 w-full rounded border px-2"
                            min={todayDateKey}
                          />
                        </label>

                        <label>
                          <span className="text-xs font-bold">End Date</span>
                          <input
                            type="date"
                            value={end}
                            onChange={(event) => setEnd(event.target.value)}
                            className="mt-1 h-11 w-full rounded border px-2"
                            min={start || todayDateKey}
                          />
                        </label>
                      </div>
                    )}
                    {dialog === "booking" &&
                      bookingType === "ADMIN_TEAM" &&
                      start &&
                      end && (
                        <DailyAvailabilitySelector
                          endpoint={availabilityEndpoint}
                          requestContext={availabilityRequestContext}
                          startDate={start}
                          endDate={end}
                          fullDay={fullDay}
                          commonStartTime={startTime}
                          commonEndTime={endTime}
                          onChange={setDailySlots}
                          onValidityChange={setDailySlotsValid}
                        />
                      )}

                    {!fullDay && (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label>
                          <span className="text-xs font-bold">Start Time</span>

                          <input
                            type="time"
                            value={startTime}
                            onChange={(event) =>
                              setStartTime(event.target.value)
                            }
                            className="mt-1 h-11 w-full rounded border border-slate-300 px-3"
                          />
                        </label>

                        <label>
                          <span className="text-xs font-bold">End Time</span>

                          <input
                            type="time"
                            value={endTime}
                            min={start === end ? startTime : undefined}
                            onChange={(event) => setEndTime(event.target.value)}
                            className="mt-1 h-11 w-full rounded border border-slate-300 px-3"
                          />
                        </label>
                      </div>
                    )}

                    {bookingType === "STREAM" && bookingHasConflict && (
                      <div
                        role="alert"
                        className="mt-4 rounded-lg border-2 border-red-400 bg-red-50 p-4 text-sm text-red-900"
                      >
                        <strong className="block text-base">
                          Selected date and time are unavailable
                        </strong>

                        <p className="mt-1">
                          The booking overlaps an existing active booking. Admin
                          Team bookings cannot overlap any Practice or Stream
                          booking.
                        </p>

                        <div className="mt-3 rounded border border-red-200 bg-white p-3">
                          <strong className="block">Existing booking:</strong>

                          {conflictSummary.map((item) => (
                            <span key={item} className="mt-1 block">
                              {item}
                            </span>
                          ))}
                        </div>

                        <p className="mt-3 font-semibold">
                          Disable Full Day and select an available time, or
                          choose a different date.
                        </p>
                      </div>
                    )}

                    {!fullDay && timeValidationMessage && (
                      <div
                        role="alert"
                        className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800"
                      >
                        {timeValidationMessage}
                      </div>
                    )}

                    {action === "remove" && (
                      <label className="mt-3 block">
                        After removal
                        <select
                          className="mt-2 h-11 w-full rounded border"
                          value={openDates ? "open" : "block"}
                          onChange={(event) =>
                            setOpenDates(event.target.value === "open")
                          }
                        >
                          <option value="open">Open dates for booking</option>
                          <option value="block">Keep dates blocked</option>
                        </select>
                      </label>
                    )}

                    {/* stream-booking-availability-panel */}
                    {dialog === "booking" &&
                      bookingType === "STREAM" &&
                      bookingPractice &&
                      bookingStream &&
                      start &&
                      end && (
                        <div
                          data-stream-booking-availability="true"
                          className="space-y-3"
                        >
                          <DailyAvailabilitySelector
                            endpoint={availabilityEndpoint}
                            requestContext={availabilityRequestContext}
                            startDate={start}
                            endDate={end}
                            fullDay={fullDay}
                            commonStartTime={startTime}
                            commonEndTime={endTime}
                            onChange={setDailySlots}
                            onValidityChange={setDailySlotsValid}
                          />
                        </div>
                      )}

                    <textarea
                      className="mt-3 w-full rounded border p-3"
                      rows={4}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Mandatory reason"
                    />

                    <div className="mt-1 flex items-center justify-between text-xs">
                      <span
                        className={
                          reason.trim().length > 0 && reason.trim().length < 5
                            ? "text-red-700"
                            : "text-slate-500"
                        }
                      >
                        Minimum 5 characters
                      </span>

                      <span className="text-slate-500">
                        {reason.trim().length}
                        {" / 500"}
                      </span>
                    </div>

                    {!canConfirm && (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        {bookingHasConflict
                          ? "The selected date and time overlap an " +
                            "existing booking. Choose an available time."
                          : !hasValidReason
                            ? "Enter a reason containing " +
                              "at least 5 characters."
                            : !purpose
                              ? "Select a Purpose."
                              : !hasValidDateRange
                                ? "Select a valid Start " + "Date and End Date."
                                : !hasValidTimeRange
                                  ? "For a same-day timed " +
                                    "booking, End Time must " +
                                    "be later than Start Time."
                                  : dialog === "booking" &&
                                      bookingType === "STREAM" &&
                                      !bookingPractice
                                    ? "Select a Practice."
                                    : dialog === "booking" &&
                                        bookingType === "STREAM" &&
                                        !bookingStream
                                      ? "Select a Stream."
                                      : "Complete all required " + "fields."}
                      </div>
                    )}

                    {visibleActionMessage && (
                      <div
                        className={[
                          "mt-4 rounded-lg border p-3 text-sm",
                          message.startsWith("Submitting")
                            ? "border-blue-200 " +
                              "bg-blue-50 " +
                              "text-blue-800"
                            : "border-red-200 " + "bg-red-50 " + "text-red-800",
                        ].join(" ")}
                      >
                        {visibleActionMessage}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        void handleConfirm();
                      }}
                      disabled={!canConfirm || submitting}
                      aria-disabled={!canConfirm || submitting}
                      className={[
                        "mt-4 h-12 w-full rounded-lg font-bold text-white shadow-sm transition",
                        canConfirm && !submitting
                          ? "cursor-pointer bg-blue-700 " +
                            "hover:bg-blue-800 " +
                            "active:bg-blue-900"
                          : "cursor-not-allowed " + "bg-blue-300 opacity-70",
                      ].join(" ")}
                    >
                      {submitting
                        ? "Submitting..."
                        : isUserViewer && selected
                          ? "Save changes"
                          : "Confirm"}
                    </button>
                  </>
                )}

                {dialog === "action" && selected && (
                  <div className="mt-5">
                    {action === "override" && (
                      <>
                        <p className="text-sm text-slate-600">
                          Change the booking date or time. Previous values
                          remain available in the audit history.
                        </p>

                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                          <p>
                            <b>Practice:</b>{" "}
                            {selected.practice?.name ||
                              selected.practiceName ||
                              "Unknown Practice"}
                          </p>

                          <p className="mt-1">
                            <b>Stream:</b>{" "}
                            {selected.stream?.name ||
                              selected.streamName ||
                              (selected.bookingType === "ADMIN_TEAM"
                                ? "All Streams"
                                : "Unknown Stream")}
                          </p>
                        </div>

                        <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                          <input
                            type="checkbox"
                            checked={fullDay}
                            onChange={(event) => {
                              const checked = event.target.checked;

                              setFullDay(checked);

                              if (checked) {
                                setStartTime("00:00");
                                setEndTime("23:59");
                              } else {
                                setStartTime("09:00");
                                setEndTime("18:00");
                              }
                            }}
                            className="mt-1"
                          />

                          <span>
                            <strong>Full Day</strong>

                            <span className="mt-1 block text-xs text-slate-500">
                              Disable Full Day when the booking is required only
                              for specific hours.
                            </span>
                          </span>
                        </label>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <label>
                            <span className="text-sm font-bold">
                              Start Date
                            </span>

                            <input
                              type="date"
                              value={start}
                              min={todayDateKey}
                              onChange={(event) => {
                                const value = event.target.value;

                                setStart(value);

                                if (end && end < value) {
                                  setEnd(value);
                                }
                              }}
                              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                            />
                          </label>

                          <label>
                            <span className="text-sm font-bold">End Date</span>

                            <input
                              type="date"
                              value={end}
                              min={start || todayDateKey}
                              onChange={(event) => setEnd(event.target.value)}
                              className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                            />
                          </label>
                        </div>

                        {!fullDay && (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label>
                              <span className="text-sm font-bold">
                                Start Time
                              </span>

                              <input
                                type="time"
                                value={startTime}
                                onChange={(event) =>
                                  setStartTime(event.target.value)
                                }
                                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                              />
                            </label>

                            <label>
                              <span className="text-sm font-bold">
                                End Time
                              </span>

                              <input
                                type="time"
                                value={endTime}
                                min={start === end ? startTime : undefined}
                                onChange={(event) =>
                                  setEndTime(event.target.value)
                                }
                                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                              />
                            </label>
                          </div>
                        )}
                      </>
                    )}

                    {action === "remove" && (
                      <>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                          This removes the booking from active Calendar and List
                          views. The record remains available in audit and Page
                          Log history.
                        </div>

                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                          <p>
                            <b>Practice:</b>{" "}
                            {selected.practice?.name ||
                              selected.practiceName ||
                              "Unknown Practice"}
                          </p>

                          <p className="mt-1">
                            <b>Stream:</b>{" "}
                            {selected.stream?.name ||
                              selected.streamName ||
                              (selected.bookingType === "ADMIN_TEAM"
                                ? "All Streams"
                                : "Unknown Stream")}
                          </p>

                          <p className="mt-1">
                            <b>Dates:</b>{" "}
                            {selectedHasRelatedDates
                              ? selectedSeriesStart
                              : selected.startDate}
                            {" to "}
                            {selectedHasRelatedDates
                              ? selectedSeriesEnd
                              : selected.endDate}
                          </p>
                        </div>

                        {selectedHasRelatedDates && (
                          <section className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <h3 className="font-bold text-red-900">
                                  Select multiple dates?
                                </h3>

                                <p className="mt-1 text-xs leading-5 text-red-800">
                                  The clicked calendar day is{" "}
                                  <b>{occurrenceDate || selected.startDate}</b>.
                                </p>
                              </div>

                              <button
                                type="button"
                                role="switch"
                                aria-label="Select multiple dates to remove"
                                aria-checked={removeScope === "SELECTED_DATES"}
                                onClick={() => {
                                  const clickedDate =
                                    occurrenceDate || selected.startDate;

                                  if (removeScope === "SELECTED_DATES") {
                                    setRemoveScope("THIS_DATE");
                                    setSelectedRemoveDates([clickedDate]);
                                  } else {
                                    setRemoveScope("SELECTED_DATES");

                                    setSelectedRemoveDates([clickedDate]);
                                  }
                                }}
                                className={[
                                  "relative h-7 w-12 shrink-0 rounded-full transition",
                                  removeScope === "SELECTED_DATES"
                                    ? "bg-red-700"
                                    : "bg-slate-300",
                                ].join(" ")}
                              >
                                <span
                                  className={[
                                    "absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all",
                                    removeScope === "SELECTED_DATES"
                                      ? "left-6"
                                      : "left-1",
                                  ].join(" ")}
                                />
                              </button>
                            </div>

                            {removeScope === "SELECTED_DATES" ? (
                              <div className="mt-4 rounded-lg border border-red-300 bg-white p-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <strong className="text-red-900">
                                    Select booked dates to remove
                                  </strong>

                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedRemoveDates(
                                          selectedBookedDates,
                                        )
                                      }
                                      className="rounded border border-red-300 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-50"
                                    >
                                      Select all
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedRemoveDates([
                                          occurrenceDate || selected.startDate,
                                        ])
                                      }
                                      className="rounded border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                    >
                                      Clicked day only
                                    </button>
                                  </div>
                                </div>

                                <div className="mt-3 max-h-52 space-y-2 overflow-y-auto overscroll-contain pr-2">
                                  {selectedBookedDates.map((bookedDate) => (
                                    <label
                                      key={bookedDate}
                                      className={[
                                        "flex cursor-pointer items-center gap-3 rounded-lg border p-3",
                                        selectedRemoveDates.includes(bookedDate)
                                          ? "border-red-400 bg-red-50"
                                          : "border-slate-200 bg-white hover:bg-slate-50",
                                      ].join(" ")}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedRemoveDates.includes(
                                          bookedDate,
                                        )}
                                        onChange={(event) => {
                                          setSelectedRemoveDates((current) => {
                                            if (event.target.checked) {
                                              return Array.from(
                                                new Set([
                                                  ...current,
                                                  bookedDate,
                                                ]),
                                              ).sort();
                                            }

                                            return current.filter(
                                              (item) => item !== bookedDate,
                                            );
                                          });
                                        }}
                                      />

                                      <span className="font-semibold">
                                        {bookedDate}

                                        {bookedDate ===
                                          (occurrenceDate ||
                                            selected.startDate) && (
                                          <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                                            Clicked day
                                          </span>
                                        )}
                                      </span>
                                    </label>
                                  ))}
                                </div>

                                <p className="mt-3 text-xs font-bold text-red-800">
                                  {selectedRemoveDates.length} of{" "}
                                  {selectedBookedDates.length} booked date(s)
                                  selected.
                                </p>

                                {selectedRemoveDates.length === 0 && (
                                  <p className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs font-semibold text-amber-900">
                                    Select at least one booked date.
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
                                <strong className="block">
                                  Remove only this day
                                </strong>

                                <span className="mt-1 block text-xs">
                                  Only {occurrenceDate || selected.startDate}{" "}
                                  will be removed. Other dates will remain
                                  booked.
                                </span>
                              </div>
                            )}
                          </section>
                        )}

                        <fieldset className="mt-4 rounded-lg border border-slate-300 p-4">
                          <legend className="px-2 font-bold">
                            Slot availability after removal
                          </legend>

                          <label className="mt-2 flex cursor-pointer items-start gap-3">
                            <input
                              type="radio"
                              name="remove-slot-behaviour"
                              checked={openDates}
                              onChange={() => setOpenDates(true)}
                              className="mt-1"
                            />

                            <span>
                              <strong>Release the slot</strong>

                              <span className="mt-1 block text-xs text-slate-500">
                                Other teams can book this date and time.
                              </span>
                            </span>
                          </label>

                          <label className="mt-4 flex cursor-pointer items-start gap-3">
                            <input
                              type="radio"
                              name="remove-slot-behaviour"
                              checked={!openDates}
                              onChange={() => setOpenDates(false)}
                              className="mt-1"
                            />

                            <span>
                              <strong>Keep the slot blocked</strong>

                              <span className="mt-1 block text-xs text-slate-500">
                                The booking is removed, but this slot stays
                                unavailable.
                              </span>
                            </span>
                          </label>
                        </fieldset>
                      </>
                    )}

                    <label className="mt-4 block">
                      <span className="text-sm font-bold">
                        {action === "remove"
                          ? isUserViewer
                            ? "Cancellation reason"
                            : "Removal reason"
                          : "Reason for change"}
                      </span>

                      <textarea
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        maxLength={500}
                        rows={4}
                        placeholder={
                          action === "remove"
                            ? "Explain why this booking " + "is being removed"
                            : "Explain why this booking " + "is being changed"
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 p-3"
                      />

                      <span
                        className={[
                          "mt-1 block text-xs",
                          reason.trim().length > 0 && reason.trim().length < 5
                            ? "text-red-700"
                            : "text-slate-500",
                        ].join(" ")}
                      >
                        Minimum 5 characters. {reason.trim().length}
                        {" / 500"}
                      </span>
                    </label>

                    {visibleActionMessage && (
                      <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                        {visibleActionMessage}
                      </div>
                    )}

                    <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setDialog(null);
                          setAction("");
                          setMessage("");
                        }}
                        disabled={submitting}
                        className="h-11 rounded-lg border border-slate-300 bg-white px-5 font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void handleConfirm();
                        }}
                        disabled={
                          submitting ||
                          reason.trim().length < 5 ||
                          (action === "remove" &&
                            removeScope === "SELECTED_DATES" &&
                            selectedRemoveDates.length === 0) ||
                          (action === "override" &&
                            (!start ||
                              !end ||
                              start < todayDateKey ||
                              end < start ||
                              (!fullDay &&
                                (!startTime ||
                                  !endTime ||
                                  (start === end && endTime <= startTime)))))
                        }
                        className={[
                          "h-11 rounded-lg px-5 font-bold text-white transition",
                          submitting || reason.trim().length < 5
                            ? "cursor-not-allowed " + "bg-slate-300"
                            : action === "remove"
                              ? "bg-red-700 " + "hover:bg-red-800"
                              : "bg-blue-700 " + "hover:bg-blue-800",
                        ].join(" ")}
                      >
                        {submitting
                          ? "Processing..."
                          : action === "remove"
                            ? selected.startDate !== selected.endDate &&
                              removeScope === "THIS_DATE"
                              ? `Remove only ${
                                  occurrenceDate || selected.startDate
                                }`
                              : "Remove complete booking"
                            : "Save changes"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {monthlyBookingLimit && (
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
              <section className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
                <h2 className="text-xl font-bold text-red-800">
                  Monthly booking limit reached
                </h2>

                <p className="mt-3 text-sm text-slate-600">
                  The selected date range exceeds the User booking allowance for{" "}
                  {monthlyBookingLimit.month}.
                </p>

                <div className="mt-5 space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                  <p>
                    <strong>Monthly limit:</strong>{" "}
                    {monthlyBookingLimit.maximumBookingDays} days
                  </p>

                  <p>
                    <strong>Already booked:</strong>{" "}
                    {monthlyBookingLimit.usedBookingDays} unique days
                  </p>

                  <p>
                    <strong>New dates selected:</strong>{" "}
                    {monthlyBookingLimit.requestedNewDays} unique days
                  </p>

                  <p>
                    <strong>Days left this month:</strong>{" "}
                    {monthlyBookingLimit.remainingBookingDays ??
                      Math.max(
                        0,
                        monthlyBookingLimit.maximumBookingDays -
                          monthlyBookingLimit.usedBookingDays,
                      )}{" "}
                    days
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setMonthlyBookingLimit(null)}
                  className="mt-5 h-11 w-full rounded-lg bg-blue-700 font-bold text-white"
                >
                  Close
                </button>
              </section>
            </div>
          )}

          {dialog === "legend" && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-md rounded bg-white p-6">
                <div className="flex justify-between">
                  <h2 className="font-bold">Calendar Colors</h2>
                  <button onClick={() => setDialog(null)}>
                    <X />
                  </button>
                </div>
                <div className="mt-4 space-y-2">
                  {Object.entries(colors).map(([k, v]) => (
                    <div key={k} className={`border-l-4 p-2 ${v}`}>
                      {k}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </AdminPageTabs>
  );
}
