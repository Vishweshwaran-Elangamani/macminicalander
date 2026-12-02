import {
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  LogOut,
  Menu,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { useState } from "react";
import type { AuthUser } from "../../types/auth";
export type UserPage = "dashboard" | "calendar" | "bookings" | "conflicts" | "team" | "profile";
type Props = {
  user: AuthUser;
  activePage: UserPage;
  onNavigate: (p: UserPage) => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
};
const nav = [
  { id: "dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
  { id: "calendar" as const, label: "Common Calendar", icon: CalendarDays },
  { id: "bookings" as const, label: "My Bookings", icon: ListChecks },
  { id: "conflicts" as const, label: "Conflict Requests", icon: MessagesSquare },
  { id: "team" as const, label: "My Team", icon: UsersRound },
  { id: "profile" as const, label: "Profile", icon: UserRound },
];
export function UserShell({
  user,
  activePage,
  onNavigate,
  onLogout,
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const sidebar = (
    <div className="flex h-full flex-col bg-slate-950 text-white">
      <div className="border-b border-slate-800 p-6">
        <b>Fabric Control</b>
        <p className="text-xs text-slate-400">User Workspace</p>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {nav.map((n) => {
          const I = n.icon;
          return (
            <button
              key={n.id}
              onClick={() => {
                onNavigate(n.id);
                setOpen(false);
              }}
              className={`flex w-full gap-3 rounded-xl px-3 py-3 font-semibold ${activePage === n.id ? "bg-blue-600" : "text-slate-300 hover:bg-slate-900"}`}
            >
              <I className="h-5 w-5" />
              {n.label}
            </button>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 p-4">
        <p className="truncate font-bold">{user.fullName}</p>
        <p className="truncate text-xs text-slate-400">{user.email}</p>
        <button
          onClick={onLogout}
          className="mt-3 flex w-full justify-center gap-2 rounded border border-slate-700 p-2"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen bg-slate-100">
      <aside className="fixed inset-y-0 left-0 hidden w-72 lg:block">
        {sidebar}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-black/60"
            onClick={() => setOpen(false)}
          />
          <aside className="relative h-full w-72">
            {sidebar}
            <button
              className="absolute right-3 top-3"
              onClick={() => setOpen(false)}
            >
              <X />
            </button>
          </aside>
        </div>
      )}
      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-5">
          <button className="lg:hidden" onClick={() => setOpen(true)}>
            <Menu />
          </button>
          <b>USER</b>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            CONTROLLER OFF
          </span>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
