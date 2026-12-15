import { randomUUID } from "node:crypto";
import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import {
  requireAdmin,
  requireAuthenticatedUser,
  requireUser,
} from "../middleware/authentication.js";
import {
  ConflictPriorityModel,
  ConflictRequestModel,
} from "../models/conflict-request.models.js";
import { PracticeModel, StreamModel } from "../models/organization.models.js";
import { UserModel } from "../models/user.model.js";
import {
  ReservationModel,
  UserAssignmentModel,
} from "../models/user-workspace.models.js";
import { writeAuditLog } from "../services/audit.service.js";
import { processConflictEscalations } from "../services/conflict-escalation.service.js";
import { sendApplicationEmail } from "../services/application-email.service.js";

export const conflictRequestRouter = Router();
type Actor = { userId: string; fullName: string; email: string; role: string };
type Level = "PRIMARY" | "SECONDARY" | "TERTIARY" | null;
type Assignment = {
  practiceId: string;
  streamId: string;
  assignmentLevel: Level;
};
const actor = (response: Response) => response.locals.currentUser as Actor;
const OPEN = ["PENDING_TEAM", "PENDING_BOOKED_TEAM", "ESCALATED_TO_ADMIN"];
const TEAM_PENDING = ["PENDING_TEAM", "PENDING_BOOKED_TEAM"];
const createSchema = z.object({
  bookingId: z.string().min(1),
  requesterPracticeId: z.string().min(1),
  requesterStreamId: z.string().min(1),
  requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  requestedEndTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  priorityId: z.string().min(1),
  notes: z.string().trim().min(5).max(1000),
});
const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  note: z.string().trim().min(3).max(1000),
  lateApprovalAcknowledged: z.boolean().optional().default(false),
});
const prioritySchema = z.object({
  priorityId: z.string().optional(),
  name: z.string().trim().min(2).max(60),
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .transform((v) => v.toUpperCase()),
  score: z.coerce.number().int().min(1).max(100),
  responseMinutes: z.coerce.number().int().min(1).max(1440),
  finalDecisionBufferMinutes: z.coerce
    .number()
    .int()
    .min(0)
    .max(240)
    .default(5),
  enabled: z.coerce.boolean().default(true),
});
const mins = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const localDate = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const assignmentRows = (doc: any): Assignment[] =>
  Array.isArray(doc?.assignments) && doc.assignments.length
    ? doc.assignments.map((x: any) => ({
        practiceId: String(x.practiceId ?? ""),
        streamId: String(x.streamId ?? ""),
        assignmentLevel: ["PRIMARY", "SECONDARY", "TERTIARY"].includes(
          x.assignmentLevel,
        )
          ? x.assignmentLevel
          : null,
      }))
    : (doc?.streamIds ?? []).map((streamId: string, index: number) => ({
        practiceId: doc?.practiceIds?.[index] ?? doc?.practiceIds?.[0] ?? "",
        streamId,
        assignmentLevel: null,
      }));

async function defaults(userId: string) {
  if (await ConflictPriorityModel.exists({})) return;
  await ConflictPriorityModel.insertMany([
    {
      priorityId: randomUUID(),
      name: "High",
      code: "HIGH",
      score: 70,
      responseMinutes: 25,
      finalDecisionBufferMinutes: 5,
      enabled: true,
      createdBy: userId,
    },
    {
      priorityId: randomUUID(),
      name: "Medium",
      code: "MEDIUM",
      score: 50,
      responseMinutes: 60,
      finalDecisionBufferMinutes: 5,
      enabled: true,
      createdBy: userId,
    },
    {
      priorityId: randomUUID(),
      name: "Low",
      code: "LOW",
      score: 20,
      responseMinutes: 120,
      finalDecisionBufferMinutes: 5,
      enabled: true,
      createdBy: userId,
    },
  ]);
}

