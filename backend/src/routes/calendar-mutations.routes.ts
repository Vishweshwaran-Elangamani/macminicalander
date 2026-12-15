import { Router, type Response } from "express";
import { existingBookingVmRouter } from "../services/existing-booking-vm.service.js";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import { ReservationModel } from "../models/user-workspace.models.js";
import {
  PracticeModel,
  StreamModel,
  CalendarPurposeModel,
} from "../models/organization.models.js";
import { UserModel } from "../models/user.model.js";
import { writeAuditLog } from "../services/audit.service.js";

export const calendarMutationsRouter = Router();
calendarMutationsRouter.use("/admin/full-calendar/bookings", existingBookingVmRouter);
type Actor = { userId: string; fullName?: string; email: string; role: string };
const actor = (response: Response) => response.locals.currentUser as Actor;
const value = (body: any, ...keys: string[]) => {
  for (const key of keys) {
    const item = body?.[key];
    if (item !== undefined && item !== null && item !== "") return item;
  }
  return undefined;
};
const text = (body: any, ...keys: string[]) =>
  String(value(body, ...keys) ?? "");
const bool = (body: any, ...keys: string[]) => {
  const item = value(body, ...keys);
  return item === true || item === 1 || item === "true";
};
const minutes = (time: string) => {
  const [hours, mins] = time.split(":").map(Number);
  return (hours || 0) * 60 + (mins || 0);
};

