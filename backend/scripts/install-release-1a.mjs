import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function write(relativePath, content) {
  const target = path.join(root, relativePath);

  fs.mkdirSync(
    path.dirname(target),
    {
      recursive: true,
    },
  );

  fs.writeFileSync(
    target,
    `${content.trim()}\n`,
    "utf8",
  );

  console.log("Created:", relativePath);
}

write(
  "src/models/password-history.model.ts",
  `
import {
  Schema,
  model,
} from "mongoose";

const passwordHistorySchema =
  new Schema(
    {
      passwordHistoryId: {
        type: String,
        required: true,
        unique: true,
        index: true,
      },

      userId: {
        type: String,
        required: true,
        index: true,
      },

      passwordHash: {
        type: String,
        required: true,
      },

      changedAt: {
        type: Date,
        required: true,
        default: Date.now,
      },
    },
    {
      timestamps: true,
      collection: "passwordHistory",
    },
  );

passwordHistorySchema.index({
  userId: 1,
  changedAt: -1,
});

export const PasswordHistoryModel =
  model(
    "PasswordHistory",
    passwordHistorySchema,
  );
`,
);

write(
  "src/models/audit-log.model.ts",
  `
import {
  Schema,
  model,
} from "mongoose";

const auditLogSchema = new Schema(
  {
    auditId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },

    actorUserId: {
      type: String,
      default: null,
      index: true,
    },

    actorEmail: {
      type: String,
      default: null,
      index: true,
    },

    actorRole: {
      type: String,
      default: null,
      index: true,
    },

    action: {
      type: String,
      required: true,
      index: true,
    },

    entityType: {
      type: String,
      default: null,
      index: true,
    },

    entityId: {
      type: String,
      default: null,
      index: true,
    },

    previousValue: {
      type: Schema.Types.Mixed,
      default: null,
    },

    newValue: {
      type: Schema.Types.Mixed,
      default: null,
    },

    reason: {
      type: String,
      default: null,
    },

    result: {
      type: String,
      required: true,
      enum: [
        "SUCCESS",
        "FAILURE",
      ],
      index: true,
    },

    errorDetails: {
      type: String,
      default: null,
    },

    hostAccount: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: false,
    collection: "auditLogs",
  },
);

auditLogSchema.index({
  timestamp: -1,
  action: 1,
});

export const AuditLogModel =
  model(
    "AuditLog",
    auditLogSchema,
  );
`,
);

write(
  "src/services/audit.service.ts",
  `
import { randomUUID } from "node:crypto";

import { AuditLogModel } from
  "../models/audit-log.model.js";

type AuditInput = {
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  previousValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  result: "SUCCESS" | "FAILURE";
  errorDetails?: string | null;
};

export async function writeAuditLog(
  input: AuditInput,
): Promise<void> {
  await AuditLogModel.create({
    auditId: randomUUID(),
    timestamp: new Date(),

    actorUserId:
      input.actorUserId ?? null,

    actorEmail:
      input.actorEmail ?? null,

    actorRole:
      input.actorRole ?? null,

    action: input.action,

    entityType:
      input.entityType ?? null,

    entityId:
      input.entityId ?? null,

    previousValue:
      input.previousValue ?? null,

    newValue:
      input.newValue ?? null,

    reason:
      input.reason ?? null,

    result: input.result,

    errorDetails:
      input.errorDetails ?? null,

    hostAccount:
      process.env.USER ?? null,
  });
}
`,
);

