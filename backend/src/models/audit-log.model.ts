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
