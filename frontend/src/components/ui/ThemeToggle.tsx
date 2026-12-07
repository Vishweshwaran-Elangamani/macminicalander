import { useEffect, useLayoutEffect, useState } from "react";
import { notifyThemeChanged } from "../admin/streamColours";

const KEY = "mmz.theme";

function readTheme(): "light" | "dark" {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** Dark overrides. Scoped to html[data-theme="dark"] so light mode is untouched. */
const DARK_CSS = `
@keyframes nav-pop { from { opacity: .4; transform: translateX(-10px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes nav-sheen { 0% { background-position: 160% 0, 0 0; } 60%, 100% { background-position: -60% 0, 0 0; } }
@keyframes nav-pulse { 0% { box-shadow: 0 0 0 0 rgb(255 255 255 / 70%); } 70%, 100% { box-shadow: 0 0 0 7px rgb(255 255 255 / 0%); } }
@layer utilities {
.nav-active {
  background-image: radial-gradient(120px 70px at 100% 50%, rgb(255 150 215 / 95%) 0%, rgb(255 95 185 / 55%) 38%, transparent 75%),
    linear-gradient(90deg, #2a1d8f 0%, #5a35c9 58%, #a2308f 100%) !important;
  background-size: 100% 100%, 100% 100% !important;
  background-color: #3b2aa8 !important;
  color: #fff !important;
  box-shadow: 10px 6px 26px -10px rgb(255 95 185 / 85%), inset 0 1px 0 rgb(255 255 255 / 22%) !important;
  animation: nav-pop .4s cubic-bezier(.2,.8,.2,1) both;
}
.nav-active svg { filter: drop-shadow(0 0 5px rgb(255 255 255 / 55%)); }
.nav-active::before { background-image: none !important; background-color: #fff !important; box-shadow: 0 0 10px 1px rgb(255 255 255 / 80%); }
.nav-active::after { background-color: #fff !important; animation: nav-pulse 2s ease-out infinite; }
}
@media (prefers-reduced-motion: reduce) { .nav-active, .nav-active::after { animation: none !important; } }
@layer utilities {
html[data-theme="dark"] { color-scheme: dark; }
html[data-theme="dark"] body {
  background: #0b0d14 !important;
  color: #e6e8f5;
}
html[data-theme="dark"] .console-root { color: #e6e8f5; }
/* one calm navy for header + sidebar */
html[data-theme="dark"] .console-header {
  background: linear-gradient(90deg, #0b0d1e 0%, #11153a 100%) !important;
  box-shadow: 0 1px 0 rgb(255 255 255 / 6%) !important;
}
html[data-theme="dark"] .console-sidebar {
  background: #0e111c !important;
  border-right: 1px solid #1c2130 !important;
}
/* surfaces */
html[data-theme="dark"] .bg-white,
html[data-theme="dark"] [class~="!bg-white"],
html[data-theme="dark"] [style*="background-color: rgb(255, 255, 255)"] { background-color: #12151f !important; }
html[data-theme="dark"] .bg-slate-50,
html[data-theme="dark"] .bg-slate-100,
html[data-theme="dark"] .bg-gray-50,
html[data-theme="dark"] .bg-gray-100,
html[data-theme="dark"] .bg-blue-50,
html[data-theme="dark"] [class*="bg-[#f"],
html[data-theme="dark"] [class*="bg-[#e"],
html[data-theme="dark"] [style*="background-color: rgb(246, 247, 251)"],
html[data-theme="dark"] [style*="background-color: rgb(247, 247, 250)"] { background-color: #181c29 !important; }
html[data-theme="dark"] [style*="background-color: rgb(244, 246, 255)"] { background-color: #171d36 !important; }
html[data-theme="dark"] [style*="background-color: rgb(255, 246, 247)"],
html[data-theme="dark"] [class*="bg-[#fffafa]"] { background-color: #1a1520 !important; }
html[data-theme="dark"] [style*="repeating-linear-gradient"] {
  background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 39px, #1f2433 39px, #1f2433 40px) !important;
}
/* dashboard date wheel: its card uses a gradient background */
html[data-theme="dark"] section[aria-label="Calendar blocks by day"] {
  background-image: linear-gradient(180deg, #151929 0%, #10131f 100%) !important;
  border-color: #242938 !important;
  box-shadow: 0 24px 50px -30px rgb(0 0 0 / 80%) !important;
}
html[data-theme="dark"] section[aria-label="Calendar blocks by day"] [class*="bg-white"][class*="opacity"] { background-color: #10131f !important; }
/* dimmed (past) cells: keep content readable instead of muddy */
html[data-theme="dark"] [class*="opacity-7"] { opacity: 0.6 !important; }
/* text */
html[data-theme="dark"] .text-slate-950,
html[data-theme="dark"] .text-slate-900,
html[data-theme="dark"] .text-slate-800,
html[data-theme="dark"] .text-gray-900,
html[data-theme="dark"] .text-gray-800,
html[data-theme="dark"] .text-brand-navy,
html[data-theme="dark"] .text-blue-900,
html[data-theme="dark"] .text-blue-800,
html[data-theme="dark"] .text-blue-700 { color: #e6e8f5 !important; }
html[data-theme="dark"] .text-slate-700,
html[data-theme="dark"] .text-slate-600,
html[data-theme="dark"] .text-gray-700,
html[data-theme="dark"] .text-gray-600 { color: #aeb4d2 !important; }
html[data-theme="dark"] .text-slate-500,
html[data-theme="dark"] .text-slate-400,
html[data-theme="dark"] .text-gray-500,
html[data-theme="dark"] .text-gray-400 { color: #858bad !important; }
/* status colours: soft dark tints instead of bright light boxes */
html[data-theme="dark"] .bg-rose-50, html[data-theme="dark"] .bg-rose-100 { background-color: #3a1a27 !important; }
html[data-theme="dark"] .bg-emerald-50, html[data-theme="dark"] .bg-emerald-100 { background-color: #123327 !important; }
html[data-theme="dark"] .bg-amber-50, html[data-theme="dark"] .bg-amber-100, html[data-theme="dark"] .bg-yellow-50, html[data-theme="dark"] .bg-yellow-100 { background-color: #3b2d12 !important; }
html[data-theme="dark"] .bg-red-50, html[data-theme="dark"] .bg-red-100 { background-color: #3a1a1f !important; }
html[data-theme="dark"] .bg-green-50, html[data-theme="dark"] .bg-green-100 { background-color: #123327 !important; }
html[data-theme="dark"] .text-rose-700, html[data-theme="dark"] .text-rose-600, html[data-theme="dark"] .text-red-700, html[data-theme="dark"] .text-red-600 { color: #fda4af !important; }
html[data-theme="dark"] .text-emerald-700, html[data-theme="dark"] .text-emerald-600, html[data-theme="dark"] .text-green-700, html[data-theme="dark"] .text-green-600 { color: #6ee7b7 !important; }
html[data-theme="dark"] .text-amber-800, html[data-theme="dark"] .text-amber-700, html[data-theme="dark"] .text-yellow-800, html[data-theme="dark"] .text-yellow-700 { color: #fcd34d !important; }
html[data-theme="dark"] [class*="ring-rose-"], html[data-theme="dark"] [class*="ring-emerald-"], html[data-theme="dark"] [class*="ring-amber-"] { --tw-ring-color: transparent !important; }
html[data-theme="dark"] [class*="border-rose-"], html[data-theme="dark"] [class*="border-amber-"], html[data-theme="dark"] [class*="border-red-"] { border-color: #4a2a35 !important; }
/* chips on cards stay dark-tinted */
html[data-theme="dark"] [class^="bg-white/"], html[data-theme="dark"] [class*=" bg-white/"] { background-color: rgb(255 255 255 / 10%) !important; }
/* keep light text on dark/brand buttons */
html[data-theme="dark"] .bg-brand-navy,
html[data-theme="dark"] .bg-blue-700,
html[data-theme="dark"] .bg-blue-800,
html[data-theme="dark"] .bg-brand-purple { color: #fff !important; }
html[data-theme="dark"] .bg-brand-navy { background-color: #4b3fd6 !important; }
/* borders */
html[data-theme="dark"] [class*="border-slate-"],
html[data-theme="dark"] [class*="border-gray-"],
html[data-theme="dark"] [class*="border-[#"],
html[data-theme="dark"] [class*="border-white"],
html[data-theme="dark"] .border,
html[data-theme="dark"] .divide-y > * { border-color: #242938 !important; }
html[data-theme="dark"] [style*="border: 1px solid rgb(232, 234, 242)"] { border-color: #242938 !important; }
/* form controls */
html[data-theme="dark"] input:not([type="checkbox"]):not([type="radio"]),
html[data-theme="dark"] select,
html[data-theme="dark"] textarea {
  background-color: #181c29 !important;
  color: #e6e8f5 !important;
  border-color: #2d3345 !important;
}
html[data-theme="dark"] input::placeholder,
html[data-theme="dark"] textarea::placeholder { color: #767d9f !important; }
html[data-theme="dark"] [class*="hover:bg-slate-"]:hover,
html[data-theme="dark"] [class*="hover:bg-gray-"]:hover,
html[data-theme="dark"] [class*="hover:bg-[#"]:hover { background-color: #1d2231 !important; }
html[data-theme="dark"] .shadow-sm, html[data-theme="dark"] .shadow-md { box-shadow: 0 8px 24px -14px rgb(0 0 0 / 70%) !important; }
html[data-theme="dark"] .bg-white.rounded-xl, html[data-theme="dark"] .bg-white.rounded-2xl, html[data-theme="dark"] .bg-white.rounded-3xl {
  border-color: #242938 !important; box-shadow: 0 10px 28px -14px rgb(0 0 0 / 70%) !important;
}
html[data-theme="dark"] [class*="fixed"][class*="inset-0"][class*="bg-black"] { background-color: rgb(4 5 16 / 72%) !important; }
html[data-theme="dark"] table thead, html[data-theme="dark"] thead th { background-color: #181c29 !important; }
html[data-theme="dark"] ::-webkit-scrollbar-thumb { background: #343a63; border-radius: 8px; }
}
`;

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">(readTheme);

  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    notifyThemeChanged();
  }, [theme]);

  useEffect(() => {
    return () => document.documentElement.removeAttribute("data-theme");
  }, []);

  const dark = theme === "dark";
  const toggle = () => {
    const next = dark ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <style>{DARK_CSS}</style>
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        title={dark ? "Light mode" : "Dark mode"}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
      >
        {dark ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        )}
      </button>
    </>
  );
}
