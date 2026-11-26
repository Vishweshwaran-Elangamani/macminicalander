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