async function recipients(
  practiceId: string,
  streamId: string,
  ownerUserId: string,
) {
  const docs = await UserAssignmentModel.find({ userId: { $ne: null } }).lean();
  const byLevel = new Map<string, string>();
  for (const doc of docs as any[])
    for (const row of assignmentRows(doc)) {
      if (
        row.practiceId === practiceId &&
        row.streamId === streamId &&
        row.assignmentLevel &&
        !byLevel.has(row.assignmentLevel)
      )
        byLevel.set(row.assignmentLevel, doc.userId);
    }
  const primaryUserId = byLevel.get("PRIMARY") ?? null;
  const secondaryUserId = byLevel.get("SECONDARY") ?? null;
  const tertiaryUserId = byLevel.get("TERTIARY") ?? null;
  return {
    primaryUserId,
    secondaryUserId,
    tertiaryUserId,
    participantUserIds: [
      ...new Set(
        [ownerUserId, primaryUserId, secondaryUserId, tertiaryUserId].filter(
          (x): x is string => Boolean(x),
        ),
      ),
    ],
  };
}

async function dto(item: any) {
  const ids = [
    ...new Set(
      [
        item.requesterUserId,
        item.bookingOwnerUserId,
        ...(item.participantUserIds ?? []),
        item.decidedByUserId,
      ].filter(Boolean),
    ),
  ];
  const [users, rp, rs, bp, bs] = await Promise.all([
    UserModel.find({ userId: { $in: ids } }).lean(),
    PracticeModel.findOne({ practiceId: item.requesterPracticeId }).lean(),
    StreamModel.findOne({ streamId: item.requesterStreamId }).lean(),
    PracticeModel.findOne({ practiceId: item.bookingPracticeId }).lean(),
    StreamModel.findOne({ streamId: item.bookingStreamId }).lean(),
  ]);
  const map = new Map(
    users.map((u: any) => [
      u.userId,
      { userId: u.userId, fullName: u.fullName, email: u.email, role: u.role },
    ]),
  );
  return {
    ...item,
    requester: map.get(item.requesterUserId) ?? null,
    bookingOwner: map.get(item.bookingOwnerUserId) ?? null,
    participants: (item.participantUserIds ?? [])
      .map((id: string) => map.get(id))
      .filter(Boolean),
    requesterPractice: {
      practiceId: item.requesterPracticeId,
      name: rp?.name ?? "Unknown Practice",
    },
    requesterStream: {
      streamId: item.requesterStreamId,
      name: rs?.name ?? "Unknown Stream",
    },
    bookingPractice: {
      practiceId: item.bookingPracticeId,
      name: bp?.name ?? "Unknown Practice",
    },
    bookingStream: {
      streamId: item.bookingStreamId,
      name: bs?.name ?? "Unknown Stream",
    },
    decidedBy: item.decidedByUserId
      ? (map.get(item.decidedByUserId) ?? null)
      : null,
  };
}

