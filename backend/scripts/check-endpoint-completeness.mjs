import fs from "node:fs";
import path from "node:path";

const requiredEndpoints = [
  "/api/setup/status",
  "/api/setup/superadmin",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/session",
  "/api/auth/change-password",
  "/api/superadmin/admins",
  "/api/superadmin/audit-logs",
  "/api/superadmin/email",
  "/api/superadmin/system-control",
  "/api/superadmin/system-errors",
  "/api/admin/practices",
  "/api/admin/projects",
  "/api/admin/streams",
  "/api/admin/fabrics",
  "/api/admin/templates",
  "/api/admin/calendar-purposes",
  "/api/admin/fabric-vms",
  "/api/admin/users",
  "/api/admin/completion",
  "/api/admin/full-calendar",
  "/api/admin/admin-team-calendar",
  "/api/admin/page-logs",
  "/api/admin/macmini-folders",
  "/api/calendar-stream-options",
  "/api/user/dashboard",
  "/api/user/options",
  "/api/user/calendar",
  "/api/user/bookings",
  "/api/user/range-time-availability",
];

function filesUnder(directory) {
  const files = [];

  for (const entry of fs.readdirSync(
    directory,
    { withFileTypes: true },
  )) {
    const fullPath = path.join(
      directory,
      entry.name,
    );

    if (entry.isDirectory()) {
      files.push(...filesUnder(fullPath));
    } else if (entry.name.endsWith(".ts")) {
      files.push(fullPath);
    }
  }

  return files;
}

const source = filesUnder("src")
  .map(file =>
    fs.readFileSync(file, "utf8"),
  )
  .join("\n");

const missing = requiredEndpoints.filter(
  endpoint => !source.includes(endpoint),
);

console.log(
  `Required endpoint groups: ${requiredEndpoints.length}`,
);

console.log(
  `Implemented endpoint groups: ${requiredEndpoints.length - missing.length}`,
);

if (missing.length > 0) {
  console.error("\nMissing endpoint groups:");

  for (const endpoint of missing) {
    console.error(`- ${endpoint}`);
  }

  process.exitCode = 1;
} else {
  console.log(
    "\nAll required endpoint groups are implemented.",
  );
}
