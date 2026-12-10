import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcrypt";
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

export const finalAdminCompatRouter = Router();
finalAdminCompatRouter.use(requireAuthenticatedUser, requireAdmin);
type Actor = { userId: string; email: string; role: string };
const actor = (r: Response) => r.locals.currentUser as Actor;
const id = (v: string | string[] | undefined) =>
  Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
const strings = (v: unknown) =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string" && Boolean(x))
    : [];
type AssignmentInput = {
  practiceId: string;
  streamId: string;
  assignmentLevel: (typeof ASSIGNMENT_LEVELS)[number] | null;
};
function normalizeLevel(value: unknown): AssignmentInput["assignmentLevel"] {
  if (typeof value !== "string") return null;
  const normalized = value.toUpperCase();
  return ASSIGNMENT_LEVELS.includes(normalized as (typeof ASSIGNMENT_LEVELS)[number])
    ? (normalized as (typeof ASSIGNMENT_LEVELS)[number])
    : null;
}
function extract(body: any) {
  const supplied =
    (Array.isArray(body.assignments) && body.assignments) ||
    (Array.isArray(body.assignedAccess) && body.assignedAccess) ||
    (Array.isArray(body.assigned_access) && body.assigned_access) ||
    (Array.isArray(body.practiceStreamAssignments) && body.practiceStreamAssignments) ||
    (Array.isArray(body.practice_stream_assignments) && body.practice_stream_assignments) ||
    null;
  let assignments: AssignmentInput[];
  if (supplied) {
    assignments = supplied.map((row: any) => ({
      practiceId: String(row.practiceId ?? row.practice_id ?? row.practice?.practiceId ?? ""),
      streamId: String(row.streamId ?? row.stream_id ?? row.fabricId ?? row.fabric_id ?? row.stream?.streamId ?? ""),
      assignmentLevel: normalizeLevel(row.assignmentLevel ?? row.assignment_level ?? row.level),
    }));
  } else {
    const practiceIds = [...strings(body.practiceIds), ...strings(body.practice_ids)];
    const streamIds = [...strings(body.streamIds), ...strings(body.stream_ids), ...strings(body.fabricIds), ...strings(body.fabric_ids)];
    assignments = streamIds.map((streamId, index) => ({
      practiceId: practiceIds[index] ?? practiceIds[0] ?? "",
      streamId,
      assignmentLevel: null,
    }));
  }
  const deduplicated = new Map<string, AssignmentInput>();
  for (const assignment of assignments) {
    if (assignment.practiceId && assignment.streamId) {
      deduplicated.set(`${assignment.practiceId}:${assignment.streamId}`, assignment);
    }
  }
  assignments = [...deduplicated.values()];
  return {
    assignments,
    practiceIds: [...new Set(assignments.map((item) => item.practiceId))],
    streamIds: [...new Set(assignments.map((item) => item.streamId))],
    supplied: supplied !== null,
  };
}
async function validate(assignments: AssignmentInput[]) {
  if (!assignments.length) throw new Error("Selected Practice and Stream assignment is required.");
  const practiceIds = [...new Set(assignments.map((item) => item.practiceId))];
  const streamIds = [...new Set(assignments.map((item) => item.streamId))];
  const [practices, streams] = await Promise.all([
    PracticeModel.find({ practiceId: { $in: practiceIds }, status: "ACTIVE" }).lean(),
    StreamModel.find({ streamId: { $in: streamIds }, status: "ACTIVE" }).lean(),
  ]);
  if (practices.length !== practiceIds.length) throw new Error("Selected Practice is invalid or inactive.");
  const streamMap = new Map(streams.map((stream: any) => [stream.streamId, stream]));
  for (const assignment of assignments) {
    const stream: any = streamMap.get(assignment.streamId);
    if (!stream || stream.practiceId !== assignment.practiceId) {
      throw new Error("Selected Stream is invalid, inactive, or outside the selected Practice.");
    }
  }
}

