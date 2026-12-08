import { useEffect, useState, type ReactNode } from "react";

import type { AdminPage } from "../components/layout/AdminShell";
import { DateWheelCard } from "../components/admin/DateWheelCard";

type AdminDashboardPageProps = {
  onNavigate: (page: AdminPage) => void;
};

/* Small inline icons (no external icon package needed). */
const svg = (children: ReactNode) => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const ICONS = {
  practices: svg(
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5z" />
      <path d="m3 13 9 5 9-5" />
      <path d="m3 17.5 9 5 9-5" opacity=".5" />
    </>,
  ),
  users: svg(
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6M18.5 14.8c1.6.7 2.5 2.2 2.5 4.2" />
    </>,
  ),
  projects: svg(
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />,
  ),
  fabrics: svg(
    <>
      <rect x="3" y="4" width="18" height="6.5" rx="2" />
      <rect x="3" y="13.5" width="18" height="6.5" rx="2" />
      <path d="M7 7.25h.01M7 16.75h.01" />
    </>,
  ),
  bookings: svg(
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
    </>,
  ),
  vms: svg(
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>,
  ),
};

type Card = {
  key: string;
  title: string;
  subtitle: string;
  link: string;
  page: AdminPage;
  icon: ReactNode;
  tone: "violet" | "pink";
};

const CARDS: Card[] = [
  { key: "practices", title: "Total practices", subtitle: "Operational practices", link: "Manage practices", page: "practices", icon: ICONS.practices, tone: "violet" },
  { key: "users", title: "Total users", subtitle: "Workspace members", link: "Manage users", page: "users", icon: ICONS.users, tone: "pink" },
  { key: "projects", title: "Total projects", subtitle: "Projects across practices", link: "View projects", page: "projects", icon: ICONS.projects, tone: "pink" },
  { key: "fabrics", title: "Total fabrics", subtitle: "Configured environments", link: "Manage fabrics", page: "fabrics", icon: ICONS.fabrics, tone: "violet" },
  { key: "bookings", title: "Total bookings", subtitle: "Reservations this month", link: "View bookings", page: "bookings", icon: ICONS.bookings, tone: "violet" },
  { key: "vms", title: "Approved VMs", subtitle: "Approved virtual machines", link: "View VM inventory", page: "vm-inventory", icon: ICONS.vms, tone: "pink" },
];

const TONES = {
  violet: {
    bg: "linear-gradient(135deg, rgba(255,255,255,.95) 0%, rgba(233,226,255,.92) 55%, rgba(214,201,255,.9) 100%)",
    edge: "linear-gradient(135deg,#7c5cff,#b77cff)",
    tile: "#ece6ff",
    tileText: "#5b3fd9",
  },
  pink: {
    bg: "linear-gradient(135deg, rgba(255,255,255,.95) 0%, rgba(255,230,242,.92) 55%, rgba(255,205,228,.9) 100%)",
    edge: "linear-gradient(135deg,#ff6fb0,#ff9ad0)",
    tile: "#ffe3ef",
    tileText: "#d6297a",
  },
};

async function countOf(url: string, pick?: (data: Record<string, unknown>) => unknown[]) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) throw new Error(url);
  const data = (await response.json()) as Record<string, unknown>;
  if (pick) return pick(data).length;
  const list = Object.values(data).find(Array.isArray);
  return Array.isArray(list) ? list.length : 0;
}

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));

