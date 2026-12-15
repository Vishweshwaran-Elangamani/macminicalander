import { useEffect, useState } from "react";

import { UserShell, type UserPage } from "./components/layout/UserShell";
import { UserWorkspacePage } from "./pages/UserWorkspacePage";

import {
  SuperadminShell,
  type SuperadminPage,
} from "./components/layout/SuperadminShell";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { ApprovedVmsPage } from "./pages/ApprovedVmsPage";
import { AdminStreamsPage } from "./pages/AdminStreamsPage";
import { AdminCalendarPage } from "./pages/AdminCalendarPage";
import { CalendarConfigurationPage } from "./pages/CalendarConfigurationPage";
import { ConflictRequestsPage } from "./pages/ConflictRequestsPage";
import { TeamHierarchyPage } from "./pages/TeamHierarchyPage";
import { AdminReadOnlyPage } from "./pages/AdminReadOnlyPage";

import { AdminManagementWorkspace } from "./pages/AdminManagementWorkspace";
import { isAdminResourcePage } from "./utils/adminPages";
import { AdminShell, type AdminPage } from "./components/layout/AdminShell";
import { AdminManagementPage } from "./pages/AdminManagementPage";
import { SystemErrorsPage } from "./pages/SystemErrorsPage";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { VmExecutionLogsPage } from "./pages/VmExecutionLogsPage";
import { SystemControlPage } from "./pages/SystemControlPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { EmailConfigurationPage } from "./pages/EmailConfigurationPage";
import { LoginPage } from "./pages/LoginPage";
import { SuperadminSetup } from "./pages/SuperadminSetup";
import type { AuthUser, SessionResponse } from "./types/auth";

type SetupStatus = {
  setupRequired: boolean;
};

const SUPERADMIN_PAGES: SuperadminPage[] = [
  "dashboard",
  "admins",
  "email",
  "system-control",
  "audit",
  "errors",
  "profile",
];

const ADMIN_PAGES: AdminPage[] = [
  "dashboard",
  "practices",
  "users",
  "projects",
  "fabrics",
  "templates",
  "calendar",
  "bookings",
  "conflicts",
  "calendar-configuration",
  "vm-inventory",
  "logs",
  "profile",
];

const USER_PAGES: UserPage[] = [
  "dashboard",
  "calendar",
  "bookings",
  "conflicts",
  "team",
  "profile",
];

function restoredPage<Page extends string>(
  key: string,
  allowed: Page[],
  fallback: Page,
): Page {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(key);
  } catch {
    /* storage blocked: start on the default page */
  }
  return stored && allowed.includes(stored as Page)
    ? (stored as Page)
    : fallback;
}

function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* remembering the page is optional */
  }
}

function forget(...keys: string[]) {
  try {
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* nothing to clear */
  }
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />

        <p className="mt-4 font-semibold">Loading Fabric Control...</p>
      </div>
    </div>
  );
}

function DashboardContent({
  onNavigate,
}: {
  onNavigate: (page: SuperadminPage) => void;
}) {
  const cards: Array<{
    title: string;
    description: string;
    page: SuperadminPage;
    status: string;
  }> = [
    {
      title: "Admin Management",
      description:
        "Create, edit, disable, reactivate, delete, and reset Admin accounts.",
      page: "admins",
      status: "Available",
    },
    {
      title: "Email Configuration",
      description: "Manage SMTP sender configuration and test email delivery.",
      page: "email",
      status: "Available",
    },
    {
      title: "System Control",
      description:
        "The Fabric Controller remains OFF until the application is complete.",
      page: "system-control",
      status: "Controller OFF",
    },
    {
      title: "Admin Audit Logs",
      description: "Review every action performed by Superadmins and Admins.",
      page: "audit",
      status: "Available",
    },
  ];

  return (
    <>
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="font-bold text-amber-950">Fabric Controller is OFF</h2>

        <p className="mt-2 text-sm leading-6 text-amber-900">
          VM detection, Terraform monitoring, native macOS notifications,
          terminal warnings, enforcement, provisioning, and automatic deletion
          are disabled.
        </p>
      </section>

      <section className="mt-6 grid gap-5 sm:grid-cols-2">
        {cards.map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => onNavigate(card.page)}
            className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-slate-950">{card.title}</h2>

              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {card.status}
              </span>
            </div>

            <p className="mt-3 text-sm leading-6 text-slate-600">
              {card.description}
            </p>
          </button>
        ))}
      </section>
    </>
  );
}