async function hydratedDto(item: any) {
  const [practice, stream, purpose, user] = await Promise.all([
    PracticeModel.findOne({ practiceId: item.practiceId }).lean(),
    StreamModel.findOne({ streamId: item.streamId }).lean(),
    CalendarPurposeModel.findOne({ purposeId: item.purposeId }).lean(),
    UserModel.findOne(
      { userId: item.bookedByUserId },
      { passwordHash: 0 },
    ).lean(),
  ]);
  const adminTeam =
    item.status === "ADMIN_TEAM" || item.streamId === "ADMIN_TEAM";
  const practiceName = adminTeam
    ? "Admin Team"
    : (practice?.name ?? "Unknown Practice");
  const streamName = adminTeam
    ? "All Streams"
    : (stream?.name ?? "Unknown Stream");
  const creatorName = user?.fullName ?? "Unknown creator";
  const creatorEmail = user?.email ?? "Email unavailable";
  const creatorRole =
    user?.role ??
    (adminTeam || item.status === "ADMIN_BOOKING" ? "ADMIN" : "USER");
  return {
    bookingId: item.reservationId,
    booking_id: item.reservationId,
    reservationId: item.reservationId,
    reservation_id: item.reservationId,
    bookingBatchId: item.bookingBatchId,
    bookingType: adminTeam ? "ADMIN_TEAM" : "STREAM",
    booking_type: adminTeam ? "ADMIN_TEAM" : "STREAM",
    bookedByUserId: item.bookedByUserId,
    practiceId: item.practiceId,
    practiceName,
    practice: { practiceId: item.practiceId, name: practiceName },
    streamId: item.streamId,
    streamName,
    stream: { streamId: item.streamId, name: streamName },
    purposeId: item.purposeId,
    purpose: purpose?.name ?? "Unknown Purpose",
    createdBy: {
      fullName: creatorName,
      email: creatorEmail,
      role: creatorRole,
    },
    bookedBy: { fullName: creatorName, email: creatorEmail },
    startDate: item.startDate,
    endDate: item.endDate,
    startTime: item.startTime,
    endTime: item.endTime,
    fullDay: item.fullDay,
    reason: item.reason,
    decisionReason: item.cancellationReason ?? null,
    status: item.status,
    isAdminBooking:
      creatorRole === "ADMIN" || creatorRole === "SUPERADMIN" || adminTeam,
    removedAt: item.removedAt ?? null,
    removedOpenForBooking: item.removedOpenForBooking ?? null,
      vmScheduledStartAt: item.vmScheduledStartAt ?? null,
      vmScheduledEndAt: item.vmScheduledEndAt ?? null,
      vmExecutionStatus: item.vmExecutionStatus ?? "SKIPPED",
      vms: [],
    overrideHistory: item.overrideHistory ?? [],
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

calendarMutationsRouter.use(requireAuthenticatedUser, requireAdmin);

calendarMutationsRouter.get(
  "/admin/full-calendar",
  async (request, response, next) => {
    try {
      const year =
        typeof request.query.year === "string" ? request.query.year : "";
      const month =
        typeof request.query.month === "string"
          ? request.query.month.padStart(2, "0")
          : "";
      const prefix = year && month ? `${year}-${month}` : "";
      const filter: any = {
        status: {
          $in: [
            "CONFIRMED",
            "ADMIN_TEAM",
            "ADMIN_BOOKING",
            "OVERRIDDEN",
            "REMOVED_BLOCKED",
          ],
        },
      };
      if (prefix) {
        filter.$or = [
          { startDate: { $regex: `^${prefix}` } },
          { endDate: { $regex: `^${prefix}` } },
        ];
      }
      const records = await ReservationModel.find(filter)
        .sort({ startDate: 1, startTime: 1 })
        .lean();
      const bookings = await Promise.all(records.map(hydratedDto));
      response.json({ bookings, reservations: bookings, events: bookings });
    } catch (error) {
      next(error);
    }
  },
);

async function updateBooking(request: any, response: any, next: any) {
  try {
    const current = actor(response);
    const id = String(request.params.id ?? "");
    const body = request.body ?? {};
    const item: any = await ReservationModel.findOne({
      reservationId: id,
      status: {
        $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING", "OVERRIDDEN"],
      },
    });
    if (!item) {
      response.status(404).json({ detail: "Active booking not found." });
      return;
    }
    const startDate = text(body, "startDate", "start_date") || item.startDate;
    const endDate = text(body, "endDate", "end_date") || startDate;
    const fullDay =
      value(body, "fullDay", "full_day") === undefined
        ? item.fullDay
        : bool(body, "fullDay", "full_day");
    const startTime = fullDay
      ? "00:00"
      : text(body, "startTime", "start_time") || item.startTime;
    const endTime = fullDay
      ? "23:59"
      : text(body, "endTime", "end_time") || item.endTime;
    const reason = text(body, "reason").trim();
    if (
      !startDate ||
      !endDate ||
      !reason ||
      startDate > endDate ||
      (!fullDay && minutes(startTime) >= minutes(endTime))
    ) {
      response
        .status(422)
        .json({ detail: "Valid dates, times, and a reason are required." });
      return;
    }
    const before = item.toObject();
    item.overrideHistory = [
      ...(Array.isArray(item.overrideHistory) ? item.overrideHistory : []),
      {
        changedAt: new Date(),
        changedBy: current.userId,
        previous: {
          startDate: item.startDate,
          endDate: item.endDate,
          startTime: item.startTime,
          endTime: item.endTime,
          fullDay: item.fullDay,
          reason: item.reason,
        },
      },
    ];
    item.startDate = startDate;
    item.endDate = endDate;
    item.startTime = startTime;
    item.endTime = endTime;
    item.fullDay = fullDay;
    item.reason = reason;
    item.status = item.status === "ADMIN_TEAM" ? "ADMIN_TEAM" : "OVERRIDDEN";
    await item.save();
    await writeAuditLog({
      actorUserId: current.userId,
      actorEmail: current.email,
      actorRole: current.role,
      action: "ADMIN_BOOKING_UPDATED",
      entityType: "RESERVATION",
      entityId: id,
      newValue: {
        previous: before,
        current: item.toObject(),
      },
      reason,
      result: "SUCCESS",
    });
    response.json({
      message: "Booking updated successfully.",
      booking: await hydratedDto(item.toObject()),
    });
  } catch (error) {
    next(error);
  }
}

async function removeBooking(request: any, response: any, next: any) {
  try {
    const current = actor(response);
    const id = String(request.params.id ?? "");
    const reason = text(request.body, "reason").trim();
    const open = bool(request.body, "openForBooking", "open_for_booking");
    if (reason.length < 3) {
      response.status(422).json({ detail: "Removal reason is required." });
      return;
    }
    const item: any = await ReservationModel.findOne({
      reservationId: id,
      status: {
        $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING", "OVERRIDDEN"],
      },
    });
    if (!item) {
      response.status(404).json({ detail: "Active booking not found." });
      return;
    }
    item.status = open ? "REMOVED_OPEN" : "REMOVED_BLOCKED";
    item.cancellationReason = reason;
    item.removedAt = new Date();
    item.removedOpenForBooking = open;
    await item.save();
    await writeAuditLog({
      actorUserId: current.userId,
      actorEmail: current.email,
      actorRole: current.role,
      action: open
        ? "ADMIN_BOOKING_REMOVED_RELEASED"
        : "ADMIN_BOOKING_REMOVED_BLOCKED",
      entityType: "RESERVATION",
      entityId: id,
      reason,
      newValue: item.toObject(),
      result: "SUCCESS",
    });
    response.json({
      message: open
        ? "Booking removed and slot released."
        : "Booking removed and slot kept blocked.",
      booking: await hydratedDto(item.toObject()),
    });
  } catch (error) {
    next(error);
  }
}

calendarMutationsRouter.put(
  "/admin/full-calendar/bookings/:id/override",
  updateBooking,
);
calendarMutationsRouter.post(
  "/admin/full-calendar/bookings/:id/remove",
  removeBooking,
);
calendarMutationsRouter.put("/admin/admin-team-calendar/:id", updateBooking);
calendarMutationsRouter.post(
  "/admin/admin-team-calendar/:id/remove",
  removeBooking,
);
