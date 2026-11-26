const baseUrl = "http://127.0.0.1:29090";

const endpoints = [
  ["GET", "/api/health"],
  ["GET", "/api/setup/status"],
  ["GET", "/api/auth/session"],
  ["POST", "/api/auth/login"],
  ["POST", "/api/auth/logout"],
  ["POST", "/api/auth/change-password"],
  ["GET", "/api/profile/"],
  ["POST", "/api/profile/change-password"],
  ["GET", "/api/superadmin/admins"],
  ["GET", "/api/superadmin/audit-logs"],
  ["GET", "/api/superadmin/email/settings"],
  ["POST", "/api/superadmin/email/test"],
  ["GET", "/api/superadmin/system-control"],
  ["GET", "/api/superadmin/system-errors"],
  ["GET", "/api/admin/practices"],
  ["GET", "/api/admin/projects"],
  ["GET", "/api/admin/streams"],
  ["GET", "/api/admin/fabrics"],
  ["GET", "/api/admin/templates"],
  ["GET", "/api/admin/calendar-purposes"],
  ["GET", "/api/admin/fabric-vms/fabrics"],
  ["GET", "/api/admin/fabric-vms/approved-vms"],
  ["GET", "/api/admin/users"],
  ["GET", "/api/admin/completion/assignment-options"],
  ["GET", "/api/admin/completion/calendar-config"],
  ["GET", "/api/admin/completion/dashboard-occupancy"],
  ["GET", "/api/admin/full-calendar"],
  ["GET", "/api/admin/full-calendar/filters"],
  ["GET", "/api/admin/admin-team-calendar"],
  ["GET", "/api/admin/macmini-folders/roots"],
  ["GET", "/api/calendar-stream-options/"],
  ["GET", "/api/user/dashboard"],
  ["GET", "/api/user/options"],
  ["GET", "/api/user/calendar"],
  ["GET", "/api/user/bookings"],
  ["GET", "/api/user/range-time-availability"],
];

const results = [];

for (const [method, route] of endpoints) {
  try {
    const response = await fetch(
      `${baseUrl}${route}`,
      {
        method,
        headers: {
          "content-type": "application/json",
        },
        body:
          method === "GET"
            ? undefined
            : "{}",
      },
    );

    let detail = "";

    try {
      const payload = await response.json();

      detail =
        typeof payload?.detail === "string"
          ? payload.detail
          : "";
    } catch {
      detail = "";
    }

    const implemented =
      response.status !== 404 ||
      detail !== "Endpoint not found.";

    results.push({
      method,
      route,
      status: response.status,
      implemented,
      detail,
    });
  } catch (error) {
    results.push({
      method,
      route,
      status: 0,
      implemented: false,
      detail:
        error instanceof Error
          ? error.message
          : "Request failed",
    });
  }
}

const implemented = results.filter(
  result => result.implemented,
);

const missing = results.filter(
  result => !result.implemented,
);

console.log("\nIMPLEMENTED");
console.table(implemented);

console.log("\nMISSING");
console.table(missing);

console.log(
  `\nImplemented: ${implemented.length}/${results.length}`,
);

process.exitCode =
  missing.length === 0 ? 0 : 1;