async function transfer(item: any) {
  const booking: any = await ReservationModel.findOne({
    reservationId: item.bookingId,
    status: { $in: ["CONFIRMED", "OVERRIDDEN", "ADMIN_BOOKING"] },
  });
  if (!booking) throw new Error("The occupied booking is no longer active.");
  const now = new Date();
  const requestedStartAt = new Date(`${item.requestedDate}T${item.requestedStartTime}:00`);
  const requestedEndAt = new Date(`${item.requestedDate}T${item.requestedEndTime}:00`);
  if (now >= requestedEndAt) {
    throw new Error("The requested interval has already ended.");
  }
  let approvedStart = item.requestedStartTime;
  if (now > requestedStartAt) {
    const effectiveStart = new Date(now);
    if (effectiveStart.getSeconds() !== 0 || effectiveStart.getMilliseconds() !== 0) {
      effectiveStart.setMinutes(effectiveStart.getMinutes() + 1);
    }
    effectiveStart.setSeconds(0, 0);
    if (effectiveStart >= requestedEndAt) {
      throw new Error("No remaining booking time is available for approval.");
    }
    approvedStart = `${String(effectiveStart.getHours()).padStart(2, "0")}:${String(effectiveStart.getMinutes()).padStart(2, "0")}`;
  }
  if (mins(approvedStart) >= mins(item.requestedEndTime))
    throw new Error("The requested interval has already ended.");
  const originalStart = booking.fullDay ? 0 : mins(booking.startTime),
    originalEnd = booking.fullDay ? 1439 : mins(booking.endTime);
  const reqStart = mins(approvedStart),
    reqEnd = mins(item.requestedEndTime);
  const kept: Array<{ startTime: string; endTime: string }> = [];
  if (reqStart > originalStart)
    kept.push({
      startTime: booking.fullDay ? "00:00" : booking.startTime,
      endTime: approvedStart,
    });
  if (reqEnd < originalEnd)
    kept.push({
      startTime: item.requestedEndTime,
      endTime: booking.fullDay ? "23:59" : booking.endTime,
    });
  if (!kept.length) {
    booking.status = "REMOVED";
    booking.removedAt = new Date();
    booking.removedOpenForBooking = true;
    await booking.save();
  } else {
    const firstKeptSlot = kept[0];

    if (!firstKeptSlot) {
      throw new Error("Unable to preserve remaining booking time.");
    }

    booking.fullDay = false;
    booking.startTime = firstKeptSlot.startTime;
    booking.endTime = firstKeptSlot.endTime;

    await booking.save();

    for (const slot of kept.slice(1)) {
      const clone = booking.toObject();
      delete clone._id;
      delete clone.createdAt;
      delete clone.updatedAt;
      await ReservationModel.create({
        ...clone,
        reservationId: randomUUID(),
        startTime: slot.startTime,
        endTime: slot.endTime,
      });
    }
  }
  const created: any = await ReservationModel.create({
    reservationId: randomUUID(),
    bookingBatchId: randomUUID(),
    bookedByUserId: item.requesterUserId,
    practiceId: item.requesterPracticeId,
    streamId: item.requesterStreamId,
    purposeId: booking.purposeId,
    startDate: item.requestedDate,
    endDate: item.requestedDate,
    startTime: approvedStart,
    endTime: item.requestedEndTime,
    fullDay: false,
    reason: `Approved conflict request: ${item.notes}`,
    status: "CONFIRMED",
    approvedVmIds: [],
    sourceConflictRequestId: item.conflictRequestId,
    conflictGrantedByUserId: item.bookingOwnerUserId,
    conflictOriginalReservationId: item.bookingId,
  });
  return created.reservationId as string;
}

conflictRequestRouter.get(
  "/api/conflict-priorities",
  requireAuthenticatedUser,
  async (_q: Request, r: Response, n: NextFunction) => {
    try {
      await defaults(actor(r).userId);
      r.json({
        priorities: await ConflictPriorityModel.find({ enabled: true })
          .sort({ score: -1 })
          .lean(),
      });
    } catch (e) {
      n(e);
    }
  },
);
conflictRequestRouter.get(
  "/api/admin/conflict-priorities",
  requireAuthenticatedUser,
  requireAdmin,
  async (_q: Request, r: Response, n: NextFunction) => {
    try {
      await defaults(actor(r).userId);
      r.json({
        priorities: await ConflictPriorityModel.find()
          .sort({ score: -1 })
          .lean(),
      });
    } catch (e) {
      n(e);
    }
  },
);
conflictRequestRouter.post(
  "/api/admin/conflict-priorities",
  requireAuthenticatedUser,
  requireAdmin,
  async (q: Request, r: Response, n: NextFunction) => {
    try {
      const b = prioritySchema.parse(q.body),
        a = actor(r);
      const p = b.priorityId
        ? await ConflictPriorityModel.findOneAndUpdate(
            { priorityId: b.priorityId },
            { $set: { ...b, updatedBy: a.userId } },
            { new: true, runValidators: true },
          )
        : await ConflictPriorityModel.create({
            ...b,
            priorityId: randomUUID(),
            createdBy: a.userId,
          });
      r.json({ message: "Conflict priority saved successfully.", priority: p });
    } catch (e) {
      n(e);
    }
  },
);