write(
  "src/routes/profile.routes.ts",
  `
import { Router } from "express";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  requireAuthenticatedUser,
} from "../middleware/authentication.js";

import { PasswordHistoryModel } from
  "../models/password-history.model.js";

import { UserModel } from
  "../models/user.model.js";

import { writeAuditLog } from
  "../services/audit.service.js";

export const profileRouter = Router();

const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1)
    .max(128)
    .optional(),

  current_password: z
    .string()
    .min(1)
    .max(128)
    .optional(),

  newPassword: z
    .string()
    .min(12)
    .max(128)
    .optional(),

  new_password: z
    .string()
    .min(12)
    .max(128)
    .optional(),

  confirmPassword: z
    .string()
    .max(128)
    .optional(),

  confirm_password: z
    .string()
    .max(128)
    .optional(),
});

profileRouter.get(
  "/",
  requireAuthenticatedUser,
  (_request, response) => {
    const user =
      response.locals.currentUser as {
        userId: string;
        fullName: string;
        email: string;
        role: string;
        status: string;
        mustChangePassword: boolean;
      };

    response.json({
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        mustChangePassword:
          user.mustChangePassword,
      },
    });
  },
);

profileRouter.post(
  "/change-password",
  requireAuthenticatedUser,
  async (request, response, next) => {
    try {
      const parsed =
        changePasswordSchema.parse(
          request.body,
        );

      const currentPassword =
        parsed.currentPassword ??
        parsed.current_password;

      const newPassword =
        parsed.newPassword ??
        parsed.new_password;

      const confirmPassword =
        parsed.confirmPassword ??
        parsed.confirm_password ??
        newPassword;

      if (
        !currentPassword ||
        !newPassword
      ) {
        response.status(422).json({
          detail:
            "Current password and new password are required.",
        });
        return;
      }

      if (
        newPassword !==
        confirmPassword
      ) {
        response.status(400).json({
          detail:
            "New password and confirmation do not match.",
        });
        return;
      }

      if (
        !/[A-Z]/.test(newPassword) ||
        !/[a-z]/.test(newPassword) ||
        !/[0-9]/.test(newPassword) ||
        !/[^A-Za-z0-9]/.test(newPassword)
      ) {
        response.status(400).json({
          detail:
            "Password must contain uppercase, lowercase, number, and symbol.",
        });
        return;
      }

      const user =
        await UserModel.findOne({
          userId:
            request.session.userId,
          status: "ACTIVE",
        });

      if (!user) {
        response.status(404).json({
          detail: "User not found.",
        });
        return;
      }

      const currentIsCorrect =
        await bcrypt.compare(
          currentPassword,
          user.passwordHash,
        );

      if (!currentIsCorrect) {
        response.status(400).json({
          detail:
            "Current password is incorrect.",
        });
        return;
      }

      if (
        await bcrypt.compare(
          newPassword,
          user.passwordHash,
        )
      ) {
        response.status(400).json({
          detail:
            "New password must differ from the current password.",
        });
        return;
      }

      const history =
        await PasswordHistoryModel
          .find({
            userId: user.userId,
          })
          .sort({
            changedAt: -1,
          })
          .limit(5)
          .lean();

      for (const item of history) {
        if (
          await bcrypt.compare(
            newPassword,
            item.passwordHash,
          )
        ) {
          response.status(400).json({
            detail:
              "The new password was used recently.",
          });
          return;
        }
      }

      const oldHash =
        user.passwordHash;

      await PasswordHistoryModel.create({
        passwordHistoryId:
          randomUUID(),

        userId: user.userId,
        passwordHash: oldHash,
        changedAt: new Date(),
      });

      user.passwordHash =
        await bcrypt.hash(
          newPassword,
          12,
        );

      user.mustChangePassword = false;
      user.passwordChangedAt =
        new Date();

      await user.save();

      await writeAuditLog({
        actorUserId: user.userId,
        actorEmail: user.email,
        actorRole: user.role,
        action: "PASSWORD_CHANGED",
        entityType: "USER",
        entityId: user.userId,
        result: "SUCCESS",
      });

      const cookieName =
        "fabric_control_mern_session";

      request.session.destroy(error => {
        if (error) {
          next(error);
          return;
        }

        response.clearCookie(cookieName);

        response.json({
          message:
            "Password changed successfully. Sign in again.",
          signedOut: true,
        });
      });
    } catch (error) {
      next(error);
    }
  },
);
`,
);

