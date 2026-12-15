 
import { Fragment } from "react";
import { SidebarMiniCalendar } from "../admin/SidebarMiniCalendar";
import {
  CalendarDays,
  CircleHelp,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  UserRound,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import type { AuthUser } from "../../types/auth";
import {
  ConflictBanner,
  ConflictBell,
  useConflictNotifications,
} from "../ui/ConflictNotifications";
import {
  FirstLoginTour,
  tourSeen,
  type TourStep,
} from "../ui/FirstLoginTour";
import {
  ConsoleFrame,
  SidebarFooter,
  navButtonClass,
} from "./ConsoleFrame";
 
export type UserPage =
  | "dashboard"
  | "calendar"
  | "vm-creation"
  | "bookings"
  | "conflicts"
  | "team"
  | "profile";
 
type Props = {
  user: AuthUser;
  activePage: UserPage;
  onNavigate: (p: UserPage) => void;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
};
 
const tourSteps: TourStep[] = [
  {
    target: "dashboard",
    page: "dashboard",
    title: "Go to Stream",
    text: "Start here. Your Dashboard shows the Practices and Streams you can book. Pick the Stream you need.",
  },
  {
    target: "calendar",
    page: "calendar",
    title: "Choose a Time",
    text: "Open the Common Calendar to see what is already booked, then choose a date and time that is free.",
  },
  {
    target: "bookings",
    page: "bookings",
    title: "Confirm",
    text: "Check your details and press Confirm booking. You can see, edit or cancel it here in My Bookings.",
  },
];
 
const nav = [
  {
    id: "dashboard" as const,
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "calendar" as const,
    label: "Common Calendar",
    icon: CalendarDays,
  },
  {
    id: "bookings" as const,
    label: "My Bookings",
    icon: ListChecks,
  },
  {
    id: "vm-creation" as const,
    label: "VM Creation",
    icon: ListChecks,
  },
  {
    id: "conflicts" as const,
    label: "Conflict Requests",
    icon: MessagesSquare,
  },
  {
    id: "team" as const,
    label: "My Team",
    icon: UsersRound,
  },
  {
    id: "profile" as const,
    label: "Profile",
    icon: UserRound,
  },
];
 
export function UserShell({
  user,
  activePage,
  onNavigate,
  onLogout,
  children,
}: Props) {
  const [tour, setTour] = useState(() => !tourSeen(user.userId));
  const { notices, pending, markRead } = useConflictNotifications(user.userId);
 
  const current =
    nav.find((n) => n.id === activePage)?.label ?? "";
 
  return (
    <>
      <ConsoleFrame
        root="User"
        title={current}
        showHeading={false}
        headerRight={
          <div className="flex items-center gap-2">
            <ConflictBell
              notices={notices}
              onOpen={() => onNavigate("conflicts")}
              onMarkRead={markRead}
            />
            <button
              type="button"
              onClick={() => setTour(true)}
              className="flex items-center gap-2 rounded-xl bg-brand-purple px-4 py-2.5 text-sm font-bold text-white shadow-md"
            >
              <CircleHelp className="h-4 w-4" />
              Tour
            </button>
          </div>
        }
        sidebar={(close, collapsed) => (
          <div className="flex h-full flex-col">
            {!collapsed && (
              <p className="px-6 pt-4 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-white/50">
                User Workspace
              </p>
            )}
 
            <nav className="flex-1 space-y-1 px-3 py-3">
              {nav.map((n) => {
                const I = n.icon;
 
                return (
                  <Fragment key={n.id}>
                  <button
                    data-tour={n.id}
                    onClick={() => {
                      onNavigate(n.id);
                      close();
                    }}
                    title={collapsed ? n.label : undefined}
                    aria-label={n.label}
                    className={navButtonClass(
                      activePage === n.id,
                      collapsed
                    )}
                  >
                    <I className="h-5 w-5 shrink-0" />
                    {!collapsed && n.label}
                  </button>
                  {n.id === "calendar" && activePage === "calendar" && !collapsed && (
                    <SidebarMiniCalendar />
                  )}
                  </Fragment>
                );
              })}
            </nav>

            <SidebarFooter
              fullName={user.fullName}
              email={user.email}
              roleLabel="USER"
              collapsed={collapsed}
              onLogout={onLogout}
            />
          </div>
        )}
      >
        {activePage !== "conflicts" && (
          <ConflictBanner pending={pending} onOpen={() => onNavigate("conflicts")} />
        )}
        {children}
      </ConsoleFrame>
 
      <FirstLoginTour
        userId={user.userId}
        steps={tourSteps}
        open={tour}
        onClose={() => setTour(false)}
        onStep={(p) => onNavigate(p as UserPage)}
      />
    </>
  );
}