conflictRequestRouter.post(
  "/api/user/conflict-requests",
  requireAuthenticatedUser,
  requireUser,
  async (q: Request, r: Response, n: NextFunction) => {
    try {
      await processConflictEscalations();
      const b = createSchema.parse(q.body),
        a = actor(r);
      const booking: any = await ReservationModel.findOne({
        reservationId: b.bookingId,
        status: { $in: ["CONFIRMED", "OVERRIDDEN", "ADMIN_BOOKING"] },
      }).lean();
      if (!booking) {
        r.status(404).json({ detail: "Active occupied booking not found." });
        return;
      }
      if (booking.bookedByUserId === a.userId) {
        r.status(409).json({ detail: "You cannot request your own booking." });
        return;
      }
      const requestDoc: any = await UserAssignmentModel.findOne({
        userId: a.userId,
      }).lean();
      const assigned = assignmentRows(requestDoc).some(
        (x) =>
          x.practiceId === b.requesterPracticeId &&
          x.streamId === b.requesterStreamId,
      );
      if (!assigned) {
        r.status(403).json({
          detail:
            "The selected Practice and Stream are not assigned to this User.",
        });
        return;
      }
      if (b.requesterStreamId === booking.streamId) {
        r.status(422).json({ detail: "Users from the same Stream cannot raise conflict requests against each other.", code: "SAME_STREAM_CONFLICT_NOT_ALLOWED" });
        return;
      }
      const start = mins(b.requestedStartTime),
        end = mins(b.requestedEndTime),
        bookedStart = booking.fullDay ? 0 : mins(booking.startTime),
        bookedEnd = booking.fullDay ? 1439 : mins(booking.endTime);
      if (start < bookedStart || end > bookedEnd || start >= end) {
        r.status(422).json({
          detail: `Requested time must be inside ${booking.fullDay ? "00:00" : booking.startTime} to ${booking.fullDay ? "23:59" : booking.endTime}.`,
        });
        return;
      }
      if (end - start < 60) {
        r.status(422).json({ detail: "A conflict request must be at least 1 hour (60 minutes).", code: "MINIMUM_ONE_HOUR_REQUIRED" });
        return;
      }
      if (booking.sourceConflictRequestId) {
        r.status(409).json({ detail: "This interval was assigned through an approved conflict request and cannot receive another conflict request.", code: "TRANSFERRED_SLOT_CONFLICT_LOCKED" });
        return;
      }
      const priority: any = await ConflictPriorityModel.findOne({
        priorityId: b.priorityId,
        enabled: true,
      }).lean();
      if (!priority) {
        r.status(422).json({ detail: "Selected priority is unavailable." });
        return;
      }
      const today = localDate();
      const now = new Date();
      const endAt = new Date(`${b.requestedDate}T${b.requestedEndTime}:00`);
      const startAt = new Date(`${b.requestedDate}T${b.requestedStartTime}:00`);
      if (endAt.getTime() <= now.getTime()) {
        r.status(422).json({
          detail: "The requested interval has already ended.",
        });
        return;
      }
      // Future interval uses its start cutoff. Ongoing/full-day interval uses its end cutoff so remaining time can still be requested.
      const referenceAt =
        b.requestedDate === today && startAt.getTime() <= now.getTime()
          ? endAt
          : startAt;
      const available =
        Math.floor((referenceAt.getTime() - now.getTime()) / 60000) -
        priority.finalDecisionBufferMinutes;
      if (available <= 0) {
        r.status(422).json({
          detail:
            "Not enough remaining time before the requested interval ends. Choose a later end time or a smaller final-decision buffer.",
        });
        return;
      }
      const effective = Math.max(
        1,
        Math.min(priority.responseMinutes, available),
      );
      const escalationDueAt = new Date(now.getTime() + effective * 60_000);
      if (
        await ConflictRequestModel.exists({
          bookingId: b.bookingId,
          requesterUserId: a.userId,
          requestedDate: b.requestedDate,
          status: { $in: OPEN },
        })
      ) {
        r.status(409).json({
          detail: "You already have an active request for this booking date.",
        });
        return;
      }
      const rec = await recipients(
          booking.practiceId,
          booking.streamId,
          booking.bookedByUserId,
        ),
        created: any = await ConflictRequestModel.create({
          conflictRequestId: randomUUID(),
          bookingId: b.bookingId,
          requesterUserId: a.userId,
          bookingOwnerUserId: booking.bookedByUserId,
          requesterPracticeId: b.requesterPracticeId,
          requesterStreamId: b.requesterStreamId,
          bookingPracticeId: booking.practiceId,
          bookingStreamId: booking.streamId,
          requestedDate: b.requestedDate,
          requestedStartTime: b.requestedStartTime,
          requestedEndTime: b.requestedEndTime,
          priorityId: priority.priorityId,
          priorityName: priority.name,
          priorityScore: priority.score,
          configuredResponseMinutes: priority.responseMinutes,
          effectiveResponseMinutes: effective,
          finalDecisionBufferMinutes: priority.finalDecisionBufferMinutes,
          notes: b.notes,
          ...rec,
          status: "PENDING_TEAM",
          receivedAt: now,
          requestedStartAt: startAt,
          escalationDueAt,
          escalateAt: escalationDueAt,
          expiresAt: endAt,
          history: [
            {
              action: "CREATED",
              actorUserId: a.userId,
              actorRole: a.role,
              note: "Sent to booking owner and Primary, Secondary and Tertiary members of the booked team.",
              at: now,
            },
          ],
        });
      await writeAuditLog({
        actorUserId: a.userId,
        actorEmail: a.email,
        actorRole: a.role,
        action: "CONFLICT_REQUEST_CREATED",
        entityType: "CONFLICT_REQUEST",
        entityId: created.conflictRequestId,
        newValue: b,
        result: "SUCCESS",
      });
      r.status(201).json({
        message: "Conflict request sent successfully.",
        request: await dto(created.toObject()),
      });
    } catch (e) {
      n(e);
    }
  },
);

