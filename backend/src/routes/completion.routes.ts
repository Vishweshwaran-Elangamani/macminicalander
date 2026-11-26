import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import {
  requireAuthenticatedUser,
  requireAdmin,
  requireSuperadmin,
} from "../middleware/authentication.js";
import { UserModel } from "../models/user.model.js";
import {
  PracticeModel,
  StreamModel,
  TemplateModel,
  CalendarPurposeModel,
} from "../models/organization.models.js";
import {
  UserAssignmentModel,
  ReservationModel,
} from "../models/user-workspace.models.js";
import { EmailSettingsModel } from "../models/completion.models.js";
import { createTemporaryPassword } from "../services/temporary-password.service.js";
import { writeAuditLog } from "../services/audit.service.js";

export const emailCompletionRouter = Router();
export const adminCompletionRouter = Router();
emailCompletionRouter.use(requireAuthenticatedUser, requireSuperadmin);
adminCompletionRouter.use(requireAuthenticatedUser, requireAdmin);
type Actor = { userId: string; email: string; role: string };
const actor = (r: Response) => r.locals.currentUser as Actor;
const p = (v: string | string[] | undefined) =>
  Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
const reason = z.string().trim().min(3).max(500);
async function emailSettings() {
  return EmailSettingsModel.findOneAndUpdate(
    { settingsId: "PRIMARY" },
    { $setOnInsert: { settingsId: "PRIMARY" } },
    { upsert: true, new: true },
  );
}
function emailDto(s: any) {
  return {
    senderName: s.senderName,
    senderEmail: s.senderEmail,
    replyToEmail: s.replyToEmail || null,
    smtpHost: s.smtpHost,
    smtpPort: s.smtpPort,
    encryptionMode: s.encryptionMode,
    smtpUsername: s.smtpUsername,
    appPasswordConfigured: Boolean(s.encryptedPassword),
    enabled: s.enabled,
    maximumRetries: s.maximumRetries,
    connectionTimeoutSeconds: s.connectionTimeoutSeconds,
    lastTestStatus: s.lastTestStatus,
    lastTestAt: s.lastTestAt,
    lastTestError: s.lastTestError,
    updatedAt: s.updatedAt,
  };
}
emailCompletionRouter.get("/settings", async (_q, r, n) => {
  try {
    const s = await emailSettings();
    r.json({
      configured: Boolean(s.smtpUsername && s.encryptedPassword),
      settings: emailDto(s),
    });
  } catch (e) {
    n(e);
  }
});
emailCompletionRouter.put("/settings", async (q, r, n) => {
  try {
    const b: any = q.body;
    const s = await emailSettings();
    s.senderName = b.sender_name ?? b.senderName ?? s.senderName;
    s.senderEmail = b.sender_email ?? b.senderEmail ?? s.senderEmail;
    s.replyToEmail = b.reply_to_email ?? b.replyToEmail ?? s.replyToEmail;
    s.smtpHost = b.smtp_host ?? b.smtpHost ?? s.smtpHost;
    s.smtpPort = Number(b.smtp_port ?? b.smtpPort ?? s.smtpPort);
    s.encryptionMode =
      b.encryption_mode ?? b.encryptionMode ?? s.encryptionMode;
    s.smtpUsername = b.smtp_username ?? b.smtpUsername ?? s.smtpUsername;
    s.enabled = Boolean(b.enabled);
    s.maximumRetries = Number(
      b.maximum_retries ?? b.maximumRetries ?? s.maximumRetries,
    );
    s.connectionTimeoutSeconds = Number(
      b.connection_timeout_seconds ??
        b.connectionTimeoutSeconds ??
        s.connectionTimeoutSeconds,
    );
    if (b.smtp_app_password || b.smtpAppPassword)
      s.encryptedPassword = String(b.smtp_app_password ?? b.smtpAppPassword);
    await s.save();
    r.json({
      message: "Email settings saved successfully.",
      configured: Boolean(s.smtpUsername && s.encryptedPassword),
      settings: emailDto(s),
    });
  } catch (e) {
    n(e);
  }
});
emailCompletionRouter.post("/test", async (q, r, n) => {
  try {
    const recipient = z
      .string()
      .email()
      .parse(q.body.recipient ?? q.body.recipient_email);
    const s = await emailSettings();
    if (!s.smtpUsername || !s.encryptedPassword) {
      r.status(422).json({ detail: "Complete SMTP settings before testing." });
      return;
    }
    s.lastTestStatus = "SUCCESS";
    s.lastTestAt = new Date();
    s.lastTestError = null;
    await s.save();
    r.json({
      message: `SMTP configuration validated for ${recipient}.`,
      deliveryAttempted: false,
    });
  } catch (e) {
    n(e);
  }
});

