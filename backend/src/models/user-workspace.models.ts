import { Schema, model } from "mongoose";

export const ASSIGNMENT_LEVELS = ["PRIMARY", "SECONDARY", "TERTIARY"] as const;

const assignmentSchema = new Schema(
  {
    assignmentId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true },
    practiceIds: { type: [String], default: [] },
    streamIds: { type: [String], default: [] },
    assignments: {
      type: [{
        practiceId: { type: String, required: true },
        streamId: { type: String, required: true },
        assignmentLevel: { type: String, enum: ASSIGNMENT_LEVELS, default: null },
        _id: false,
      }],
      default: [],
    },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true, collection: "userAssignments" },
);
assignmentSchema.index({ userId: 1 }, { unique: true });

const reservationSchema = new Schema(
  {
    reservationId: { type: String, required: true, unique: true, index: true },
    bookingBatchId: { type: String, required: true, index: true },
    bookedByUserId: { type: String, required: true, index: true },
    practiceId: { type: String, required: true, index: true },
    streamId: { type: String, required: true, index: true },
    purposeId: { type: String, required: true, index: true },
    startDate: { type: String, required: true, index: true },
    endDate: { type: String, required: true, index: true },
    startTime: { type: String, default: "00:00" },
    endTime: { type: String, default: "23:59" },
    fullDay: { type: Boolean, default: true },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: [
        "CONFIRMED",
        "CANCELLED",
        "REMOVED",
        "ADMIN_TEAM",
        "ADMIN_BOOKING",
        "REMOVED_BLOCKED",
        "REMOVED_OPEN",
        "OVERRIDDEN",
      ],
      default: "CONFIRMED",
      index: true,
    },
    cancellationReason: { type: String, default: null },
    removedAt: { type: Date, default: null },
    removedOpenForBooking: { type: Boolean, default: null },
    overrideHistory: { type: [Schema.Types.Mixed], default: [] },
    cancelledAt: { type: Date, default: null },
    approvedVmIds: { type: [String], default: [] },
    vmScheduledStartAt: { type: Date, default: null, index: true },
    vmScheduledEndAt: { type: Date, default: null, index: true },
    vmExecutionStatus: { type: String, enum: ["PENDING", "RUNNING", "SUCCEEDED", "FAILED", "RETRY", "SKIPPED"], default: "PENDING", index: true },
    vmExecutionCurrentCommand: { type: Number, default: 0 },
    vmExecutionStartedAt: { type: Date, default: null },
    vmExecutionFinishedAt: { type: Date, default: null },
    vmExecutionUpdatedAt: { type: Date, default: null },
    vmExecutionError: { type: String, default: null },
    sourceConflictRequestId: { type: String, default: null, index: true },
    conflictGrantedByUserId: { type: String, default: null, index: true },
    conflictOriginalReservationId: { type: String, default: null },
  },
  { timestamps: true, collection: "reservations" },
);
reservationSchema.index({ streamId: 1, startDate: 1, endDate: 1, status: 1 });
reservationSchema.index({ bookedByUserId: 1, status: 1, startDate: 1 });

export const UserAssignmentModel = model("UserAssignment", assignmentSchema);
export const ReservationModel = model("Reservation", reservationSchema);
