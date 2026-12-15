import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";

import { environment } from "./config/environment.js";

import { authRouter } from "./routes/auth.routes.js";

import { healthRouter } from "./routes/health.routes.js";

import { setupRouter } from "./routes/setup.routes.js";

import { profileRouter } from "./routes/profile.routes.js";

import { auditRouter } from "./routes/audit.routes.js";

import { adminManagementRouter } from "./routes/admin-management.routes.js";

import { systemOperationsRouter } from "./routes/system-operations.routes.js";

import { organizationRouter } from "./routes/organization.routes.js";

import {
  userWorkspaceRouter,
  calendarStreamOptionsRouter,
} from "./routes/user-workspace.routes.js";

import {
  emailCompletionRouter,
  adminCompletionRouter,
} from "./routes/completion.routes.js";

import { adminVmRouter } from "./routes/admin-vm.routes.js";

import { adminUiCompatRouter } from "./routes/admin-ui-compat.routes.js";

import { sharedCalendarRouter } from "./routes/shared-calendar.routes.js";

import { userManagementCompatRouter } from "./routes/user-management-compat.routes.js";

import { finalAdminCompatRouter } from "./routes/final-admin-compat.routes.js";

import { adminCalendarFinalRouter } from "./routes/admin-calendar-final.routes.js";
import { calendarMutationsRouter } from "./routes/calendar-mutations.routes.js";
import { calendarConfigurationRouter } from "./routes/calendar-configuration.routes.js";
import { teamHierarchyRouter } from "./routes/team-hierarchy.routes.js";
import { conflictRequestRouter } from "./routes/conflict-request.routes.js";
import { vmExecutionLogRouter } from "./routes/vm-execution-log.routes.js";

export const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin: environment.FRONTEND_ORIGIN,

    credentials: true,
  }),
);

app.use(
  express.json({
    limit: "2mb",
  }),
);

app.use(
  express.urlencoded({
    extended: false,
  }),
);

app.use(cookieParser());

app.use(
  session({
    name: "fabric_control_mern_session",

    secret: environment.SESSION_SECRET,

    resave: false,
    saveUninitialized: false,

    store: MongoStore.create({
      mongoUrl: environment.MONGODB_URI,

      collectionName: "sessions",

      ttl: 24 * 60 * 60,
    }),

    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: environment.COOKIE_SECURE,

      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);

app.use("/api", healthRouter);
app.use("/api/vm-execution-logs", vmExecutionLogRouter);

app.use("/api/setup", setupRouter);

app.use("/api/auth", authRouter);

app.use("/api/profile", profileRouter);

app.use("/api/superadmin/audit-logs", auditRouter);

app.use("/api/superadmin/admins", adminManagementRouter);

app.use("/api/superadmin", systemOperationsRouter);

/*
 * USER and shared authenticated routes must be mounted before the broad
 * ADMIN routers mounted at "/api".
 *
 * The broad ADMIN routers use router-level requireAdmin middleware.
 * If they are mounted first, requests such as /api/user/dashboard enter
 * requireAdmin and return HTTP 403 before reaching userWorkspaceRouter.
 */
app.use(conflictRequestRouter);
app.use("/api/user", teamHierarchyRouter);
app.use("/api/user", userWorkspaceRouter);

app.use("/api/calendar-stream-options", calendarStreamOptionsRouter);

app.use("/api", calendarConfigurationRouter);
app.use("/api", calendarMutationsRouter);
app.use("/api", adminCalendarFinalRouter);

app.use("/api/admin", finalAdminCompatRouter);

app.use("/api/admin", userManagementCompatRouter);

app.use("/api/admin", sharedCalendarRouter);

app.use("/api/admin", adminUiCompatRouter);

app.use("/api/admin", organizationRouter);

app.use("/api/superadmin/email", emailCompletionRouter);

app.use("/api/admin", adminCompletionRouter);

app.use("/api/admin/fabric-vms", adminVmRouter);

app.use((_request, response) => {
  response.status(404).json({
    detail: "Endpoint not found.",
  });
});

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(error);

    if (typeof error === "object" && error !== null && "issues" in error) {
      response.status(422).json({
        detail: "Validation failed.",
        errors: (
          error as {
            issues: unknown;
          }
        ).issues,
      });

      return;
    }

    const message =
      error instanceof Error ? error.message : "Internal Server Error";

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      response.status(409).json({
        detail: "A record with the same unique value already exists.",
      });
      return;
    }

    response.status(500).json({
      detail:
        environment.NODE_ENV === "production"
          ? "Internal Server Error"
          : message,
    });
  },
);
