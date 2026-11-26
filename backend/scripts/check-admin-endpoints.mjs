const baseUrl =
  "http://127.0.0.1:29090";

const email =
  process.env.MERN_ADMIN_EMAIL;

const password =
  process.env.MERN_ADMIN_PASSWORD;

if (!email || !password) {
  console.error(
    "Admin credentials are required.",
  );

  process.exit(1);
}

const login = await fetch(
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

const loginBody =
  await login.json();

if (!login.ok) {
  console.error(
    "Admin login failed:",
    loginBody,
  );

  process.exit(1);
}

if (
  loginBody?.user?.role !== "ADMIN"
) {
  console.error(
    "Account is not an ADMIN:",
    loginBody?.user?.role,
  );

  process.exit(1);
}

const setCookie =
  login.headers.get("set-cookie");

if (!setCookie) {
  console.error(
    "No Admin session cookie returned.",
  );

  process.exit(1);
}

const cookie =
  setCookie.split(";")[0];

const routes = [
  "/api/admin/completion/dashboard-occupancy",
  "/api/admin/practices",
  "/api/admin/users",
  "/api/admin/completion/assignment-options",
  "/api/admin/templates",
  "/api/admin/streams",
  "/api/admin/fabric-vms/fabrics",
  "/api/admin/fabric-vms/approved-vms",
  "/api/admin/full-calendar?year=2026&month=11",
  "/api/admin/full-calendar/filters",
  "/api/admin/calendar-purposes",
  "/api/admin/completion/calendar-config",
  "/api/admin/macmini-folders/roots",
];

const results = [];

for (const route of routes) {
  try {
    const response = await fetch(
      `${baseUrl}${route}`,
      {
        headers: {
          cookie,
          accept:
            "application/json",
        },
      },
    );

    let body = null;

    try {
      body =
        await response.json();
    } catch {
      body = null;
    }

    results.push({
      route,
      status:
        response.status,

      working:
        response.status >= 200 &&
        response.status < 400,

      detail:
        typeof body?.detail ===
        "string"
          ? body.detail
          : "",
    });
  } catch (error) {
    results.push({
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

console.table(results);

const failures =
  results.filter(
    result => !result.working,
  );

console.log(
  `\nAdmin working: ${
    results.length -
    failures.length
  }/${results.length}`,
);

if (failures.length > 0) {
  console.log(
    "\nADMIN FAILURES",
  );

  console.table(failures);
}

process.exitCode =
  failures.length > 0 ? 1 : 0;
