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
import { ASSIGNMENT_LEVELS, UserAssignmentModel } from "../models/user-workspace.models.js";
import { createTemporaryPassword } from "../services/temporary-password.service.js";
import { sendAccountEmail, deliveryFields } from "../services/email.service.js";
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
  assignmentLevel: z.enum(ASSIGNMENT_LEVELS).nullable().optional(),
  assignment_level: z.enum(ASSIGNMENT_LEVELS).nullable().optional(),
  level: z.enum(ASSIGNMENT_LEVELS).nullable().optional(),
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
type AssignmentInput = {
  practiceId: string;
  streamId: string;
  assignmentLevel: (typeof ASSIGNMENT_LEVELS)[number] | null;
};
function ids(body: z.infer<typeof userSchema>) {
  const rows = body.assignments ?? body.assignedAccess ?? body.assigned_access;
  let assignments: AssignmentInput[] = [];
  if (rows) {
    assignments = rows.map((row) => ({
      practiceId: row.practiceId ?? row.practice_id ?? "",
      streamId: row.streamId ?? row.stream_id ?? row.fabricId ?? row.fabric_id ?? "",
      assignmentLevel: row.assignmentLevel ?? row.assignment_level ?? row.level ?? null,
    }));
  } else {
    const practiceIds = body.practiceIds ?? body.practice_ids ?? [];
    const streamIds = body.streamIds ?? body.stream_ids ?? [];
    assignments = streamIds.map((streamId, index) => ({
      practiceId: practiceIds[index] ?? practiceIds[0] ?? "",
      streamId,
      assignmentLevel: null,
    }));
  }
  const unique = new Map<string, AssignmentInput>();
  for (const item of assignments) {
    if (item.practiceId && item.streamId) unique.set(`${item.practiceId}:${item.streamId}`, item);
  }
  assignments = [...unique.values()];
  return {
    assignments,
    practiceIds: [...new Set(assignments.map((item) => item.practiceId))],
    streamIds: [...new Set(assignments.map((item) => item.streamId))],
  };
}
async function validateAssignments(assignments: AssignmentInput[]) {
  if (!assignments.length) throw new Error("At least one Practice and Stream assignment is required.");
  const practiceIds = [...new Set(assignments.map((item) => item.practiceId))];
  const streamIds = [...new Set(assignments.map((item) => item.streamId))];
  const [practices, streams] = await Promise.all([
    PracticeModel.find({ practiceId: { $in: practiceIds }, status: "ACTIVE" }).lean(),
    StreamModel.find({ streamId: { $in: streamIds }, status: "ACTIVE" }).lean(),
  ]);
  if (practices.length !== practiceIds.length) throw new Error("One or more selected Practices are invalid or inactive.");
  const streamMap = new Map(streams.map((stream: any) => [stream.streamId, stream]));
  for (const item of assignments) {
    const stream: any = streamMap.get(item.streamId);
    if (!stream || stream.practiceId !== item.practiceId) throw new Error("One or more selected Streams do not belong to the selected Practice or are inactive.");
  }
}
function legacyAssignments(doc: any): AssignmentInput[] {
  if (Array.isArray(doc?.assignments) && doc.assignments.length) {
    return doc.assignments.map((item: any) => ({
      practiceId: String(item.practiceId ?? ""),
      streamId: String(item.streamId ?? ""),
      assignmentLevel: item.assignmentLevel ?? null,
    }));
  }
  return (doc?.streamIds ?? []).map((streamId: string, index: number) => ({
    practiceId: doc?.practiceIds?.[index] ?? doc?.practiceIds?.[0] ?? "",
    streamId,
    assignmentLevel: null,
  }));
}
async function enrichedUsers() {
  const users = await UserModel.find({ role: "USER" }).sort({ fullName: 1 }).lean();
  const docs = await UserAssignmentModel.find({ userId: { $in: users.map((u: any) => u.userId) } }).lean();
  const all = docs.flatMap(legacyAssignments);
  const [practices, streams] = await Promise.all([
    PracticeModel.find({ practiceId: { $in: [...new Set(all.map((x) => x.practiceId))] } }).lean(),
    StreamModel.find({ streamId: { $in: [...new Set(all.map((x) => x.streamId))] } }).lean(),
  ]);
  const docMap = new Map(docs.map((doc: any) => [doc.userId, doc]));
  const practiceMap = new Map(practices.map((x: any) => [x.practiceId, x]));
  const streamMap = new Map(streams.map((x: any) => [x.streamId, x]));
  return users.map((user: any) => {
    const rows = legacyAssignments(docMap.get(user.userId)).map((item) => {
      const stream: any = streamMap.get(item.streamId);
      const practice: any = practiceMap.get(item.practiceId || stream?.practiceId);
      if (!stream || !practice) return null;
      return {
        practiceId: practice.practiceId, practice_id: practice.practiceId,
        practiceName: practice.name, practice_name: practice.name,
        streamId: stream.streamId, stream_id: stream.streamId,
        fabricId: stream.streamId, fabric_id: stream.streamId,
        streamName: stream.name, stream_name: stream.name,
        assignmentLevel: item.assignmentLevel, assignment_level: item.assignmentLevel, level: item.assignmentLevel,
        practice: { practiceId: practice.practiceId, name: practice.name },
        stream: { streamId: stream.streamId, name: stream.name },
      };
    }).filter(Boolean) as any[];
    const practiceIds = [...new Set(rows.map((x) => x.practiceId))];
    const streamIds = [...new Set(rows.map((x) => x.streamId))];
    return {
      userId: user.userId, user_id: user.userId, fullName: user.fullName, full_name: user.fullName,
      email: user.email, role: user.role, status: user.status, mustChangePassword: user.mustChangePassword,
      practiceIds, practice_ids: practiceIds, streamIds, stream_ids: streamIds,
      assignments: rows, assignedAccess: rows, assigned_access: rows,
      createdAt: user.createdAt, created_at: user.createdAt, updatedAt: user.updatedAt, updated_at: user.updatedAt,
    };
  });
}
async function saveAssignment(userId: string, assignments: AssignmentInput[], updatedBy: string) {
  await validateAssignments(assignments);
  const practiceIds = [...new Set(assignments.map((item) => item.practiceId))];
  const streamIds = [...new Set(assignments.map((item) => item.streamId))];
  return UserAssignmentModel.findOneAndUpdate(
    { userId },
    { $set: { practiceIds, streamIds, assignments, updatedBy }, $setOnInsert: { assignmentId: randomUUID() } },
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
    await validateAssignments(selected.assignments);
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
      selected.assignments,
      actor(r).userId,
    );
    await audit(r, "USER_CREATED", user.userId);
    const enriched = (await enrichedUsers()).find(
      (item: any) => item.userId === user.userId,
    );
    const mail = await sendAccountEmail({
      kind: "USER_WELCOME",
      to: user.email,
      fullName: user.fullName,
      temporaryPassword: password,
    });
    r.status(201).json({
      message: mail.sent
        ? "User created successfully. Welcome email sent."
        : "User created successfully.",
      user: enriched,
      ...deliveryFields(mail, password),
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
    if (body.assignments || body.assignedAccess || body.assigned_access || selected.practiceIds.length || selected.streamIds.length) {
      if (!selected.assignments.length) {
        r.status(422).json({
          detail: "Practice and Stream assignments must be provided together.",
        });
        return;
      }
      await saveAssignment(
        user.userId,
        selected.assignments,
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
      const mail = await sendAccountEmail({
        kind: "PASSWORD_RESET",
        to: user.email,
        fullName: user.fullName,
        temporaryPassword: password,
      });
      r.json({
        message: mail.sent
          ? "Password reset successfully. Email sent."
          : "Password reset successfully.",
        ...deliveryFields(mail, password),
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
