/* eslint-disable react-hooks/set-state-in-effect */
import { Bell, CheckCheck, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Person = { userId?: string; fullName?: string };
type RawRequest = {
  conflictRequestId: string;
  requester?: Person;
  bookingOwner?: Person;
  requesterStream?: { name?: string };
  bookingStream?: { name?: string };
  requestedDate?: string;
  requestedStartTime?: string;
  requestedEndTime?: string;
  status: string;
  decision?: string | null;
};

export type ConflictNotice = {
  id: string;
  kind: "action" | "update";
  title: string;
  detail: string;
};

const ACTIVE = ["PENDING_TEAM", "PENDING_BOOKED_TEAM", "ESCALATED_TO_ADMIN"];

function readSeen(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeSeen(key: string, value: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value.slice(-200)));
  } catch {
    /* remembering what was read is optional */
  }
}

function when(item: RawRequest) {
  return [item.requestedDate, [item.requestedStartTime, item.requestedEndTime].filter(Boolean).join(" - ")]
    .filter(Boolean)
    .join(" ");
}

/**
 * Polls the user's conflict requests and turns them into notifications:
 * - requests received by this user that still need a decision ("action")
 * - decisions on requests this user sent ("update", cleared once read)
 */
export function useConflictNotifications(userId: string, admin = false) {
  const seenKey = `fabric-conflict-seen:${userId}`;
  const [received, setReceived] = useState<RawRequest[]>([]);
  const [sent, setSent] = useState<RawRequest[]>([]);
  const [seen, setSeen] = useState<string[]>(() => readSeen(seenKey));

  const load = useCallback(async () => {
    try {
      if (admin) {
        const response = await fetch("/api/admin/conflict-requests", { credentials: "include" });
        if (response.ok) setReceived(((await response.json()).requests as RawRequest[]) || []);
        return;
      }
      const [a, b] = await Promise.all([
        fetch("/api/user/conflict-requests?box=received", { credentials: "include" }),
        fetch("/api/user/conflict-requests?box=sent", { credentials: "include" }),
      ]);
      if (a.ok) setReceived(((await a.json()).requests as RawRequest[]) || []);
      if (b.ok) setSent(((await b.json()).requests as RawRequest[]) || []);
    } catch {
      /* the bell simply keeps its last state when the server is unreachable */
    }
  }, [admin]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  const notices = useMemo<ConflictNotice[]>(() => {
    const actions: ConflictNotice[] = received
      .filter((r) => (admin ? r.status === "ESCALATED_TO_ADMIN" : ACTIVE.includes(r.status)))
      .map((r) => ({
        id: `${r.conflictRequestId}:action`,
        kind: "action",
        title: admin
          ? `Escalated: ${r.requester?.fullName || "A user"}'s request needs admin decision`
          : `${r.requester?.fullName || "A user"} needs your decision`,
        detail: `${r.requesterStream?.name || "A stream"} wants ${r.bookingStream?.name || "your booking"} · ${when(r)}`,
      }));
    const updates: ConflictNotice[] = sent
      .filter((r) => !ACTIVE.includes(r.status))
      .map((r) => ({
        id: `${r.conflictRequestId}:${r.status}`,
        kind: "update" as const,
        title: `Your request was ${(r.decision || r.status).toString().replace(/_/g, " ").toLowerCase()}`,
        detail: `${r.bookingStream?.name || "Booking"} · ${when(r)}`,
      }))
      .filter((n) => !seen.includes(n.id));
    return [...actions, ...updates];
  }, [received, sent, seen, admin]);

  const markRead = useCallback(() => {
    const ids = sent.filter((r) => !ACTIVE.includes(r.status)).map((r) => `${r.conflictRequestId}:${r.status}`);
    setSeen((current) => {
      const next = Array.from(new Set([...current, ...ids]));
      writeSeen(seenKey, next);
      return next;
    });
  }, [sent, seenKey]);

  return { notices, pending: notices.filter((n) => n.kind === "action").length, markRead, reload: load };
}

type BellProps = {
  notices: ConflictNotice[];
  onOpen: () => void;
  onMarkRead: () => void;
};

/** Bell with a count badge and a dropdown list, for the page header. */
export function ConflictBell({ notices, onOpen, onMarkRead }: BellProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${notices.length ? `, ${notices.length} new` : ""}`}
        aria-expanded={open}
        className="relative rounded-xl border border-white/25 p-2.5 text-white hover:bg-white/10"
      >
        <Bell className="h-5 w-5" />
        {notices.length > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ec3c8f] px-1 text-[0.68rem] font-bold text-white ring-2 ring-[#1d1470]">
            {notices.length > 9 ? "9+" : notices.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold">Notifications</p>
            <button
              type="button"
              onClick={onMarkRead}
              className="flex items-center gap-1 text-xs font-semibold text-brand-purple"
            >
              <CheckCheck className="h-4 w-4" />
              Mark updates read
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {notices.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">No new notifications.</p>
            ) : (
              notices.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpen();
                  }}
                  className="block w-full border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50"
                >
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${n.kind === "action" ? "bg-[#ec3c8f]" : "bg-emerald-500"}`}
                    />
                    {n.title}
                  </p>
                  <p className="mt-0.5 pl-4 text-xs text-slate-500">{n.detail}</p>
                </button>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpen();
            }}
            className="w-full bg-slate-50 px-4 py-2.5 text-sm font-bold text-brand-purple hover:bg-slate-100"
          >
            Open Conflict Requests
          </button>
        </div>
      )}
    </div>
  );
}

type BannerProps = { pending: number; onOpen: () => void; admin?: boolean };

/** Strip shown at the top of the user pages while requests wait for a decision. */
export function ConflictBanner({ pending, onOpen, admin = false }: BannerProps) {
  const [hidden, setHidden] = useState(false);
  // Show again whenever the number of waiting requests changes.
  useEffect(() => setHidden(false), [pending]);
  if (pending === 0 || hidden) return null;

  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-200 bg-gradient-to-r from-pink-50 to-violet-50 px-4 py-3 text-sm text-slate-800 shadow-sm"
    >
      <p className="flex items-center gap-2 font-semibold">
        <Bell className="h-4 w-4 text-[#ec3c8f]" />
        {pending === 1
          ? `1 ${admin ? "escalated " : ""}conflict request is waiting for your decision.`
          : `${pending} ${admin ? "escalated " : ""}conflict requests are waiting for your decision.`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="rounded-lg bg-brand-purple px-4 py-1.5 font-bold text-white"
        >
          Review
        </button>
        <button
          type="button"
          onClick={() => setHidden(true)}
          aria-label="Dismiss"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
