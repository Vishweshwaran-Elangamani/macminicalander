import {
  CalendarDays,
  FolderKanban,
  Layers3,
  Server,
  Users,
} from "lucide-react";

import type { AdminPage } from "../components/layout/AdminShell";
import { DateWheelCard } from "../components/admin/DateWheelCard";

type AdminDashboardPageProps = {
  onNavigate: (page: AdminPage) => void;
};

const modules = [
  {
    title: "Practices",
    description: "Create and manage operational Practices.",
    page: "practices" as const,
    icon: Layers3,
  },
  {
    title: "Users",
    description: "Create users and assign each user to a Practice.",
    page: "users" as const,
    icon: Users,
  },
  {
    title: "Projects",
    description: "Create projects and associate them with Practices.",
    page: "projects" as const,
    icon: FolderKanban,
  },
  {
    title: "Fabrics",
    description: "Configure Fabrics and approved VM capacity.",
    page: "fabrics" as const,
    icon: Server,
  },
  {
    title: "Bookings",
    description: "Review reservations and conflict requests.",
    page: "bookings" as const,
    icon: CalendarDays,
  },
];

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  return (
    <>
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="font-bold text-amber-950">Fabric Controller is OFF</h2>

        <p className="mt-2 text-sm leading-6 text-amber-900">
          Admin configuration is available, but VM monitoring, provisioning,
          restriction, notifications, terminal warnings, and automatic deletion
          remain disabled.
        </p>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[26rem_1fr]">
        <DateWheelCard
          onOpenCalendar={(date) => {
            sessionStorage.setItem("fabric-control-calendar-focus-date", date);

            onNavigate("calendar");
          }}
        />

        <section className="grid gap-5 sm:grid-cols-2">
          {modules.map((module) => {
            const Icon = module.icon;

            return (
              <button
                key={module.title}
                type="button"
                onClick={() => onNavigate(module.page)}
                className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-purple/40 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Icon className="h-6 w-6" />
                </div>

                <h2 className="mt-4 text-lg font-bold text-slate-950">
                  {module.title}
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {module.description}
                </p>
              </button>
            );
          })}
        </section>
      </div>
    </>
  );
}
