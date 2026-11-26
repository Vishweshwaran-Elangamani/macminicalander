import fs from "node:fs";

const file = "src/app.ts";
let source = fs.readFileSync(file, "utf8");

const importLine =
  "import { adminManagementRouter } from " +
  "\"./routes/admin-management.routes.js\";";

if (!source.includes(importLine)) {
  const position =
    source.indexOf("export const app");

  if (position === -1) {
    throw new Error(
      "Express app declaration was not found.",
    );
  }

  source =
    source.slice(0, position) +
    importLine +
    "\n\n" +
    source.slice(position);
}

const routePath =
  "\"/api/superadmin/admins\"";

if (!source.includes(routePath)) {
  const responsePosition =
    source.indexOf(
      "response.status(404).json",
    );

  if (responsePosition === -1) {
    throw new Error(
      "404 response was not found.",
    );
  }

  const mountPosition =
    source.lastIndexOf(
      "app.use(",
      responsePosition,
    );

  if (mountPosition === -1) {
    throw new Error(
      "404 middleware start was not found.",
    );
  }

  const mount =
    "app.use(\n" +
    "  \"/api/superadmin/admins\",\n" +
    "  adminManagementRouter,\n" +
    ");\n\n";

  source =
    source.slice(0, mountPosition) +
    mount +
    source.slice(mountPosition);
}

fs.writeFileSync(file, source, "utf8");

console.log(
  "Admin Management router registered.",
);
