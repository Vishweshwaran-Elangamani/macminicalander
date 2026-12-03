import { ConflictRequestModel } from "../models/conflict-request.models.js";

let timer: NodeJS.Timeout | null = null;
let running = false;
const TEAM_PENDING = ["PENDING_TEAM", "PENDING_BOOKED_TEAM"];

export async function processConflictEscalations(
  now = new Date(),
): Promise<void> {
  if (running) return;
  running = true;
  try {
    await ConflictRequestModel.updateMany(
      {
        status: { $in: TEAM_PENDING },
        escalateAt: { $lte: now },
        expiresAt: { $gt: now },
      },
      {
        $set: {
          status: "ESCALATED_TO_ADMIN",
          escalatedAt: now,
          escalatedToAdminAt: now,
        },
        $push: {
          history: {
            action: "ESCALATED_TO_ADMIN",
            actorRole: "SYSTEM",
            note: "No booking owner or booked-team member responded within the effective SLA.",
            at: now,
          },
        },
      },
    );
    await ConflictRequestModel.updateMany(
      {
        status: { $in: [...TEAM_PENDING, "ESCALATED_TO_ADMIN"] },
        expiresAt: { $lte: now },
      },
      {
        $set: {
          status: "EXPIRED",
          decidedAt: now,
          decisionNote: "Requested end time reached before resolution.",
        },
        $push: {
          history: {
            action: "EXPIRED",
            actorRole: "SYSTEM",
            note: "Requested end time reached before resolution.",
            at: now,
          },
        },
      },
    );
  } finally {
    running = false;
  }
}

export function startConflictEscalationScheduler(): void {
  if (timer) return;
  void processConflictEscalations();
  timer = setInterval(() => void processConflictEscalations(), 30_000);
  timer.unref();
}
