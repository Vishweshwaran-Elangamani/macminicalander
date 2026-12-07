import { ChevronRight, ChevronsLeft, ChevronsRight, LogOut as LogOutIcon, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AppLogo } from "../ui/AppLogo";
import { ThemeToggle } from "../ui/ThemeToggle";

type Props = {
  root: string; // e.g. "Admin"
  title: string;
  description?: string;
  /** Set false when the page draws its own heading. */
  showHeading?: boolean;
  /** Sidebar content. Call close() after navigating on small screens. */
  sidebar: (close: () => void, collapsed: boolean) => ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
};

/** Shared page frame: full-width navy header, navy sidebar, lavender page. */
export function ConsoleFrame({ root, title, description, showHeading = true, sidebar, headerRight, children }: Props) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("fabric-sidebar-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const close = () => setOpen(false);
  function toggleCollapsed() {
    setCollapsed((v) => {
      try {
        localStorage.setItem("fabric-sidebar-collapsed", v ? "0" : "1");
      } catch {
        /* remembering the choice is optional */
      }
      return !v;
    });
  }
  return (
    <div className="console-root min-h-screen">
      <header className="console-header fixed inset-x-0 top-0 z-40 flex h-[72px] items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg border border-white/25 p-2 text-white hover:bg-white/10 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <AppLogo size="md" onDark />
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 text-sm text-white/70 md:flex">
            <span>{root}</span>
            <ChevronRight className="h-4 w-4" />
            <span className="font-semibold text-white">{title}</span>
          </div>
          <ThemeToggle />
          {headerRight}
        </div>
      </header>

      <aside
        className={`console-sidebar fixed bottom-0 left-0 top-[72px] z-30 hidden transition-[width] duration-200 lg:block ${collapsed ? "w-20" : "w-72"}`}
      >
        <div className="flex h-full flex-col">
          <div className={`flex items-center px-4 pt-4 ${collapsed ? "justify-center" : "justify-between"}`}>
            {!collapsed && (
              <span className="px-2 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-white/50">
                Navigation
              </span>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              aria-expanded={!collapsed}
              title={collapsed ? "Expand navigation" : "Collapse navigation"}
              className="rounded-lg border border-white/20 p-2 text-white hover:bg-white/10"
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            </button>
          </div>
          <div className="min-h-0 flex-1">{sidebar(() => {}, collapsed)}</div>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={close}
            className="absolute inset-0 bg-[rgba(15,10,60,.6)]"
          />
          <aside className="console-sidebar relative h-full w-72 shadow-2xl">
            <button
              type="button"
              onClick={close}
              className="absolute right-3 top-3 z-10 rounded-lg p-2 text-white/80 hover:bg-white/10"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar(close, false)}
          </aside>
        </div>
      )}

      <div className={`pt-[72px] transition-[padding] duration-200 ${collapsed ? "lg:pl-20" : "lg:pl-72"}`}>
        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            {showHeading && <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-brand-navy sm:text-[1.9rem]">
                {title}
              </h1>
              {description && (
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
                  {description}
                </p>
              )}
            </div>}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Sidebar pieces shared by the three roles. */
export function navButtonClass(selected: boolean, collapsed = false) {
  return [
    "flex w-full items-center rounded-xl py-3 text-left text-sm font-semibold transition",
    collapsed ? "justify-center px-0" : "gap-3 px-3.5",
    selected
      ? [
          "nav-active relative overflow-hidden bg-gradient-to-r from-[#4f35d6] via-[#8a3bd9] to-[#d6298a] font-bold text-white",
          "before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-full before:bg-white",
          collapsed ? "" : "after:ml-auto after:h-2 after:w-2 after:rounded-full after:bg-white",
        ].join(" ")
      : "text-white/80 hover:bg-white/10 hover:text-white",
  ].join(" ");
}

export function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "U"
  );
}

type FooterProps = {
  fullName: string;
  email: string;
  roleLabel: string;
  onLogout: () => Promise<void>;
  collapsed?: boolean;
};

/** User card and Logout at the bottom of every sidebar. */
export function SidebarFooter({ fullName, email, roleLabel, onLogout, collapsed = false }: FooterProps) {
  return (
    <div className="border-t border-white/10 p-4">
      <div className={`flex items-center rounded-xl bg-white/10 ${collapsed ? "justify-center p-2" : "gap-3 p-3"}`} title={collapsed ? `${fullName} (${roleLabel})` : undefined}>
        <div
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-purple to-brand-red text-sm font-bold text-white"
        >
          {initialsOf(fullName)}
        </div>
        <div className={`min-w-0 ${collapsed ? "hidden" : ""}`}>
          <p className="truncate text-sm font-bold text-white">{fullName}</p>
          <p className="truncate text-xs text-white/60">{email}</p>
          <p className="mt-1 text-[0.68rem] font-bold tracking-wider text-[#f06bc0]">{roleLabel}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onLogout}
        title="Logout"
        aria-label="Logout"
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
      >
        <LogOutIcon className="h-4 w-4" />
        {!collapsed && "Logout"}
      </button>
    </div>
  );
}