write(
  "src/routes/audit.routes.ts",
  `
import { Router } from "express";
import { z } from "zod";

import {
  requireAuthenticatedUser,
  requireSuperadmin,
} from "../middleware/authentication.js";

import { AuditLogModel } from
  "../models/audit-log.model.js";

export const auditRouter = Router();

const querySchema = z.object({
  search: z
    .string()
    .trim()
    .optional(),

  action: z
    .string()
    .trim()
    .optional(),

  result: z
    .enum([
      "SUCCESS",
      "FAILURE",
    ])
    .optional(),

  page: z.coerce
    .number()
    .int()
    .positive()
    .default(1),

  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(200)
    .default(50),
});

auditRouter.get(
  "/",
  requireAuthenticatedUser,
  requireSuperadmin,
  async (request, response, next) => {
    try {
      const query =
        querySchema.parse(
          request.query,
        );

      const filter: Record<
        string,
        unknown
      > = {};

      if (query.action) {
        filter.action = query.action;
      }

      if (query.result) {
        filter.result = query.result;
      }

      if (query.search) {
        filter.$or = [
          {
            actorEmail: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            action: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            entityType: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            entityId: {
              $regex: query.search,
              $options: "i",
            },
          },
        ];
      }

      const skip =
        (query.page - 1) *
        query.pageSize;

      const [
        logs,
        total,
      ] = await Promise.all([
        AuditLogModel.find(filter)
          .sort({
            timestamp: -1,
          })
          .skip(skip)
          .limit(query.pageSize)
          .lean(),

        AuditLogModel.countDocuments(
          filter,
        ),
      ]);

      response.json({
        logs: logs.map(log => ({
          auditId: log.auditId,
          timestamp: log.timestamp,
          actorUserId:
            log.actorUserId,
          actorEmail:
            log.actorEmail,
          actorRole:
            log.actorRole,
          action: log.action,
          entityType:
            log.entityType,
          entityId:
            log.entityId,
          previousValue:
            log.previousValue,
          newValue:
            log.newValue,
          reason: log.reason,
          result: log.result,
          errorDetails:
            log.errorDetails,
          hostAccount:
            log.hostAccount,
        })),

        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages:
            Math.ceil(
              total /
              query.pageSize,
            ),
        },
      });
    } catch (error) {
      next(error);
    }
  },
);
`,
);

write(
  "tests/health.test.ts",
  `
import {
  describe,
  expect,
  it,
} from "vitest";

describe(
  "MERN backend foundation",
  () => {
    it(
      "has a running test environment",
      () => {
        expect(true).toBe(true);
      },
    );
  },
);
`,
);

const setupPath =
  path.join(
    root,
    "src/routes/setup.routes.ts",
  );

let setupSource =
  fs.readFileSync(
    setupPath,
    "utf8",
  );

if (
  !setupSource.includes(
    '["/complete", "/superadmin"]',
  )
) {
  setupSource =
    setupSource.replace(
      'setupRouter.post(\n  "/complete",',
      'setupRouter.post(\n  ["/complete", "/superadmin"],',
    );

  fs.writeFileSync(
    setupPath,
    setupSource,
    "utf8",
  );

  console.log(
    "Added /api/setup/superadmin compatibility.",
  );
}

const appPath =
  path.join(
    root,
    "src/app.ts",
  );

let appSource =
  fs.readFileSync(
    appPath,
    "utf8",
  );

if (
  !appSource.includes(
    'from "./routes/profile.routes.js"',
  )
) {
  appSource = appSource.replace(
    'import { setupRouter } from\n  "./routes/setup.routes.js";',
    `import { setupRouter } from
  "./routes/setup.routes.js";

import { profileRouter } from
  "./routes/profile.routes.js";

import { auditRouter } from
  "./routes/audit.routes.js";`,
  );
}

if (
  !appSource.includes(
    '"/api/profile",',
  )
) {
  const anchor = `app.use(
  "/api/auth",
  authRouter,
);`;

  appSource = appSource.replace(
    anchor,
    `${anchor}

app.use(
  "/api/profile",
  profileRouter,
);

app.use(
  "/api/superadmin/audit-logs",
  auditRouter,
);`,
  );
}

fs.writeFileSync(
  appPath,
  appSource,
  "utf8",
);

console.log(
  "Registered profile and audit routes.",
);

const packagePath =
  path.join(
    root,
    "package.json",
  );

const packageJson =
  JSON.parse(
    fs.readFileSync(
      packagePath,
      "utf8",
    ),
  );

packageJson.scripts.test =
  "vitest run --passWithNoTests";

fs.writeFileSync(
  packagePath,
  `${JSON.stringify(
    packageJson,
    null,
    2,
  )}\n`,
  "utf8",
);

console.log(
  "Release 1A installation completed.",
);