async function validateUniqueClassifiedMembers(
  userId: string,
  assignments: AssignmentInput[],
) {
  const classified = assignments.filter(
    (item) => item.assignmentLevel !== null,
  );
  if (!classified.length) return;

  /*
   * Classification uniqueness is scoped to
   * Practice + Stream + Level, never to the User globally.
   * The same User may therefore be PRIMARY in multiple Streams.
   */
  const documents = await UserAssignmentModel.find({
    userId: { $ne: userId },
    assignments: {
      $elemMatch: {
        $or: classified.map((item) => ({
          practiceId: item.practiceId,
          streamId: item.streamId,
          assignmentLevel: item.assignmentLevel,
        })),
      },
    },
  }).lean();

  for (const requested of classified) {
    for (const document of documents as any[]) {
      const existing = storedAssignments(document).find(
        (item) =>
          item.practiceId === requested.practiceId &&
          item.streamId === requested.streamId &&
          item.assignmentLevel === requested.assignmentLevel,
      );
      if (!existing) continue;

      const existingUser = await UserModel.findOne(
        { userId: document.userId },
        { fullName: 1, email: 1 },
      ).lean();
      const level = String(requested.assignmentLevel);
      throw new Error(
        `${level.charAt(0)}${level.slice(1).toLowerCase()} member is already assigned ` +
          `for this Practice and Stream` +
          (existingUser
            ? ` to ${existingUser.fullName} (${existingUser.email}).`
            : "."),
      );
    }
  }
}

async function saveAssignment(userId: string, assignments: AssignmentInput[], updatedBy: string) {
  await validate(assignments);
  await validateUniqueClassifiedMembers(userId, assignments);
  const practiceIds = [...new Set(assignments.map((item) => item.practiceId))];
  const streamIds = [...new Set(assignments.map((item) => item.streamId))];
  return UserAssignmentModel.findOneAndUpdate(
    { userId },
    { $set: { practiceIds, streamIds, assignments, updatedBy }, $setOnInsert: { assignmentId: randomUUID() } },
    { upsert: true, new: true, runValidators: true },
  );
}
function storedAssignments(document: any): AssignmentInput[] {
  if (Array.isArray(document?.assignments) && document.assignments.length) {
    return document.assignments.map((item: any) => ({
      practiceId: String(item.practiceId ?? ""),
      streamId: String(item.streamId ?? ""),
      assignmentLevel: normalizeLevel(item.assignmentLevel),
    }));
  }
  return (document?.streamIds ?? []).map((streamId: string, index: number) => ({
    practiceId: document?.practiceIds?.[index] ?? document?.practiceIds?.[0] ?? "",
    streamId,
    assignmentLevel: null,
  }));
}
async function users() {
  const userRows = await UserModel.find({ role: "USER" }).sort({ fullName: 1 }).lean();
  const assignmentDocs = await UserAssignmentModel.find({ userId: { $in: userRows.map((user: any) => user.userId) } }).lean();
  const allAssignments = assignmentDocs.flatMap(storedAssignments);
  const [practices, streams] = await Promise.all([
    PracticeModel.find({ practiceId: { $in: [...new Set(allAssignments.map((item) => item.practiceId))] } }).lean(),
    StreamModel.find({ streamId: { $in: [...new Set(allAssignments.map((item) => item.streamId))] } }).lean(),
  ]);
  const assignmentMap = new Map(assignmentDocs.map((doc: any) => [doc.userId, doc]));
  const practiceMap = new Map(practices.map((practice: any) => [practice.practiceId, practice]));
  const streamMap = new Map(streams.map((stream: any) => [stream.streamId, stream]));
  return userRows.map((user: any) => {
    const saved = storedAssignments(assignmentMap.get(user.userId));
    const rows = saved.map((assignment) => {
      const stream: any = streamMap.get(assignment.streamId);
      const practice: any = practiceMap.get(assignment.practiceId || stream?.practiceId);
      if (!stream || !practice) return null;
      return {
        practiceId: practice.practiceId, practice_id: practice.practiceId,
        practiceName: practice.name, practice_name: practice.name,
        streamId: stream.streamId, stream_id: stream.streamId,
        fabricId: stream.streamId, fabric_id: stream.streamId,
        streamName: stream.name, stream_name: stream.name, name: stream.name,
        assignmentLevel: assignment.assignmentLevel,
        assignment_level: assignment.assignmentLevel,
        level: assignment.assignmentLevel,
        practice: { practiceId: practice.practiceId, name: practice.name },
        stream: { streamId: stream.streamId, name: stream.name },
      };
    }).filter(Boolean) as any[];
    const practiceIds = [...new Set(rows.map((row) => row.practiceId))];
    const streamIds = [...new Set(rows.map((row) => row.streamId))];
    const practiceRows = [...new Map(rows.map((row) => [row.practiceId, {
      practiceId: row.practiceId, practice_id: row.practiceId, name: row.practiceName,
      practiceName: row.practiceName, practice_name: row.practiceName,
    }])).values()];
    const streamRows = rows.map((row) => ({
      streamId: row.streamId, stream_id: row.streamId, fabricId: row.streamId, fabric_id: row.streamId,
      practiceId: row.practiceId, practice_id: row.practiceId, name: row.streamName,
      streamName: row.streamName, stream_name: row.streamName,
      assignmentLevel: row.assignmentLevel, assignment_level: row.assignmentLevel, level: row.assignmentLevel,
    }));
    return {
      userId: user.userId, user_id: user.userId, fullName: user.fullName, full_name: user.fullName,
      email: user.email, role: user.role, status: user.status,
      mustChangePassword: user.mustChangePassword, must_change_password: user.mustChangePassword,
      practiceIds, practice_ids: practiceIds, streamIds, stream_ids: streamIds,
      fabricIds: streamIds, fabric_ids: streamIds,
      assignments: rows, assignedAccess: rows, assigned_access: rows,
      practiceStreamAssignments: rows, practice_stream_assignments: rows,
      practices: practiceRows, assignedPractices: practiceRows, assigned_practices: practiceRows,
      streams: streamRows, fabrics: streamRows, assignedStreams: streamRows, assigned_streams: streamRows,
      assignedFabrics: streamRows, assigned_fabrics: streamRows,
      practiceNames: practiceRows.map((row: any) => row.name), practice_names: practiceRows.map((row: any) => row.name),
      streamNames: streamRows.map((row: any) => row.name), stream_names: streamRows.map((row: any) => row.name),
      fabricNames: streamRows.map((row: any) => row.name), fabric_names: streamRows.map((row: any) => row.name),
      createdAt: user.createdAt, created_at: user.createdAt, updatedAt: user.updatedAt, updated_at: user.updatedAt,
    };
  });
}