const DASH_CSS = `
@keyframes dash-rise { from { opacity: 0; transform: translateY(14px) scale(.98); } to { opacity: 1; transform: none; } }
.dash-card { animation: dash-rise .55s cubic-bezier(.2,.7,.2,1) both; }
.dash-card:hover { transform: translateY(-4px); }
@media (prefers-reduced-motion: reduce) { .dash-card { animation: none; } .dash-card:hover { transform: none; } }
@layer utilities {
html[data-theme="dark"] .dash-card { background-image: linear-gradient(135deg, rgba(30,34,56,.95), rgba(22,25,42,.95)) !important; border-color: #2a3050 !important; box-shadow: 0 18px 36px -22px rgba(0,0,0,.8) !important; }
html[data-theme="dark"] .dash-card .dash-num { color: #f1f2fb !important; }
html[data-theme="dark"] .dash-card .dash-title { color: #aeb4d2 !important; }
html[data-theme="dark"] .dash-card .dash-sub { color: #858bad !important; }
html[data-theme="dark"] .dash-card .dash-tile { background: rgba(124,92,255,.18) !important; }
}
`;

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    const now = new Date();
    const jobs: Array<[string, Promise<number>]> = [
      [
        "practices",
        countOf("/api/admin/practices", (d) =>
          ((d.practices as Array<{ status?: string; name?: string }>) || []).filter(
            (p) => p.status === "ACTIVE" && String(p.name || "").toUpperCase() !== "ADMIN",
          ),
        ),
      ],
      ["users", countOf("/api/admin/users")],
      ["projects", countOf("/api/admin/projects")],
      ["fabrics", countOf("/api/admin/fabric-vms/fabrics")],
      [
        "bookings",
        countOf(
          `/api/admin/full-calendar?year=${now.getFullYear()}&month=${now.getMonth() + 1}`,
          (d) =>
            ((d.bookings as Array<{ status?: string }>) || []).filter(
              (b) => !["REMOVED_OPEN", "CANCELLED", "REJECTED"].includes(String(b.status)),
            ),
        ),
      ],
      ["vms", countOf("/api/admin/fabric-vms/approved-vms")],
    ];
    jobs.forEach(([key, job]) => {
      job
        .then((n) => alive && setCounts((prev) => ({ ...prev, [key]: n })))
        .catch(() => alive && setCounts((prev) => ({ ...prev, [key]: -1 })));
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <style>{DASH_CSS}</style>

      <div className="grid items-start gap-6 lg:grid-cols-[26rem_1fr]">
        <DateWheelCard
          onOpenCalendar={(date) => {
            sessionStorage.setItem("fabric-control-calendar-focus-date", date);
            onNavigate("calendar");
          }}
        />

        <section className="grid gap-5 sm:grid-cols-2">
          {CARDS.map((card, index) => {
            const tone = TONES[card.tone];
            const value = counts[card.key];
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="dash-card group relative overflow-hidden rounded-3xl border p-5 text-left transition duration-300"
                style={{
                  backgroundImage: tone.bg,
                  borderColor: "rgba(255,255,255,.9)",
                  boxShadow: "0 22px 40px -26px rgba(76,48,190,.45), inset 0 1px 0 rgba(255,255,255,.9)",
                  animationDelay: `${index * 70}ms`,
                }}
              >
                <span
                  className="absolute inset-x-6 top-0 h-1 rounded-b-full opacity-90"
                  style={{ backgroundImage: tone.edge }}
                />
                <div className="flex items-start justify-between">
                  <span
                    className="dash-tile flex h-12 w-12 items-center justify-center rounded-2xl"
                    style={{ background: tone.tile, color: tone.tileText }}
                  >
                    {card.icon}
                  </span>
                  <span className="text-lg text-slate-400 transition group-hover:translate-x-0.5" aria-hidden="true">
                    ›
                  </span>
                </div>

                <p className="dash-title mt-4 text-sm font-bold text-brand-navy">{card.title}</p>
                <p className="dash-num mt-1 text-5xl font-extrabold leading-none tracking-tight text-brand-navy">
                  {value === undefined ? "··" : value < 0 ? "–" : pad(value)}
                </p>
                <p className="dash-sub mt-2 text-sm text-slate-500">{card.subtitle}</p>

                <p className="mt-4 text-sm font-bold" style={{ color: tone.tileText }}>
                  {card.link} <span aria-hidden="true">→</span>
                </p>
              </button>
            );
          })}
        </section>
      </div>
    </>
  );
}
