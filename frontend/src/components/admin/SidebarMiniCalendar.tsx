import { useEffect, useMemo, useState } from "react";

import {
  dateOfIso,
  isoOfDate,
  requestCalendarGoto,
  subscribeCalendarState,
  type CalendarState,
} from "./calendarBus";

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/** Mini month calendar shown in the left navigation while the Common Calendar page is open. */
export function SidebarMiniCalendar() {
  const [state, setState] = useState<CalendarState | null>(null);
  const [shown, setShown] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(
    () =>
      subscribeCalendarState((next) => {
        setState(next);
        const anchor = dateOfIso(next.anchor);
        setShown(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
      }),
    [],
  );

  const todayIso = isoOfDate(new Date());
  const busy = useMemo(() => new Set(state?.busy ?? []), [state]);
  const cells = useMemo(() => {
    const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    const daysInMonth = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
    const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
    return Array.from({ length: rows * 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [shown]);

  const move = (delta: number) => setShown(new Date(shown.getFullYear(), shown.getMonth() + delta, 1));

  return (
    <div
      className="minical mx-1 mb-2 mt-1 rounded-2xl border border-white/10 bg-white/10 p-2.5 text-white shadow-inner"
      style={{ animation: "minical-in .28s ease-out backwards" }}
    >
      <style>{`@keyframes minical-in { from { opacity: 0; transform: translateY(-8px) scale(.97); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .minical { animation: none !important; } }`}</style>
      <div className="mb-1 flex items-center justify-between text-xs font-bold">
        <span>{shown.toLocaleString(undefined, { month: "long", year: "numeric" })}</span>
        <span className="flex gap-1">
          <button type="button" aria-label="Previous month" onClick={() => move(-1)} className="h-6 w-6 rounded-full hover:bg-white/15">‹</button>
          <button type="button" aria-label="Next month" onClick={() => move(1)} className="h-6 w-6 rounded-full hover:bg-white/15">›</button>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px]">
        {LETTERS.map((l, i) => (
          <span key={i} className="font-bold text-white/50">{l}</span>
        ))}
        {cells.map((d) => {
          const iso = isoOfDate(d);
          const inMonth = d.getMonth() === shown.getMonth();
          const selected = state?.anchor === iso;
          const today = iso === todayIso;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => requestCalendarGoto(iso)}
              aria-label={iso}
              aria-pressed={selected}
              className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full font-semibold transition hover:bg-white/20 ${
                selected ? "bg-white text-brand-navy" : today ? "ring-1 ring-white/70" : ""
              } ${inMonth ? "" : "text-white/35"}`}
            >
              {d.getDate()}
              {busy.has(iso) && !selected && (
                <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#f472b6]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
