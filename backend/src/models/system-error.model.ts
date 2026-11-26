import { Schema, model } from "mongoose";

const systemErrorSchema = new Schema(
  {
    errorId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    source: {
      type: String,
      required: true,
      index: true,
    },

    severity: {
      type: String,
      enum: ["INFO", "WARNING", "ERROR", "CRITICAL"],
      required: true,
      index: true,
    },

    errorType: {
      type: String,
      required: true,
      index: true,
    },

    message: {
      type: String,
      required: true,
    },

    technicalDetails: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: ["OPEN", "RESOLVED", "IGNORED"],
      default: "OPEN",
      index: true,
    },

    firstSeenAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    lastSeenAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },

    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1,
    },

    resolutionNote: {
      type: String,
      default: null,
    },

    resolvedAt: {
      type: Date,
      default: null,
    },

    resolvedBy: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "systemErrors",
  },
);

systemErrorSchema.index({
  status: 1,
  severity: 1,
  lastSeenAt: -1,
});

export const SystemErrorModel = model("SystemError", systemErrorSchema);
