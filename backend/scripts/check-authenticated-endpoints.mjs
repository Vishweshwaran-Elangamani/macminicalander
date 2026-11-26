const baseUrl = "http://127.0.0.1:29090";

const email =
  process.env.MERN_SUPERADMIN_EMAIL;

const password =
  process.env.MERN_SUPERADMIN_PASSWORD;

if (!email || !password) {
  console.error(
    "Set MERN_SUPERADMIN_EMAIL and " +
      "MERN_SUPERADMIN_PASSWORD.",
  );

  process.exit(1);
}

const loginResponse = await fetch(
  `${baseUrl}/api/auth/login`,
  {
    method: "POST",

    headers: {
      "content-type":
        "application/json",
    },

    body: JSON.stringify({
      email,
      password,
    }),
  },
);

const loginPayload =
  await loginResponse.json();

if (!loginResponse.ok) {
  console.error(
    "Superadmin login failed:",
    loginPayload,
  );

  process.exit(1);
}

const setCookie =
  loginResponse.headers.get(
    "set-cookie",
  );

if (!setCookie) {
  console.error(
    "Login succeeded but no session cookie was returned.",
  );

  process.exit(1);
}

const cookie =
  setCookie.split(";")[0];

const endpoints = [
  [
    "GET",
    "/api/superadmin/admins?search=&status=ALL",
  ],
  [
    "GET",
    "/api/superadmin/email/settings",
  ],
  [
    "GET",
    "/api/superadmin/system-control",
  ],
  [
    "GET",
    "/api/superadmin/audit-logs?search=&result=ALL",
  ],
  [
    "GET",
    "/api/superadmin/system-errors?status=ALL",
  ],
  [
    "GET",
    "/api/admin/completion/dashboard-occupancy",
  ],
  [
    "GET",
    "/api/admin/practices",
  ],
  [
    "GET",
    "/api/admin/users",
  ],
  [
    "GET",
    "/api/admin/completion/assignment-options",
  ],
  [
    "GET",
    "/api/admin/templates",
  ],
  [
    "GET",
    "/api/admin/streams",
  ],
  [
    "GET",
    "/api/admin/fabric-vms/fabrics",
  ],
  [
    "GET",
    "/api/admin/fabric-vms/approved-vms",
  ],
  [
    "GET",
    "/api/admin/full-calendar?year=2026&month=11",
  ],
  [
    "GET",
    "/api/admin/full-calendar/filters",
  ],
  [
    "GET",
    "/api/admin/calendar-purposes",
  ],
  [
    "GET",
    "/api/admin/completion/calendar-config",
  ],
  [
    "GET",
    "/api/admin/macmini-folders/roots",
  ],
];

const results = [];

for (const [method, route] of endpoints) {
  try {
    const response = await fetch(
      `${baseUrl}${route}`,
      {
        method,

        headers: {
          cookie,
          accept:
            "application/json",
        },
      },
    );

    let payload = null;

    try {
      payload =
        await response.json();
    } catch {
      payload = null;
    }

    const detail =
      payload &&
      typeof payload.detail ===
        "string"
        ? payload.detail
        : "";

    results.push({
      method,
      route,
      status: response.status,

      working:
        response.status >= 200 &&
        response.status < 400,

      detail,
    });
  } catch (error) {
    results.push({
      method,
      route,
      status: 0,
      working: false,

      detail:
        error instanceof Error
          ? error.message
          : "Request failed",
    });
  }
}

console.log(
  "\nAUTHENTICATED ENDPOINT RESULTS",
);

console.table(results);

const failures =
  results.filter(
    result =>
      !result.working,
  );

console.log(
  `\nWorking: ${
    results.length -
    failures.length
  }/${results.length}`,
);

if (failures.length > 0) {
  console.log(
    "\nMISSING OR BROKEN",
  );

  console.table(failures);
}

process.exitCode =
  failures.length > 0 ? 1 : 0;