conflictRequestRouter.get(
  "/api/user/conflict-requests",
  requireAuthenticatedUser,
  requireUser,
  async (q: Request, r: Response, n: NextFunction) => {
    try {
      await processConflictEscalations();
      const a = actor(r),
        box = q.query.box === "sent" ? "sent" : "received";
      const rows = await ConflictRequestModel.find(
        box === "sent"
          ? { requesterUserId: a.userId }
          : { participantUserIds: a.userId },
      )
        .sort({ priorityScore: -1, createdAt: -1 })
        .lean();
      r.json({ requests: await Promise.all(rows.map(dto)) });
    } catch (e) {
      n(e);
    }
  },
);
conflictRequestRouter.get(
  "/api/user/conflict-requests/booking/:bookingId/status",
  requireAuthenticatedUser,
  requireUser,
  async (q: Request, r: Response, n: NextFunction) => {
    try {
      await processConflictEscalations();
      const reservation: any = await ReservationModel.findOne({ reservationId: q.params.bookingId }).lean();
      const conflictRequestLocked = Boolean(reservation?.sourceConflictRequestId);
      const latest: any = await ConflictRequestModel.findOne({
        bookingId: q.params.bookingId,
        requesterUserId: actor(r).userId,
      })
        .sort({ createdAt: -1 })
        .lean();
      r.json({
        active: Boolean(latest && OPEN.includes(latest.status)),
        alreadyRequested: Boolean(latest),
        conflictRequestLocked,
        conflictRequestLockedReason: conflictRequestLocked ? "This interval was already assigned through an approved conflict request and cannot be requested again." : null,
        request: latest ? await dto(latest) : null,
      });
    } catch (e) {
      n(e);
    }
  },
);
conflictRequestRouter.get(
  "/api/admin/conflict-requests",
  requireAuthenticatedUser,
  requireAdmin,
  async (_q: Request, r: Response, n: NextFunction) => {
    try {
      await processConflictEscalations();
      const rows = await ConflictRequestModel.find()
        .sort({ priorityScore: -1, createdAt: -1 })
        .lean();
      r.json({ requests: await Promise.all(rows.map(dto)) });
    } catch (e) {
      n(e);
    }
  },
);