function App() {
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);

  const [error, setError] = useState("");

  const [activePage, setActivePage] = useState<SuperadminPage>(() =>
    restoredPage(
      "fabric-control:superadmin-page",
      SUPERADMIN_PAGES,
      "dashboard",
    ),
  );

  const [activeAdminPage, setActiveAdminPage] = useState<AdminPage>(() =>
    restoredPage("fabric-control:admin-page", ADMIN_PAGES, "dashboard"),
  );

  const [activeUserPage, setActiveUserPage] = useState<UserPage>(() =>
    restoredPage("fabric-control:user-page", USER_PAGES, "dashboard"),
  );

  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    remember("fabric-control:superadmin-page", activePage);
  }, [activePage]);

  useEffect(() => {
    remember("fabric-control:admin-page", activeAdminPage);
  }, [activeAdminPage]);

  useEffect(() => {
    remember("fabric-control:user-page", activeUserPage);
  }, [activeUserPage]);

  async function refreshApplication() {
    setLoading(true);
    setError("");

    try {
      const setupResponse = await fetch("/api/setup/status", {
        credentials: "include",
      });

      if (!setupResponse.ok) {
        throw new Error(`Setup status failed: HTTP ${setupResponse.status}`);
      }

      const setup = (await setupResponse.json()) as SetupStatus;

      setSetupRequired(setup.setupRequired);

      if (setup.setupRequired) {
        setUser(null);
        return;
      }

      const sessionResponse = await fetch("/api/auth/session", {
        credentials: "include",
      });

      if (!sessionResponse.ok) {
        throw new Error(
          `Session request failed: HTTP ${sessionResponse.status}`,
        );
      }

      const session = (await sessionResponse.json()) as SessionResponse;

      setUser(session.authenticated ? session.user : null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load application.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshApplication();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
    // Run once on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function logout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      /* the server could not be reached: still sign out on this screen */
    }

    forget(
      "fabric-control:superadmin-page",
      "fabric-control:admin-page",
      "fabric-control:user-page",
    );
    setUser(null);
    setActivePage("dashboard");
    setActiveAdminPage("dashboard");
    setActiveUserPage("dashboard");
    setChangingPassword(false);
  }

  if (loading) {
    return <LoadingScreen />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-5">
        <section className="w-full max-w-lg rounded-xl bg-white p-6">
          <h1 className="text-xl font-bold text-red-800">
            Application unavailable
          </h1>

          <p className="mt-3 text-slate-700">{error}</p>

          <button
            type="button"
            onClick={refreshApplication}
            className="mt-5 rounded-lg bg-blue-700 px-5 py-3 font-bold text-white"
          >
            Retry
          </button>
        </section>
      </div>
    );
  }

  if (setupRequired) {
    return <SuperadminSetup onComplete={refreshApplication} />;
  }

  if (!user) {
    return <LoginPage onLogin={setUser} />;
  }

  if (user.mustChangePassword) {
    return (
      <ChangePasswordPage
        forced
        onCancel={() => undefined}
        onPasswordChanged={() => {
          setChangingPassword(false);
          setUser(null);
        }}
      />
    );
  }

  // Voluntary change: shown as a dialog over the page the user is on.
  const passwordDialog = changingPassword ? (
    <ChangePasswordPage
      onCancel={() => setChangingPassword(false)}
      onPasswordChanged={() => {
        setChangingPassword(false);
        setUser(null);
      }}
    />
  ) : null;

  if (user.role === "ADMIN") {
    const adminPageDetails: Record<
      AdminPage,
      {
        title: string;
        description: string;
      }
    > = {
      dashboard: {
        title: "Admin Dashboard",
        description:
          "Manage Practices, users, projects, Fabrics, approved templates, and reservations.",
      },
      practices: {
        title: "Practices",
        description: "Create and manage operational Practices.",
      },
      users: {
        title: "Users",
        description: "Create users and assign them to Practices.",
      },
      projects: {
        title: "Projects",
        description:
          "Internal compatibility page hidden from Admin navigation.",
      },
      fabrics: {
        title: "Fabrics",
        description: "Manage Fabric capacity and approved VM templates.",
      },
      templates: {
        title: "Approved VMs",
        description:
          "Manage exact VM names and their approved Mac Mini Terraform folders.",
      },
      calendar: {
        title: "Common Calendar",
        description:
          "View all booked dates, booked-by details, Practices, Streams, and selected VMs.",
      },
      "calendar-configuration": {
        title: "Calendar Configuration",
        description:
          "Configure booking duration, approval, conflict, reason, and display policies.",
      },
      bookings: {
        title: "Bookings",
        description: "Review active and upcoming reservations.",
      },
      conflicts: {
        title: "Conflict Requests",
        description: "Approve or reject conflicting booking requests.",
      },
      "vm-creation": { title: "VM Creation", description: "Live Terraform provisioning and command status for bookings." },
      "vm-inventory": {
        title: "VM Inventory",
        description: "Review registered and legacy VM records.",
      },
      logs: {
        title: "Operational Logs",
        description: "Review Admin operations and future controller events.",
      },
      profile: {
        title: "Profile",
        description: "Review account details and update the password.",
      },
    };

    const details = adminPageDetails[activeAdminPage];

    return (
      <>
        <AdminShell
          user={user}
          activePage={activeAdminPage}
          title={details.title}
          description={details.description}
          onNavigate={setActiveAdminPage}
          onLogout={logout}
        >
          {activeAdminPage === "dashboard" ? (
            <AdminDashboardPage onNavigate={setActiveAdminPage} />
          ) : activeAdminPage === "users" ? (
            <AdminUsersPage />
          ) : activeAdminPage === "templates" ? (
            <ApprovedVmsPage />
          ) : activeAdminPage === "fabrics" ? (
            <AdminStreamsPage />
          ) : activeAdminPage === "calendar" ? (
            <AdminCalendarPage key="admin-calendar" section="calendar" />
          ) : activeAdminPage === "bookings" ? (
            <AdminCalendarPage key="admin-bookings" section="bookings" />
          ) : activeAdminPage === "calendar-configuration" ? (
            <CalendarConfigurationPage />
          ) : activeAdminPage === "conflicts" ? (
            <ConflictRequestsPage user={user} admin />
          ) : activeAdminPage === "vm-creation" ? (
            <VmExecutionLogsPage />
          ) : activeAdminPage === "logs" ? (
            <VmExecutionLogsPage />
          ) : activeAdminPage === "vm-inventory" ? (
            <AdminReadOnlyPage kind="inventory" />
          ) : isAdminResourcePage(activeAdminPage) ? (
            <AdminManagementWorkspace
              page={activeAdminPage}
              onNavigate={setActiveAdminPage}
            />
          ) : activeAdminPage === "profile" ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-slate-950">
                {user.fullName}
              </h2>

              <p className="mt-2 text-slate-600">{user.email}</p>

              <p className="mt-2 text-sm font-bold text-blue-700">
                Practice: {user.practice}
              </p>

              <button
                type="button"
                onClick={() => setChangingPassword(true)}
                className="mt-6 rounded-lg bg-blue-700 px-5 py-3 font-bold text-white"
              >
                Change Password
              </button>
            </section>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <h2 className="text-xl font-bold text-slate-950">
                {details.title}
              </h2>

              <p className="mt-3 text-slate-600">
                The module foundation is ready for its management workflow.
              </p>
            </section>
          )}
        </AdminShell>
        {passwordDialog}
      </>
    );
  }

  if (user.role === "USER") {
    return (
      <>
        <UserShell
          user={user}
          activePage={activeUserPage}
          onNavigate={setActiveUserPage}
          onLogout={logout}
        >
          {activeUserPage === "vm-creation" ? (
            <VmExecutionLogsPage />
          ) : activeUserPage === "conflicts" ? (
            <ConflictRequestsPage user={user} />
          ) : activeUserPage === "team" ? (
            <TeamHierarchyPage />
          ) : (
            <UserWorkspacePage
              user={user}
              page={activeUserPage}
              onNavigate={setActiveUserPage}
              onChangePassword={() => setChangingPassword(true)}
            />
          )}
        </UserShell>
        {passwordDialog}
      </>
    );
  }

  if (user.role !== "SUPERADMIN") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-5">
        <section className="w-full max-w-lg rounded-xl bg-white p-8">
          <h1 className="text-xl font-bold text-slate-950">
            Unsupported account role
          </h1>

          <p className="mt-3 text-slate-600">
            This account does not have access to the requested Fabric Control
            workspace.
          </p>

          <button
            type="button"
            onClick={logout}
            className="mt-5 rounded-lg bg-blue-700 px-5 py-3 font-bold text-white"
          >
            Logout
          </button>
        </section>
      </div>
    );
  }

  const pageDetails: Record<
    SuperadminPage,
    {
      title: string;
      description: string;
    }
  > = {
    dashboard: {
      title: "Dashboard",
      description:
        "Manage the Fabric Control application without affecting current Mac Mini VM activity.",
    },
    admins: {
      title: "Admin Management",
      description:
        "Create and manage Admin accounts. Every Admin is assigned to the fixed ADMIN Practice.",
    },
    email: {
      title: "Email Configuration",
      description:
        "Manage application email delivery settings stored in the protected environment configuration.",
    },
    "system-control": {
      title: "System Control",
      description:
        "Controller activation remains unavailable until calendar, templates, and legacy VM classification are complete.",
    },
    audit: {
      title: "Admin Audit Logs",
      description: "Review complete Admin and Superadmin activity.",
    },
    errors: {
      title: "System Errors",
      description: "Review API, email, scheduler, and controller failures.",
    },
    profile: {
      title: "Profile",
      description: "Review the Superadmin profile and security settings.",
    },
  };

  const details = pageDetails[activePage];

  return (
    <>
      <SuperadminShell
        user={user}
        activePage={activePage}
        title={details.title}
        description={details.description}
        onNavigate={setActivePage}
        onLogout={logout}
      >
        {activePage === "dashboard" && (
          <DashboardContent onNavigate={setActivePage} />
        )}

        {activePage === "admins" && <AdminManagementPage />}

        {activePage === "email" && (
          <EmailConfigurationPage onBack={() => setActivePage("dashboard")} />
        )}

        {activePage === "system-control" && <SystemControlPage />}

        {activePage === "audit" && <AuditLogsPage />}

        {activePage === "errors" && <SystemErrorsPage />}

        {activePage === "profile" && (
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-950">
              {user.fullName}
            </h2>

            <p className="mt-2 text-slate-600">{user.email}</p>

            <p className="mt-1 text-sm font-semibold text-blue-700">
              Practice: {user.practice}
            </p>

            <button
              type="button"
              onClick={() => setChangingPassword(true)}
              className="mt-6 rounded-lg bg-blue-700 px-5 py-3 font-bold text-white hover:bg-blue-800"
            >
              Change Password
            </button>
          </section>
        )}
      </SuperadminShell>
      {passwordDialog}
    </>
  );
}

export default App;
