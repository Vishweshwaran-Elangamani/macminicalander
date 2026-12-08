/** Tiny shared state so the sidebar mini calendar and the Common Calendar page stay in sync. */
export type CalendarMode = "month" | "week" | "day";
export type CalendarState = { anchor: string; mode: CalendarMode; busy: string[] };
 
let last: CalendarState | null = null;
const stateListeners = new Set<(state: CalendarState) => void>();
const gotoListeners = new Set<(iso: string) => void>();
 
export function publishCalendarState(state: CalendarState) {
  last = state;
  stateListeners.forEach((listener) => listener(state));
}
 
export function subscribeCalendarState(listener: (state: CalendarState) => void) {
  stateListeners.add(listener);
  if (last) listener(last);
  return () => {
    stateListeners.delete(listener);
  };
}
 
export function requestCalendarGoto(iso: string) {
  gotoListeners.forEach((listener) => listener(iso));
}
 
export function onCalendarGoto(listener: (iso: string) => void) {
  gotoListeners.add(listener);
  return () => {
    gotoListeners.delete(listener);
  };
}
 
export function isoOfDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
 
export function dateOfIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}