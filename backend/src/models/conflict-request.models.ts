import { Schema, model } from "mongoose";

const prioritySchema = new Schema(
  {
    priorityId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    score: { type: Number, required: true, min: 1, max: 100 },
    responseMinutes: { type: Number, required: true, min: 1, max: 1440 },
    finalDecisionBufferMinutes: {
      type: Number,
      required: true,
      min: 0,
      max: 240,
      default: 5,
    },
    enabled: { type: Boolean, default: true, index: true },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true, collection: "conflictPriorities" },
);

const historySchema = new Schema(
  {
    action: {
      type: String,
      required: true,
    },
    actorUserId: {
      type: String,
      default: null,
    },
    actorRole: {
      type: String,
      default: null,
    },
    note: {
      type: String,
      default: null,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: false,
  },
);

const requestSchema = new Schema(
  {
    conflictRequestId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    bookingId: { type: String, required: true, index: true },
    requesterUserId: { type: String, required: true, index: true },
    bookingOwnerUserId: { type: String, required: true, index: true },
    requesterPracticeId: { type: String, required: true, index: true },
    requesterStreamId: { type: String, required: true, index: true },
    bookingPracticeId: { type: String, required: true, index: true },
    bookingStreamId: { type: String, required: true, index: true },
    requestedDate: { type: String, required: true, index: true },
    requestedStartTime: { type: String, required: true },
    requestedEndTime: { type: String, required: true },
    priorityId: { type: String, required: true },
    priorityName: { type: String, required: true },
    priorityScore: { type: Number, required: true, index: true },
    configuredResponseMinutes: { type: Number, required: true },
    effectiveResponseMinutes: { type: Number, required: true },
    finalDecisionBufferMinutes: { type: Number, required: true },
    notes: { type: String, required: true, trim: true, maxlength: 1000 },
    primaryUserId: { type: String, default: null },
    secondaryUserId: { type: String, default: null },
    tertiaryUserId: { type: String, default: null },
    participantUserIds: { type: [String], default: [], index: true },
    status: {
      type: String,
      enum: [
        "PENDING_TEAM",
        "PENDING_BOOKED_TEAM",
        "ESCALATED_TO_ADMIN",
        "APPROVED",
        "REJECTED",
        "WITHDRAWN",
        "EXPIRED",
      ],
      default: "PENDING_TEAM",
      index: true,
    },
    receivedAt: { type: Date, required: true, default: Date.now, index: true },
    requestedStartAt: { type: Date, required: true, index: true },
    escalationDueAt: { type: Date, required: true, index: true },
    escalateAt: { type: Date, required: true, index: true },
    expiresAt: { type: Date, required: true, index: true },
    escalatedAt: { type: Date, default: null },
    escalatedToAdminAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    decidedByUserId: { type: String, default: null },
    decision: {
      type: String,
      enum: ["APPROVED", "REJECTED", null],
      default: null,
    },
    decisionNote: { type: String, default: null },
    approvedReservationId: { type: String, default: null },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true, collection: "conflictRequests" },
);
requestSchema.index({ status: 1, escalateAt: 1 });
requestSchema.index({ requesterUserId: 1, createdAt: -1 });
requestSchema.index({ participantUserIds: 1, status: 1, createdAt: -1 });

export const ConflictPriorityModel = model<any>(
  "ConflictPriority",
  prioritySchema,
);

export const ConflictRequestModel = model<any>(
  "ConflictRequest",
  requestSchema,
);
