import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import { UserModel } from "../models/user.model.js";
import { PracticeModel, StreamModel } from "../models/organization.models.js";
import { UserAssignmentModel } from "../models/user-workspace.models.js";
import { createTemporaryPassword } from "../services/temporary-password.service.js";
import { writeAuditLog } from "../services/audit.service.js";

export const userManagementCompatRouter = Router();
userManagementCompatRouter.use(requireAuthenticatedUser, requireAdmin);
type Actor = { userId: string; email: string; role: string };
const actor = (response: Response) => response.locals.currentUser as Actor;
const parameter = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
const assignmentSchema = z.object({
  practiceId: z.string().min(1).optional(),
  practice_id: z.string().min(1).optional(),
  streamId: z.string().min(1).optional(),
  stream_id: z.string().min(1).optional(),
  fabricId: z.string().min(1).optional(),
  fabric_id: z.string().min(1).optional(),
});
const userSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  practiceIds: z.array(z.string()).optional(),
  practice_ids: z.array(z.string()).optional(),
  streamIds: z.array(z.string()).optional(),
  stream_ids: z.array(z.string()).optional(),
  assignments: z.array(assignmentSchema).optional(),
  assignedAccess: z.array(assignmentSchema).optional(),
  assigned_access: z.array(assignmentSchema).optional(),
});
const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .default("Admin user management action"),
});
function ids(body: z.infer<typeof userSchema>) {
  const rows =
    body.assignments ?? body.assignedAccess ?? body.assigned_access ?? [];
  const practiceIds = [
    ...new Set([
      ...(body.practiceIds ?? body.practice_ids ?? []),
      ...rows
        .map((row) => row.practiceId ?? row.practice_id ?? "")
        .filter(Boolean),
    ]),
  ];
  const streamIds = [
    ...new Set([
      ...(body.streamIds ?? body.stream_ids ?? []),
      ...rows
        .map(
          (row) =>
            row.streamId ??
            row.stream_id ??
            row.fabricId ??
            row.fabric_id ??
            "",
        )
        .filter(Boolean),
    ]),
  ];
  return { practiceIds, streamIds };
}
async function validateAssignments(practiceIds: string[], streamIds: string[]) {
  const practices = await PracticeModel.find({
    practiceId: { $in: practiceIds },
    status: "ACTIVE",
  }).lean();
  const streams = await StreamModel.find({
    streamId: { $in: streamIds },
    practiceId: { $in: practiceIds },
    status: "ACTIVE",
  }).lean();
  if (practices.length !== practiceIds.length)
    throw new Error("One or more selected Practices are invalid or inactive.");
  if (streams.length !== streamIds.length)
    throw new Error(
      "One or more selected Streams do not belong to the selected Practices or are inactive.",
    );
  return { practices, streams };
}
async function enrichedUsers() {
  const users = await UserModel.find({ role: "USER" })
    .sort({ fullName: 1 })
    .lean();
  const assignments = await UserAssignmentModel.find({
    userId: { $in: users.map((u: any) => u.userId) },
  }).lean();
  const practiceIds = [
    ...new Set(assignments.flatMap((a: any) => a.practiceIds ?? [])),
  ];
  const streamIds = [
    ...new Set(assignments.flatMap((a: any) => a.streamIds ?? [])),
  ];
  const [practices, streams] = await Promise.all([
    PracticeModel.find({ practiceId: { $in: practiceIds } }).lean(),
    StreamModel.find({ streamId: { $in: streamIds } }).lean(),
  ]);
  const aMap = new Map(assignments.map((a: any) => [a.userId, a]));
  const pMap = new Map(practices.map((p: any) => [p.practiceId, p]));
  const sMap = new Map(streams.map((s: any) => [s.streamId, s]));
  return users.map((user: any) => {
    const a: any = aMap.get(user.userId);
    const pids = a?.practiceIds ?? [];
    const sids = a?.streamIds ?? [];
    const rows = sids
      .map((sid: string) => {
        const stream: any = sMap.get(sid);
        const practice: any = stream ? pMap.get(stream.practiceId) : null;
        if (!stream || !practice) return null;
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
          practice: { practiceId: practice.practiceId, name: practice.name },
          stream: { streamId: stream.streamId, name: stream.name },
        };
      })
      .filter(Boolean);
    return {
      userId: user.userId,
      user_id: user.userId,
      fullName: user.fullName,
      full_name: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      practiceIds: pids,
      practice_ids: pids,
      streamIds: sids,
      stream_ids: sids,
      assignments: rows,
      assignedAccess: rows,
      assigned_access: rows,
      createdAt: user.createdAt,
      created_at: user.createdAt,
      updatedAt: user.updatedAt,
      updated_at: user.updatedAt,
    };
  });
}
async function saveAssignment(
  userId: string,
  practiceIds: string[],
  streamIds: string[],
  updatedBy: string,
) {
  await validateAssignments(practiceIds, streamIds);
  return UserAssignmentModel.findOneAndUpdate(
    { userId },
    {
      $set: { practiceIds, streamIds, updatedBy },
      $setOnInsert: { assignmentId: randomUUID() },
    },
    { upsert: true, new: true },
  );
}
async function audit(
  response: Response,
  action: string,
  id: string,
  reason?: string,
) {
  const a = actor(response);
  await writeAuditLog({
    actorUserId: a.userId,
    actorEmail: a.email,
    actorRole: a.role,
    action,
    entityType: "USER",
    entityId: id,
    reason: reason ?? null,
    result: "SUCCESS",
  });
}
userManagementCompatRouter.get("/completion/users", async (_q, r, n) => {
  try {
    r.json({ users: await enrichedUsers() });
  } catch (e) {
    n(e);
  }
});
userManagementCompatRouter.get("/completion/users/:id", async (q, r, n) => {
  try {
    const user = (await enrichedUsers()).find(
      (item: any) => item.userId === parameter(q.params.id),
    );
    if (!user) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    r.json({ user });
  } catch (e) {
    n(e);
  }
});
userManagementCompatRouter.post("/completion/users", async (q, r, n) => {
  try {
    const body = userSchema.parse(q.body);
    const fullName = body.fullName ?? body.full_name;
    if (!fullName || !body.email) {
      r.status(422).json({ detail: "Full name and email are required." });
      return;
    }
    const email = body.email.toLowerCase();
    if (await UserModel.exists({ email })) {
      r.status(409).json({ detail: "Account already exists." });
      return;
    }
    const selected = ids(body);
    if (!selected.practiceIds.length || !selected.streamIds.length) {
      r.status(422).json({
        detail:
          "At least one valid Practice and Stream assignment is required.",
      });
      return;
    }
    await validateAssignments(selected.practiceIds, selected.streamIds);
    const password = createTemporaryPassword();
    const user = await UserModel.create({
      userId: randomUUID(),
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "USER",
      status: "ACTIVE",
      mustChangePassword: true,
    });
    await saveAssignment(
      user.userId,
      selected.practiceIds,
      selected.streamIds,
      actor(r).userId,
    );
    await audit(r, "USER_CREATED", user.userId);
    const enriched = (await enrichedUsers()).find(
      (item: any) => item.userId === user.userId,
    );
    r.status(201).json({
      message: "User created successfully.",
      user: enriched,
      temporaryPassword: password,
      temporary_password: password,
    });
  } catch (e: any) {
    if (e?.message?.includes("selected")) {
      r.status(422).json({ detail: e.message });
      return;
    }
    n(e);
  }
});
async function update(q: any, r: Response, n: any) {
  try {
    const body = userSchema.parse(q.body);
    const user = await UserModel.findOne({
      userId: parameter(q.params.id),
      role: "USER",
    });
    if (!user) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    if (body.fullName ?? body.full_name)
      user.fullName = body.fullName ?? body.full_name ?? user.fullName;
    if (body.email) user.email = body.email.toLowerCase();
    await user.save();
    const selected = ids(body);
    if (selected.practiceIds.length || selected.streamIds.length) {
      if (!selected.practiceIds.length || !selected.streamIds.length) {
        r.status(422).json({
          detail: "Practice and Stream assignments must be provided together.",
        });
        return;
      }
      await saveAssignment(
        user.userId,
        selected.practiceIds,
        selected.streamIds,
        actor(r).userId,
      );
    }
    await audit(r, "USER_UPDATED", user.userId);
    const enriched = (await enrichedUsers()).find(
      (item: any) => item.userId === user.userId,
    );
    r.json({ message: "User updated successfully.", user: enriched });
  } catch (e: any) {
    if (e?.message?.includes("selected")) {
      r.status(422).json({ detail: e.message });
      return;
    }
    n(e);
  }
}
userManagementCompatRouter.put("/completion/users/:id", update);
userManagementCompatRouter.patch("/completion/users/:id", update);
for (const [action, status] of [
  ["disable", "DISABLED"],
  ["deactivate", "DISABLED"],
  ["activate", "ACTIVE"],
  ["reactivate", "ACTIVE"],
] as const) {
  userManagementCompatRouter.post(
    `/completion/users/:id/${action}`,
    async (q, r, n) => {
      try {
        const reason = reasonSchema.parse(q.body).reason;
        const user = await UserModel.findOne({
          userId: parameter(q.params.id),
          role: "USER",
        });
        if (!user) {
          r.status(404).json({ detail: "User not found." });
          return;
        }
        user.status = status;
        await user.save();
        await audit(r, `USER_${status}`, user.userId, reason);
        r.json({
          message: `User ${action} successful.`,
          user: (await enrichedUsers()).find(
            (item: any) => item.userId === user.userId,
          ),
        });
      } catch (e) {
        n(e);
      }
    },
  );
}
userManagementCompatRouter.post(
  "/completion/users/:id/reset-password",
  async (q, r, n) => {
    try {
      const reason = reasonSchema.parse(q.body).reason;
      const user = await UserModel.findOne({
        userId: parameter(q.params.id),
        role: "USER",
      });
      if (!user) {
        r.status(404).json({ detail: "User not found." });
        return;
      }
      const password = createTemporaryPassword();
      user.passwordHash = await bcrypt.hash(password, 12);
      user.mustChangePassword = true;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      await user.save();
      await audit(r, "USER_PASSWORD_RESET", user.userId, reason);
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
userManagementCompatRouter.delete("/completion/users/:id", async (q, r, n) => {
  try {
    const reason = reasonSchema.parse(q.body ?? {}).reason;
    const userId = parameter(q.params.id);
    const user = await UserModel.findOneAndDelete({ userId, role: "USER" });
    if (!user) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    await UserAssignmentModel.deleteMany({ userId });
    await audit(r, "USER_DELETED", userId, reason);
    r.json({ message: "User deleted successfully." });
  } catch (e) {
    n(e);
  }
});