async function log(
  r: Response,
  action: string,
  entityId: string,
  reason?: string,
) {
  const a = actor(r);
  await writeAuditLog({
    actorUserId: a.userId,
    actorEmail: a.email,
    actorRole: a.role,
    action,
    entityType: "USER",
    entityId,
    reason: reason ?? null,
    result: "SUCCESS",
  });
}
function responseUser(u: any) {
  return { user: u, ...u };
}
finalAdminCompatRouter.get("/completion/users", async (_q, r, n) => {
  try {
    r.set("Cache-Control", "no-store");
    r.json({ users: await users() });
  } catch (e) {
    n(e);
  }
});
finalAdminCompatRouter.get(
  "/completion/users/email-availability",
  async (q, r, n) => {
    try {
      const email = String(q.query.email ?? "").trim().toLowerCase();
      const excludeUserId = String(q.query.excludeUserId ?? "").trim();
      if (!email) {
        r.json({ exists: false });
        return;
      }
      const filter: Record<string, unknown> = { email };
      if (excludeUserId) {
        filter.userId = { $ne: excludeUserId };
      }
      r.json({ exists: Boolean(await UserModel.exists(filter)) });
    } catch (e) {
      n(e);
    }
  },
);
finalAdminCompatRouter.get("/completion/users/:id", async (q, r, n) => {
  try {
    const u = (await users()).find((x: any) => x.userId === id(q.params.id));
    if (!u) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    r.json(responseUser(u));
  } catch (e) {
    n(e);
  }
});
finalAdminCompatRouter.post("/completion/users", async (q, r, n) => {
  try {
    const b: any = q.body ?? {},
      fullName = b.fullName ?? b.full_name,
      email = String(b.email ?? "").toLowerCase();
    if (!fullName || !email) {
      r.status(422).json({ detail: "Full name and email are required." });
      return;
    }
    const selected = extract(b);
    if (!selected.practiceIds.length || !selected.streamIds.length) {
      r.status(422).json({
        detail: "Select at least one Practice and Stream.",
      });
      return;
    }
    await validate(selected.assignments);
    if (await UserModel.exists({ email })) {
      r.status(409).json({ detail: "Account already exists." });
      return;
    }
    const pass = createTemporaryPassword();
    const u = await UserModel.create({
      userId: randomUUID(),
      fullName,
      email,
      passwordHash: await bcrypt.hash(pass, 12),
      role: "USER",
      status: "ACTIVE",
      mustChangePassword: true,
    });
    await saveAssignment(
      u.userId,
      selected.assignments,
      actor(r).userId,
    );
    await log(r, "USER_CREATED", u.userId);
    const out = (await users()).find((x: any) => x.userId === u.userId);
    const mail = await sendAccountEmail({
      kind: "USER_WELCOME",
      to: u.email,
      fullName: u.fullName,
      temporaryPassword: pass,
    });
    r.status(201).json({
      message: mail.sent
        ? "User created successfully. Welcome email sent."
        : "User created successfully.",
      user: out,
      ...deliveryFields(mail, pass),
    });
  } catch (e: any) {
    if (
      e?.message?.startsWith("Selected") ||
      e?.message?.includes("member is already assigned")
    ) {
      r.status(422).json({ detail: e.message });
      return;
    }
    n(e);
  }
});
async function update(q: any, r: Response, n: any) {
  try {
    const b: any = q.body ?? {},
      user = await UserModel.findOne({ userId: id(q.params.id), role: "USER" });
    if (!user) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    const fullName = b.fullName ?? b.full_name;
    if (fullName) user.fullName = String(fullName);
    if (b.email) user.email = String(b.email).toLowerCase();
    const selected = extract(b);
    if (selected.supplied || selected.assignments.length) {
      if (!selected.assignments.length) {
        r.status(422).json({
          detail: "Practice and Stream must be supplied together.",
        });
        return;
      }
      await saveAssignment(
        user.userId,
        selected.assignments,
        actor(r).userId,
      );
    }
    await user.save();
    await log(r, "USER_UPDATED", user.userId);
    const out = (await users()).find((x: any) => x.userId === user.userId);
    r.json({ message: "User updated successfully.", ...responseUser(out) });
  } catch (e: any) {
    if (
      e?.message?.startsWith("Selected") ||
      e?.message?.includes("member is already assigned")
    ) {
      r.status(422).json({ detail: e.message });
      return;
    }
    n(e);
  }
}
finalAdminCompatRouter.put("/completion/users/:id", update);
finalAdminCompatRouter.patch("/completion/users/:id", update);
for (const [action, status] of [
  ["disable", "DISABLED"],
  ["deactivate", "DISABLED"],
  ["activate", "ACTIVE"],
  ["reactivate", "ACTIVE"],
] as const) {
  finalAdminCompatRouter.post(
    `/completion/users/:id/${action}`,
    async (q, r, n) => {
      try {
        const u = await UserModel.findOne({
          userId: id(q.params.id),
          role: "USER",
        });
        if (!u) {
          r.status(404).json({ detail: "User not found." });
          return;
        }
        u.status = status;
        await u.save();
        await log(
          r,
          `USER_${status}`,
          u.userId,
          String(q.body?.reason ?? action),
        );
        r.json({
          message: `User ${action} successful.`,
          ...responseUser(
            (await users()).find((x: any) => x.userId === u.userId),
          ),
        });
      } catch (e) {
        n(e);
      }
    },
  );
}
finalAdminCompatRouter.post(
  "/completion/users/:id/reset-password",
  async (q, r, n) => {
    try {
      const u = await UserModel.findOne({
        userId: id(q.params.id),
        role: "USER",
      });
      if (!u) {
        r.status(404).json({ detail: "User not found." });
        return;
      }
      const pass = createTemporaryPassword();
      u.passwordHash = await bcrypt.hash(pass, 12);
      u.mustChangePassword = true;
      u.failedLoginAttempts = 0;
      u.lockedUntil = null;
      await u.save();
      await log(
        r,
        "USER_PASSWORD_RESET",
        u.userId,
        String(q.body?.reason ?? "Reset by Admin"),
      );
      const mail = await sendAccountEmail({
        kind: "PASSWORD_RESET",
        to: u.email,
        fullName: u.fullName,
        temporaryPassword: pass,
      });
      r.json({
        message: mail.sent
          ? "Password reset successfully. Email sent."
          : "Password reset successfully.",
        ...deliveryFields(mail, pass),
      });
    } catch (e) {
      n(e);
    }
  },
);
finalAdminCompatRouter.delete("/completion/users/:id", async (q, r, n) => {
  try {
    const userId = id(q.params.id),
      u = await UserModel.findOneAndDelete({ userId, role: "USER" });
    if (!u) {
      r.status(404).json({ detail: "User not found." });
      return;
    }
    await UserAssignmentModel.deleteMany({ userId });
    await log(
      r,
      "USER_DELETED",
      userId,
      String(q.body?.reason ?? "Deleted by Admin"),
    );
    r.json({ message: "User deleted successfully." });
  } catch (e) {
    n(e);
  }
});
async function practiceStatus(
  q: any,
  r: Response,
  n: any,
  status: "ACTIVE" | "DISABLED",
  action: string,
) {
  try {
    const p = await PracticeModel.findOne({ practiceId: id(q.params.id) });
    if (!p) {
      r.status(404).json({ detail: "Practice not found." });
      return;
    }
    p.status = status;
    await p.save();
    r.json({
      message: `Practice ${action} successful.`,
      practice: {
        practiceId: p.practiceId,
        practice_id: p.practiceId,
        name: p.name,
        description: p.description ?? null,
        status: p.status,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      },
    });
  } catch (e) {
    n(e);
  }
}
finalAdminCompatRouter.post("/practices/:id/disable", (q, r, n) =>
  practiceStatus(q, r, n, "DISABLED", "disabled"),
);
finalAdminCompatRouter.post("/practices/:id/deactivate", (q, r, n) =>
  practiceStatus(q, r, n, "DISABLED", "disabled"),
);
finalAdminCompatRouter.post("/practices/:id/activate", (q, r, n) =>
  practiceStatus(q, r, n, "ACTIVE", "activated"),
);
finalAdminCompatRouter.post("/practices/:id/reactivate", (q, r, n) =>
  practiceStatus(q, r, n, "ACTIVE", "activated"),
);
finalAdminCompatRouter.get("/streams/:id", async (q, r, n) => {
  try {
    const s: any = await StreamModel.findOne({
      streamId: id(q.params.id),
    }).lean();
    if (!s) {
      r.status(404).json({ detail: "Stream not found." });
      return;
    }
    const p: any = await PracticeModel.findOne({
      practiceId: s.practiceId,
    }).lean();
    const out = {
      streamId: s.streamId,
      stream_id: s.streamId,
      fabricId: s.streamId,
      fabric_id: s.streamId,
      practiceId: s.practiceId,
      practice_id: s.practiceId,
      practiceName: p?.name ?? "",
      practice_name: p?.name ?? "",
      projectId: s.projectId,
      project_id: s.projectId,
      name: s.name,
      description: s.description ?? null,
      maximumVms: s.maximumVms ?? 10,
      maximum_templates: s.maximumVms ?? 10,
      defaultDeletionTime: s.defaultDeletionTime ?? "18:00",
      default_deletion_time: s.defaultDeletionTime ?? "18:00",
      status: s.status,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    };
    r.json({ stream: out, fabric: out, ...out });
  } catch (e) {
    n(e);
  }
});
finalAdminCompatRouter.put("/streams/:id", async (q, r, n) => {
  try {
    const s: any = await StreamModel.findOne({ streamId: id(q.params.id) });
    if (!s) {
      r.status(404).json({ detail: "Stream not found." });
      return;
    }
    const b: any = q.body ?? {};
    const practiceId = b.practiceId ?? b.practice_id ?? s.practiceId;
    if (!(await PracticeModel.exists({ practiceId, status: "ACTIVE" }))) {
      r.status(422).json({ detail: "Active Practice not found." });
      return;
    }
    if (b.name) s.name = String(b.name);
    s.practiceId = practiceId;
    if (b.description !== undefined) s.description = b.description;
    if (b.maximumVms !== undefined || b.maximum_templates !== undefined)
      s.maximumVms = Number(b.maximumVms ?? b.maximum_templates);
    if (b.defaultDeletionTime || b.default_deletion_time)
      s.defaultDeletionTime = b.defaultDeletionTime ?? b.default_deletion_time;
    await s.save();
    r.json({
      message: "Stream updated successfully.",
      stream: {
        streamId: s.streamId,
        stream_id: s.streamId,
        fabricId: s.streamId,
        fabric_id: s.streamId,
        practiceId: s.practiceId,
        practice_id: s.practiceId,
        name: s.name,
        description: s.description ?? null,
        status: s.status,
      },
    });
  } catch (e) {
    n(e);
  }
});
async function streamStatus(
  q: any,
  r: Response,
  n: any,
  status: "ACTIVE" | "DISABLED",
  action: string,
) {
  try {
    const s = await StreamModel.findOne({ streamId: id(q.params.id) });
    if (!s) {
      r.status(404).json({ detail: "Stream not found." });
      return;
    }
    s.status = status;
    await s.save();
    r.json({
      message: `Stream ${action} successful.`,
      stream: {
        streamId: s.streamId,
        stream_id: s.streamId,
        fabricId: s.streamId,
        fabric_id: s.streamId,
        practiceId: s.practiceId,
        practice_id: s.practiceId,
        name: s.name,
        status: s.status,
      },
    });
  } catch (e) {
    n(e);
  }
}
finalAdminCompatRouter.post("/streams/:id/disable", (q, r, n) =>
  streamStatus(q, r, n, "DISABLED", "disabled"),
);
finalAdminCompatRouter.post("/streams/:id/deactivate", (q, r, n) =>
  streamStatus(q, r, n, "DISABLED", "disabled"),
);
finalAdminCompatRouter.post("/streams/:id/activate", (q, r, n) =>
  streamStatus(q, r, n, "ACTIVE", "activated"),
);
finalAdminCompatRouter.post("/streams/:id/reactivate", (q, r, n) =>
  streamStatus(q, r, n, "ACTIVE", "activated"),
);


