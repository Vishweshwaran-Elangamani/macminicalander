import { useEffect, useSyncExternalStore } from "react";
 
/**
 * One unique colour per stream (fabric), shared by the dashboard wheel,
 * Common Calendar, Users and My Bookings.
 *
 * - A palette of 40 well-spread hues (golden-angle spacing) is generated.
 * - Streams are given colours by their position in the alphabetical list of
 *   ALL streams (loaded once from /api/admin/streams), so no two streams share
 *   a colour and every page / browser agrees.
 * - Until that list is loaded, a stream gets the next free colour, remembered
 *   in the browser so it never changes between pages.
 */
 
const SLOTS = 40;
const STORAGE_KEY = "mmz.streamColours.v1";
 
type Swatch = {
  dot: string;
  bg: string;
  border: string;
  text: string;
  cardBg: string;
  cardText: string;
  accent: string;
  from: string;
  to: string;
};
 
function hueOf(i: number) {
  return Math.round((i * 137.508 + 250) % 360);
}
 
function swatch(i: number): Swatch {
  const h = hueOf(i);
  const l = [48, 40, 55][i % 3];
  return {
    dot: `hsl(${h} 72% ${l}%)`,
    bg: `hsl(${h} 90% 94%)`,
    border: `hsl(${h} 70% 82%)`,
    text: `hsl(${h} 65% 26%)`,
    cardBg: `hsl(${h} 90% 90%)`,
    cardText: `hsl(${h} 65% 24%)`,
    accent: `hsl(${h} 72% ${l}%)`,
    from: `hsl(${h} 72% 36%)`,
    to: `hsl(${(h + 28) % 360} 80% 56%)`,
  };
}
 
const PALETTE: Swatch[] = Array.from({ length: SLOTS }, (_, i) => swatch(i));
 
const ADMIN = { dot: "#1e3a8a", bg: "#dbeafe", border: "#bfdbfe", text: "#1e3a8a" };
const ADMIN_GRADIENT: [string, string] = ["#1e1b6b", "#3b82f6"];
const ADMIN_CARD = { bg: "#d6e4ff", text: "#1e3a8a", accent: "#2563eb" };
 
function isDark() {
  try {
    return document.documentElement.getAttribute("data-theme") === "dark";
  } catch {
    return false;
  }
}
 
/** Called by the theme switch so colours re-render. */
export function notifyThemeChanged() {
  emit();
}
 
let assigned: Record<string, number> = {};
let version = 0;
const listeners = new Set<() => void>();
 
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  if (saved && typeof saved === "object") assigned = saved;
} catch {
  /* storage unavailable */
}
 
function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(assigned));
  } catch {
    /* ignore */
  }
}
 
function emit() {
  version += 1;
  listeners.forEach((fn) => fn());
}
 
function hashOf(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}
 
function streamIndex(name: string) {
  if (name in assigned) return assigned[name];
  const used = new Set(Object.values(assigned));
  let idx = hashOf(name) % SLOTS;
  for (let step = 0; step < SLOTS && used.has(idx); step += 1) idx = (idx + 1) % SLOTS;
  assigned[name] = idx; // uniqueness holds until all 40 slots are used
  persist();
  return idx;
}
 
/** Give every known stream its own colour, in alphabetical order. */
export function registerStreams(names: string[]) {
  const list = Array.from(new Set(names.filter((n) => n && n !== "All Streams"))).sort((a, b) =>
    a.localeCompare(b),
  );
  if (list.length === 0) return;
  const next: Record<string, number> = {};
  list.forEach((name, i) => {
    next[name] = i % SLOTS;
  });
  const same =
    Object.keys(next).length === Object.keys(assigned).length &&
    Object.keys(next).every((k) => assigned[k] === next[k]);
  if (same) return;
  assigned = next;
  persist();
  emit();
}
 
let fetchedOnce = false;
/** Re-renders the caller when stream colours change; loads the stream list once. */
export function useStreamColours() {
  useEffect(() => {
    if (fetchedOnce) return;
    fetchedOnce = true;
    fetch("/api/admin/streams", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const names = (data?.streams ?? []).map((s: { name?: string }) => s.name ?? "");
        registerStreams(names);
      })
      .catch(() => undefined);
  }, []);
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => version,
  );
}
 
export function streamColour(stream: string) {
  if (stream === "All Streams")
    return isDark() ? { dot: "#60a5fa", bg: "#172554", border: "#1e3a8a", text: "#bfdbfe" } : ADMIN;
  const s = PALETTE[streamIndex(stream)];
  if (isDark()) {
    const h = hueOf(streamIndex(stream));
    return {
      dot: s.dot,
      bg: `hsl(${h} 40% 20%)`,
      border: `hsl(${h} 35% 32%)`,
      text: `hsl(${h} 80% 86%)`,
    };
  }
  return { dot: s.dot, bg: s.bg, border: s.border, text: s.text };
}
 
export function streamGradient(stream: string) {
  const [from, to] =
    stream === "All Streams"
      ? ADMIN_GRADIENT
      : [PALETTE[streamIndex(stream)].from, PALETTE[streamIndex(stream)].to];
  return {
    background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`,
    shadow: `0 10px 20px -10px ${from}`,
    from,
    to,
  };
}
 
/** Soft solid card colours (with dark text) used by the calendar grids. */
export function streamCard(stream: string) {
  if (stream === "All Streams")
    return isDark() ? { bg: "#172554", text: "#bfdbfe", accent: "#60a5fa" } : ADMIN_CARD;
  const s = PALETTE[streamIndex(stream)];
  if (isDark()) {
    const h = hueOf(streamIndex(stream));
    return {
      bg: `hsl(${h} 38% 21%)`,
      text: `hsl(${h} 85% 88%)`,
      accent: `hsl(${h} 80% 62%)`,
    };
  }
  return { bg: s.cardBg, text: s.cardText, accent: s.accent };
}
 
/** Kept for older imports. */
export const STREAM_COLOURS = PALETTE.map((s) => ({
  dot: s.dot,
  bg: s.bg,
  border: s.border,
  text: s.text,
}));
 