async function decide(
  q: Request,
  r: Response,
  n: NextFunction,
  admin: boolean,
) {
  try {
    await processConflictEscalations();
    const b = decisionSchema.parse(q.body),
      a = actor(r),
      item: any = await ConflictRequestModel.findOne({
        conflictRequestId: q.params.id,
        status: { $in: OPEN },
      });
    if (!item) {
      r.status(404).json({ detail: "Active request not found." });
      return;
    }
    if (admin) {
      if (item.status !== "ESCALATED_TO_ADMIN") {
        r.status(409).json({
          detail: "This request has not escalated to Admin.",
        });
        return;
      }
    } else if (
      !TEAM_PENDING.includes(item.status) ||
      !item.participantUserIds.includes(a.userId)
    ) {
      r.status(403).json({
        detail:
          "Only the booking owner or Primary, Secondary or Tertiary member of the booked team can decide.",
      });
      return;
    }
    const decisionTime = new Date();
    const requestedStart = item.requestedStartAt
      ? new Date(item.requestedStartAt)
      : new Date(`${item.requestedDate}T${item.requestedStartTime}:00`);
    const requestedEnd = new Date(`${item.requestedDate}T${item.requestedEndTime}:00`);
    const lateAdminApproval = admin && b.decision === "APPROVED" && decisionTime >= requestedStart;
    if (b.decision === "APPROVED" && decisionTime >= requestedEnd) {
      r.status(409).json({
        code: "REQUEST_INTERVAL_ENDED",
        detail: "The requested booking end time has passed. Approval is no longer available.",
      });
      return;
    }
    if (lateAdminApproval && !b.lateApprovalAcknowledged) {
      r.status(422).json({
        code: "LATE_APPROVAL_ACKNOWLEDGEMENT_REQUIRED",
        detail: "The requested booking has already started. Check the acknowledgment before approving the remaining time.",
      });
      return;
    }
    let approvedReservationId: null | string = null;
    if (b.decision === "APPROVED") approvedReservationId = await transfer(item);
    item.status = b.decision;
    item.decision = b.decision;
    item.decisionNote = b.note;
    item.decidedAt = decisionTime;
    item.resolvedAt = decisionTime;
    item.closedAt = decisionTime;
    item.decidedByUserId = a.userId;
    item.approvedReservationId = approvedReservationId;
    item.history.push({
      action: b.decision,
      actorUserId: a.userId,
      actorRole: a.role,
      note: lateAdminApproval
        ? `${b.note} [Admin acknowledged that the booking had started; only remaining time approved.]`
        : b.note,
      at: decisionTime,
    });
    await item.save();
    r.json({
      message: `Conflict request ${b.decision.toLowerCase()} successfully.`,
      request: await dto(item.toObject()),
    });
  } catch (e) {
    n(e);
  }
}
conflictRequestRouter.post(
  "/api/user/conflict-requests/:id/decision",
  requireAuthenticatedUser,
  requireUser,
  (q, r, n) => void decide(q, r, n, false),
);
conflictRequestRouter.post(
  "/api/admin/conflict-requests/:id/decision",
  requireAuthenticatedUser,
  requireAdmin,
  (q, r, n) => void decide(q, r, n, true),
);
