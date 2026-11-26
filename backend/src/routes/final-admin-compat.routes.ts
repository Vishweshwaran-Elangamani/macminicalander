import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
import bcrypt from "bcrypt";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import { UserModel } from "../models/user.model.js";
import { PracticeModel, StreamModel } from "../models/organization.models.js";
import { UserAssignmentModel } from "../models/user-workspace.models.js";
import { createTemporaryPassword } from "../services/temporary-password.service.js";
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
function extract(body: any) {
  const rows = [
    ...(Array.isArray(body.assignments) ? body.assignments : []),
    ...(Array.isArray(body.assignedAccess) ? body.assignedAccess : []),
    ...(Array.isArray(body.assigned_access) ? body.assigned_access : []),
    ...(Array.isArray(body.practiceStreamAssignments)
      ? body.practiceStreamAssignments
      : []),
    ...(Array.isArray(body.practice_stream_assignments)
      ? body.practice_stream_assignments
      : []),
  ];
  const practiceIds = [
    ...new Set([
      ...strings(body.practiceIds),
      ...strings(body.practice_ids),
      ...rows
        .map(
          (row: any) =>
            row.practiceId ?? row.practice_id ?? row.practice?.practiceId ?? "",
        )
        .filter(Boolean),
    ]),
  ];
  const streamIds = [
    ...new Set([
      ...strings(body.streamIds),
      ...strings(body.stream_ids),
      ...strings(body.fabricIds),
      ...strings(body.fabric_ids),
      ...rows
        .flatMap((row: any) => [
          row.streamId ??
            row.stream_id ??
            row.fabricId ??
            row.fabric_id ??
            row.stream?.streamId ??
            "",
          ...strings(row.streamIds),
          ...strings(row.stream_ids),
          ...strings(row.fabricIds),
          ...strings(row.fabric_ids),
        ])
        .filter(Boolean),
    ]),
  ];
  return { practiceIds, streamIds };
}

async function validate(practiceIds: string[], streamIds: string[]) {
  const [practices, streams] = await Promise.all([
    PracticeModel.find({
      practiceId: { $in: practiceIds },
      status: "ACTIVE",
    }).lean(),
    StreamModel.find({
      streamId: { $in: streamIds },
      practiceId: { $in: practiceIds },
      status: "ACTIVE",
    }).lean(),
  ]);
  if (practices.length !== practiceIds.length)
    throw new Error("Selected Practice is invalid or inactive.");
  if (streams.length !== streamIds.length)
    throw new Error(
      "Selected Stream is invalid, inactive, or not part of the selected Practice.",
    );
  return { practices, streams };
}
async function saveAssignment(
  userId: string,
  p: string[],
  s: string[],
  by: string,
) {
  await validate(p, s);
  return UserAssignmentModel.findOneAndUpdate(
    { userId },
    {
      $set: { practiceIds: p, streamIds: s, updatedBy: by },
      $setOnInsert: { assignmentId: randomUUID() },
    },
    { upsert: true, new: true },
  );
}
async function users() {
  const us = await UserModel.find({ role: "USER" })
    .sort({ fullName: 1 })
    .lean();
  const as = await UserAssignmentModel.find({
    userId: { $in: us.map((u: any) => u.userId) },
  }).lean();
  const ps = await PracticeModel.find({
    practiceId: {
      $in: [...new Set(as.flatMap((a: any) => a.practiceIds ?? []))],
    },
  }).lean();
  const ss = await StreamModel.find({
    streamId: { $in: [...new Set(as.flatMap((a: any) => a.streamIds ?? []))] },
  }).lean();
  const am = new Map(as.map((a: any) => [a.userId, a])),
    pm = new Map(ps.map((p: any) => [p.practiceId, p])),
    sm = new Map(ss.map((s: any) => [s.streamId, s]));
  return us.map((u: any) => {
    const a: any = am.get(u.userId);
    const pids = a?.practiceIds ?? [],
      sids = a?.streamIds ?? [];
    const rows = sids
      .map((sid: string) => {
        const s: any = sm.get(sid),
          p: any = s ? pm.get(s.practiceId) : null;
        if (!s || !p) return null;
        return {
          practiceId: p.practiceId,
          practice_id: p.practiceId,
          practiceName: p.name,
          practice_name: p.name,
          streamId: s.streamId,
          stream_id: s.streamId,
          fabricId: s.streamId,
          fabric_id: s.streamId,
          streamName: s.name,
          stream_name: s.name,
          name: s.name,
          practice: { practiceId: p.practiceId, name: p.name },
          stream: { streamId: s.streamId, name: s.name },
        };
      })
      .filter(Boolean);
    const pRows = rows.map((r: any) => ({
      practiceId: r.practiceId,
      practice_id: r.practiceId,
      name: r.practiceName,
      practiceName: r.practiceName,
      practice_name: r.practiceName,
    }));
    const sRows = rows.map((r: any) => ({
      streamId: r.streamId,
      stream_id: r.streamId,
      fabricId: r.streamId,
      fabric_id: r.streamId,
      practiceId: r.practiceId,
      practice_id: r.practiceId,
      name: r.streamName,
      streamName: r.streamName,
      stream_name: r.streamName,
    }));
    return {
      userId: u.userId,
      user_id: u.userId,
      fullName: u.fullName,
      full_name: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      mustChangePassword: u.mustChangePassword,
      must_change_password: u.mustChangePassword,
      practiceIds: pids,
      practice_ids: pids,
      streamIds: sids,
      stream_ids: sids,
      fabricIds: sids,
      fabric_ids: sids,
      assignments: rows,
      assignedAccess: rows,
      assigned_access: rows,
      practiceStreamAssignments: rows,
      practice_stream_assignments: rows,
      practices: pRows,
      assignedPractices: pRows,
      assigned_practices: pRows,
      streams: sRows,
      fabrics: sRows,
      assignedStreams: sRows,
      assigned_streams: sRows,
      assignedFabrics: sRows,
      assigned_fabrics: sRows,
      practiceNames: pRows.map((x: any) => x.name),
      practice_names: pRows.map((x: any) => x.name),
      streamNames: sRows.map((x: any) => x.name),
      stream_names: sRows.map((x: any) => x.name),
      fabricNames: sRows.map((x: any) => x.name),
      fabric_names: sRows.map((x: any) => x.name),
      createdAt: u.createdAt,
      created_at: u.createdAt,
      updatedAt: u.updatedAt,
      updated_at: u.updatedAt,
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
    await validate(selected.practiceIds, selected.streamIds);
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
      selected.practiceIds,
      selected.streamIds,
      actor(r).userId,
    );
    await log(r, "USER_CREATED", u.userId);
    const out = (await users()).find((x: any) => x.userId === u.userId);
    r.status(201).json({
      message: "User created successfully.",
      user: out,
      temporaryPassword: pass,
      temporary_password: pass,
    });
  } catch (e: any) {
    if (e?.message?.startsWith("Selected")) {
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
    if (selected.practiceIds.length || selected.streamIds.length) {
      if (!selected.practiceIds.length || !selected.streamIds.length) {
        r.status(422).json({
          detail: "Practice and Stream must be supplied together.",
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
    await user.save();
    await log(r, "USER_UPDATED", user.userId);
    const out = (await users()).find((x: any) => x.userId === user.userId);
    r.json({ message: "User updated successfully.", ...responseUser(out) });
  } catch (e: any) {
    if (e?.message?.startsWith("Selected")) {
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
      r.json({
        message: "Password reset successfully.",
        temporaryPassword: pass,
        temporary_password: pass,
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