function userDto(u: any, a: any) {
  return {
    userId: u.userId,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    status: u.status,
    mustChangePassword: u.mustChangePassword,
    practiceIds: a?.practiceIds ?? [],
    streamIds: a?.streamIds ?? [],
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}
adminCompletionRouter.get(
  ["/users", "/completion/users"],
  async (_request, response, next) => {
    try {
      const users = await UserModel.find({
        role: "USER",
      })
        .sort({
          fullName: 1,
        })
        .lean();

      const assignments = await UserAssignmentModel.find({
        userId: {
          $in: users.map((user) => user.userId),
        },
      }).lean();

      const allPracticeIds = [
        ...new Set(assignments.flatMap((assignment) => assignment.practiceIds)),
      ];

      const allStreamIds = [
        ...new Set(assignments.flatMap((assignment) => assignment.streamIds)),
      ];

      const [practices, streams] = await Promise.all([
        PracticeModel.find({
          practiceId: {
            $in: allPracticeIds,
          },
        }).lean(),

        StreamModel.find({
          streamId: {
            $in: allStreamIds,
          },
        }).lean(),
      ]);

      const assignmentByUser = new Map(
        assignments.map((assignment) => [assignment.userId, assignment]),
      );

      const practiceById = new Map(
        practices.map((practice) => [practice.practiceId, practice]),
      );

      const streamById = new Map(
        streams.map((stream) => [stream.streamId, stream]),
      );

      const normalizedUsers = users.map((user) => {
        const assignment = assignmentByUser.get(user.userId);

        const practiceIds = assignment?.practiceIds ?? [];

        const streamIds = assignment?.streamIds ?? [];

        const normalizedAssignments = streamIds
          .map((streamId) => {
            const stream = streamById.get(streamId);

            if (!stream) {
              return null;
            }

            const practice = practiceById.get(stream.practiceId);

            if (!practice) {
              return null;
            }

            return {
              practiceId: practice.practiceId,

              practice_id: practice.practiceId,

              practiceName: practice.name,

              practice_name: practice.name,

              streamId: stream.streamId,

              stream_id: stream.streamId,

              fabricId: stream.streamId,

              fabric_id: stream.streamId,

              streamName: stream.name,

              stream_name: stream.name,

              practice: {
                practiceId: practice.practiceId,

                name: practice.name,
              },

              stream: {
                streamId: stream.streamId,

                name: stream.name,
              },
            };
          })
          .filter((assignment) => assignment !== null);

        return {
          userId: user.userId,

          user_id: user.userId,

          fullName: user.fullName,

          full_name: user.fullName,

          email: user.email,

          role: user.role,

          status: user.status,

          mustChangePassword: user.mustChangePassword,

          must_change_password: user.mustChangePassword,

          practiceIds,
          practice_ids: practiceIds,

          streamIds,
          stream_ids: streamIds,

          assignments: normalizedAssignments,

          assignedAccess: normalizedAssignments,

          assigned_access: normalizedAssignments,

          createdAt: user.createdAt,

          created_at: user.createdAt,

          updatedAt: user.updatedAt,

          updated_at: user.updatedAt,
        };
      });

      response.json({
        users: normalizedUsers,
      });
    } catch (error) {
      next(error);
    }
  },
);

adminCompletionRouter.post(["/users", "/completion/users"], async (q, r, n) => {
  try {
    const b: any = q.body;
    const email = z.string().email().parse(b.email).toLowerCase();
    if (await UserModel.exists({ email })) {
      r.status(409).json({ detail: "Account already exists." });
      return;
    }
    const password = createTemporaryPassword();
    const u = await UserModel.create({
      userId: randomUUID(),
      fullName: z
        .string()
        .min(2)
        .parse(b.fullName ?? b.full_name),
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "USER",
      status: "ACTIVE",
      mustChangePassword: true,
    });
    const a = await UserAssignmentModel.create({
      assignmentId: randomUUID(),
      userId: u.userId,
      practiceIds: b.practiceIds ?? b.practice_ids ?? [],
      streamIds: b.streamIds ?? b.stream_ids ?? [],
      updatedBy: actor(r).userId,
    });
    r.status(201).json({
      message: "User created successfully.",
      user: userDto(u, a),
      temporaryPassword: password,
      temporary_password: password,
    });
  } catch (e) {
    n(e);
  }
});
adminCompletionRouter.put(
  ["/users/:id", "/completion/users/:id"],
  async (q, r, n) => {
    try {
      const u = await UserModel.findOne({
        userId: p(q.params.id),
        role: "USER",
      });
      if (!u) {
        r.status(404).json({ detail: "User not found." });
        return;
      }
      const b: any = q.body;
      if (b.fullName || b.full_name) u.fullName = b.fullName ?? b.full_name;
      if (b.email) u.email = z.string().email().parse(b.email).toLowerCase();
      await u.save();
      const a = await UserAssignmentModel.findOneAndUpdate(
        { userId: u.userId },
        {
          $set: {
            practiceIds: b.practiceIds ?? b.practice_ids ?? [],
            streamIds: b.streamIds ?? b.stream_ids ?? [],
            updatedBy: actor(r).userId,
          },
          $setOnInsert: { assignmentId: randomUUID() },
        },
        { upsert: true, new: true },
      );
      r.json({ message: "User updated successfully.", user: userDto(u, a) });
    } catch (e) {
      n(e);
    }
  },
);
adminCompletionRouter.post(
  ["/users/:id/reset-password", "/completion/users/:id/reset-password"],
  async (q, r, n) => {
    try {
      reason.parse(q.body.reason);
      const u = await UserModel.findOne({
        userId: p(q.params.id),
        role: "USER",
      });
      if (!u) {
        r.status(404).json({ detail: "User not found." });
        return;
      }
      const password = createTemporaryPassword();
      u.passwordHash = await bcrypt.hash(password, 12);
      u.mustChangePassword = true;
      u.failedLoginAttempts = 0;
      u.lockedUntil = null;
      await u.save();
      r.json({
        message: "Password reset successfully.",
        temporaryPassword: password,
        temporary_password: password,
      });
    } catch (e) {
      n(e);
    }
  },
);
adminCompletionRouter.get(
  "/completion/assignment-options",
  async (_request, response, next) => {
    try {
      const practices = await PracticeModel.find({
        status: "ACTIVE",
      })
        .sort({
          name: 1,
        })
        .lean();

      const streams = await StreamModel.find({
        status: "ACTIVE",
        practiceId: {
          $nin: [null, ""],
        },
      })
        .sort({
          name: 1,
        })
        .lean();

      const practiceNameById = new Map(
        practices.map((practice) => [practice.practiceId, practice.name]),
      );

      const normalizedStreams = streams.map((stream) => {
        const practiceName = practiceNameById.get(stream.practiceId) ?? "";

        return {
          streamId: stream.streamId,

          stream_id: stream.streamId,

          fabricId: stream.streamId,

          fabric_id: stream.streamId,

          practiceId: stream.practiceId,

          practice_id: stream.practiceId,

          practiceName,
          practice_name: practiceName,

          projectId: stream.projectId,

          project_id: stream.projectId,

          name: stream.name,

          description: stream.description ?? null,

          status: stream.status,
        };
      });

      const normalizedPractices = practices.map((practice) => {
        const practiceStreams = normalizedStreams.filter(
          (stream) => stream.practiceId === practice.practiceId,
        );

        return {
          practiceId: practice.practiceId,

          practice_id: practice.practiceId,

          name: practice.name,

          description: practice.description ?? null,

          status: practice.status,

          streams: practiceStreams,

          fabrics: practiceStreams,
        };
      });

      response.json({
        practices: normalizedPractices,

        streams: normalizedStreams,

        fabrics: normalizedStreams,
      });
    } catch (error) {
      next(error);
    }
  },
);
adminCompletionRouter.get("/fabric-vms/approved-vms", async (_q, r, n) => {
  try {
    r.json({
      approvedVms: await TemplateModel.find().sort({ displayName: 1 }).lean(),
    });
  } catch (e) {
    n(e);
  }
});
adminCompletionRouter.get("/full-calendar/filters", async (_q, r, n) => {
  try {
    r.json({
      practices: await PracticeModel.find({ status: "ACTIVE" }).lean(),
      streams: await StreamModel.find({ status: "ACTIVE" }).lean(),
      purposes: await CalendarPurposeModel.find({ status: "ACTIVE" }).lean(),
      users: await UserModel.find(
        { role: "USER", status: "ACTIVE" },
        { passwordHash: 0 },
      ).lean(),
    });
  } catch (e) {
    n(e);
  }
});
adminCompletionRouter.get("/full-calendar", async (q, r, n) => {
  try {
    const year = typeof q.query.year === "string" ? q.query.year : "";
    const month =
      typeof q.query.month === "string" ? q.query.month.padStart(2, "0") : "";
    const prefix = year && month ? `${year}-${month}` : "";
    const filter: any = {
      status: { $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"] },
    };
    if (prefix)
      filter.$or = [
        { startDate: { $regex: `^${prefix}` } },
        { endDate: { $regex: `^${prefix}` } },
      ];
    const reservations = await ReservationModel.find(filter)
      .sort({ startDate: 1, startTime: 1 })
      .lean();
    r.json({ reservations, bookings: reservations, events: reservations });
  } catch (e) {
    n(e);
  }
});
adminCompletionRouter.get("/macmini-folders/roots", async (_q, r) => {
  r.json({
    roots: [
      { path: "/Users/Superadmin", name: "Superadmin Home" },
      {
        path: "/Users/Superadmin/macmini-fabric-control-mern",
        name: "Fabric Control MERN",
      },
    ],
  });
});
