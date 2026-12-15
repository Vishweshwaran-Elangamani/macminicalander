import { randomUUID } from "node:crypto";
import { resolveVmSchedule } from "../services/vm-schedule-validation.service.js";
import { Router, type Response } from "express";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import {
  CalendarPurposeModel,
  PracticeModel,
  StreamModel,
  TemplateModel,
} from "../models/organization.models.js";
import { ReservationModel } from "../models/user-workspace.models.js";

export const adminCalendarFinalRouter = Router();
type Actor = { userId: string; email: string; role: string };
const current = (r: Response) => r.locals.currentUser as Actor;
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
  const v = value(body, ...keys);
  return v === true || v === 1 || v === "true";
};
const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
function dates(start: string, end: string) {
  const result: string[] = [];
  for (
    let d = new Date(`${start}T00:00:00Z`), last = new Date(`${end}T00:00:00Z`);
    d <= last;
    d.setUTCDate(d.getUTCDate() + 1)
  )
    result.push(d.toISOString().slice(0, 10));
  return result;
}
function dto(item: any) {
  return {
    reservationId: item.reservationId,
    reservation_id: item.reservationId,
    bookingId: item.reservationId,
    booking_id: item.reservationId,
    bookingBatchId: item.bookingBatchId,
    booking_batch_id: item.bookingBatchId,
    bookedByUserId: item.bookedByUserId,
    booked_by_user_id: item.bookedByUserId,
    practiceId: item.practiceId,
    practice_id: item.practiceId,
    streamId: item.streamId,
    stream_id: item.streamId,
    fabricId: item.streamId,
    fabric_id: item.streamId,
    purposeId: item.purposeId,
    purpose_id: item.purposeId,
    startDate: item.startDate,
    start_date: item.startDate,
    endDate: item.endDate,
    end_date: item.endDate,
    startTime: item.startTime,
    start_time: item.startTime,
    endTime: item.endTime,
    end_time: item.endTime,
    fullDay: item.fullDay,
    full_day: item.fullDay,
    reason: item.reason,
    status: item.status,
    approvedVmIds: item.approvedVmIds ?? [],
    template_ids: item.approvedVmIds ?? [],
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}
async function purposeId(body: any) {
  const requested = text(body, "purposeId", "purpose_id", "purpose");
  if (!requested) return "";
  const byId = await CalendarPurposeModel.findOne({
    purposeId: requested,
    status: "ACTIVE",
  }).lean();
  if (byId) return byId.purposeId;
  const byName = await CalendarPurposeModel.findOne({
    name: requested,
    status: "ACTIVE",
  }).lean();
  return byName?.purposeId ?? "";
}
async function conflicts(
  streamId: string | undefined,
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string,
  fullDay: boolean,
) {
  const query: any = {
    status: { $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  };
  if (streamId) query.streamId = streamId;
  const items = await ReservationModel.find(query).lean();
  return items.filter(
    (item: any) =>
      fullDay ||
      item.fullDay ||
      (minutes(startTime) < minutes(item.endTime) &&
        minutes(endTime) > minutes(item.startTime)),
  );
}
function daysResponse(startDate: string, endDate: string, items: any[]) {
  const days = dates(startDate, endDate).map((date) => {
    const matches = items.filter(
      (item) => item.startDate <= date && item.endDate >= date,
    );
    const occupiedSlots = matches.map((item) => ({
      startTime: item.startTime,
      start_time: item.startTime,
      endTime: item.endTime,
      end_time: item.endTime,
      fullDay: item.fullDay,
      full_day: item.fullDay,
      bookingId: item.reservationId,
      booking_id: item.reservationId,
      reason: item.reason,
    }));
    return {
      date,
      available: matches.length === 0,
      isAvailable: matches.length === 0,
      is_available: matches.length === 0,
      occupied: occupiedSlots,
      conflicts: matches.map(dto),
      bookings: matches.map(dto),
      occupiedSlots,
      occupied_slots: occupiedSlots,
    };
  });
  return {
    available: items.length === 0,
    isAvailable: items.length === 0,
    is_available: items.length === 0,
    days,
    conflicts: items.map(dto),
    occupiedBookings: items.map(dto),
    occupied_bookings: items.map(dto),
  };
}

adminCalendarFinalRouter.use(requireAuthenticatedUser, requireAdmin);

adminCalendarFinalRouter.get(
  "/calendar-stream-options/:streamId",
  async (req, res, next) => {
    try {
      const streamId = String(req.params.streamId ?? "");
      const stream: any = await StreamModel.findOne({
        streamId,
        status: "ACTIVE",
      }).lean();
      if (!stream) {
        res.status(404).json({ detail: "Active Stream not found." });
        return;
      }
      const [practice, templates] = await Promise.all([
        PracticeModel.findOne({ practiceId: stream.practiceId }).lean(),
        TemplateModel.find({ streamId, enabled: true })
          .sort({ displayName: 1 })
          .lean(),
      ]);
      const vms = templates.map((item: any) => ({
        templateId: item.templateId,
        template_id: item.templateId,
        approvedVmId: item.templateId,
        approved_vm_id: item.templateId,
        displayName: item.displayName,
        display_name: item.displayName,
        name: item.displayName,
        vmName: item.expectedVmName ?? item.displayName,
        vm_name: item.expectedVmName ?? item.displayName,
        expectedVmName: item.expectedVmName ?? null,
        expected_vm_name: item.expectedVmName ?? null,
        terraformFolder: item.terraformFolder ?? null,
        terraform_folder: item.terraformFolder ?? null,
        enabled: item.enabled,
      }));
      res.json({
        stream: {
          streamId,
          stream_id: streamId,
          fabricId: streamId,
          fabric_id: streamId,
          practiceId: stream.practiceId,
          practice_id: stream.practiceId,
          name: stream.name,
          practiceName: (practice as any)?.name ?? "",
          practice_name: (practice as any)?.name ?? "",
        },

        streamId,
        stream_id: streamId,
        fabricId: streamId,
        fabric_id: streamId,
        practiceId: stream.practiceId,
        practice_id: stream.practiceId,
        practiceName: (practice as any)?.name ?? "",
        practice_name: (practice as any)?.name ?? "",
        streamName: stream.name,
        stream_name: stream.name,
        vms,
        approvedVms: vms,
        approved_vms: vms,
        templates: vms,
      });
    } catch (e) {
      next(e);
    }
  },
);

async function availability(req: any, res: any, next: any, team = false) {
  try {
    const body = req.body ?? {};
    const streamId =
      text(body, "streamId", "stream_id", "fabricId", "fabric_id") || undefined;
    const startDate = text(body, "startDate", "start_date");
    const endDate = text(body, "endDate", "end_date") || startDate;
    const fullDay = bool(body, "fullDay", "full_day");
    const startTime = fullDay
      ? "00:00"
      : text(body, "startTime", "start_time") || "00:00";
    const endTime = fullDay
      ? "23:59"
      : text(body, "endTime", "end_time") || "23:59";
    if (!startDate || !endDate || (!team && !streamId)) {
      res.status(422).json({
        detail: team
          ? "Date range is required."
          : "Stream and date range are required.",
      });
      return;
    }
    const items = await conflicts(
      undefined,
      startDate,
      endDate,
      startTime,
      endTime,
      fullDay,
    );
    res.json(daysResponse(startDate, endDate, items));
  } catch (e) {
    next(e);
  }
}
adminCalendarFinalRouter.post(
  "/admin/full-calendar/range-time-availability",
  (q, r, n) => availability(q, r, n, false),
);
adminCalendarFinalRouter.post(
  "/admin/admin-team-calendar/range-time-availability",
  (q, r, n) => availability(q, r, n, true),
);

async function create(req: any, res: any, next: any, team = false) {
  try {
    const body = req.body ?? {};
    const actor = current(res);

    const bookingType =
      text(body, "bookingType", "booking_type") ||
      (team ? "ADMIN_TEAM" : "STREAM");

    const practiceId = text(body, "practiceId", "practice_id");

    const streamId = text(
      body,
      "streamId",
      "stream_id",
      "fabricId",
      "fabric_id",
    );

    const purposeValue = text(body, "purposeId", "purpose_id", "purpose");

    const reason = text(
      body,
      "reason",
      "bookingReason",
      "booking_reason",
    ).trim();

    const rawDailyTimes = Array.isArray(body.daily_times)
      ? body.daily_times
      : Array.isArray(body.dailyTimes)
        ? body.dailyTimes
        : [];

    const commonStartDate = text(body, "startDate", "start_date");

    const commonEndDate = text(body, "endDate", "end_date") || commonStartDate;

    const commonFullDay = bool(body, "fullDay", "full_day");

    const commonStartTime = commonFullDay
      ? "00:00"
      : text(body, "startTime", "start_time") || "09:00";

    const commonEndTime = commonFullDay
      ? "23:59"
      : text(body, "endTime", "end_time") || "18:00";

    if (!team && (!practiceId || !streamId)) {
      res.status(422).json({
        detail: "Practice and Stream are required.",
      });
      return;
    }

    if (!purposeValue) {
      res.status(422).json({
        detail: "Purpose is required.",
      });
      return;
    }

    if (reason.length < 5) {
      res.status(422).json({
        detail: "Booking reason must contain at least 5 characters.",
      });
      return;
    }

    if (rawDailyTimes.length === 0 && (!commonStartDate || !commonEndDate)) {
      res.status(422).json({
        detail: "Date range is required.",
      });
      return;
    }

    if (commonStartDate && commonEndDate && commonEndDate < commonStartDate) {
      res.status(422).json({
        detail: "End Date cannot be before Start Date.",
      });
      return;
    }

    if (!team) {
      const [practice, stream] = await Promise.all([
        PracticeModel.exists({
          practiceId,
          status: "ACTIVE",
        }),
        StreamModel.exists({
          streamId,
          practiceId,
          status: "ACTIVE",
        }),
      ]);

      if (!practice || !stream) {
        res.status(422).json({
          detail: "Selected Practice or Stream is invalid or inactive.",
        });
        return;
      }
    }

    const purpose = await CalendarPurposeModel.findOne({
      status: "ACTIVE",
      $or: [
        {
          purposeId: purposeValue,
        },
        {
          name: purposeValue,
        },
      ],
    }).lean();

    if (!purpose) {
      res.status(422).json({
        detail: "Selected booking Purpose is invalid or inactive.",
      });
      return;
    }

    type DailySlot = {
      date: string;
      startTime: string;
      endTime: string;
      fullDay: boolean;
    };

    let slots: DailySlot[] = [];

    if (rawDailyTimes.length > 0) {
      slots = rawDailyTimes.map((daily: any): DailySlot => {
        const date = text(daily, "date", "startDate", "start_date");

        const dailyFullDay =
          daily.fullDay === true ||
          daily.full_day === true ||
          daily.fullDay === "true" ||
          daily.full_day === "true";

        const startTime = dailyFullDay
          ? "00:00"
          : text(daily, "startTime", "start_time") || commonStartTime;

        const endTime = dailyFullDay
          ? "23:59"
          : text(daily, "endTime", "end_time") || commonEndTime;

        return {
          date,
          startTime,
          endTime,
          fullDay: dailyFullDay,
        };
      });
    } else {
      slots = dates(commonStartDate, commonEndDate).map((date): DailySlot => ({
        date,
        startTime: commonStartTime,
        endTime: commonEndTime,
        fullDay: commonFullDay,
      }));
    }

    slots = slots.filter((slot) => Boolean(slot.date));

    if (slots.length === 0) {
      res.status(422).json({
        detail: "At least one valid booking date is required.",
      });
      return;
    }

    for (const slot of slots) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
        res.status(422).json({
          detail: `Invalid booking date: ${slot.date}`,
        });
        return;
      }

      if (!slot.fullDay && minutes(slot.startTime) >= minutes(slot.endTime)) {
        res.status(422).json({
          detail: `Start Time must be before End Time on ${slot.date}.`,
        });
        return;
      }
      if (!slot.fullDay && minutes(slot.endTime) - minutes(slot.startTime) < 60) {
        res.status(422).json({ detail: `Booking duration on ${slot.date} must be at least 1 hour (60 minutes).`, code: "MINIMUM_ONE_HOUR_REQUIRED" });
        return;
      }
    }

    /*
     * Check each date using its own selected time.
     * Do not validate the whole range using the common
     * Start Time and End Time when daily overrides exist.
     */
    for (const slot of slots) {
      const found = await conflicts(
        undefined,
        slot.date,
        slot.date,
        slot.startTime,
        slot.endTime,
        slot.fullDay,
      );

      if (found.length > 0) {
        res.status(409).json({
          detail: `The selected time ${slot.startTime} to ${slot.endTime} on ${slot.date} conflicts with an existing booking.`,
          conflictDate: slot.date,
          conflict_date: slot.date,
          startTime: slot.startTime,
          start_time: slot.startTime,
          endTime: slot.endTime,
          end_time: slot.endTime,
          conflicts: found.map(dto),
        });
        return;
      }
    }


    // Automatically resolve the Approved VM configured
    // for the selected Practice and Stream.
    //
    // Users do not select a VM or Terraform command.

    let templateIds: string[] = [];

    if (!team && bookingType !== "ADMIN_TEAM") {
      const configuredVms = await TemplateModel.find({
        practiceId,
        streamId,
        enabled: true,
      }).lean();

      if (configuredVms.length === 0) {
        res.status(422).json({
          detail:
            "No enabled Approved VM is configured for this Practice and Stream.",
        });
        return;
      }

      if (configuredVms.length > 1) {
        res.status(422).json({
          detail:
            "Multiple Approved VMs are configured for this Stream. "
            + "An administrator must configure the default VM "
            + "before automatic provisioning can be enabled.",
        });
        return;
      }

      const configuredVm = configuredVms[0];

      if (!configuredVm) {
        res.status(422).json({
          detail:
            "No Approved VM is configured for this Practice and Stream.",
        });
        return;
      }

      if (!configuredVm.terraformFolder?.trim()) {
        res.status(422).json({
          detail:
            "The Approved VM does not have a configured Terraform folder.",
        });
        return;
      }

      const commands = configuredVm.creationCommands ?? [];

      if (
        !Array.isArray(commands)
        || commands.length === 0
        || commands.length > 10
      ) {
        res.status(422).json({
          detail:
            "The Approved VM must have between 1 and 10 commands.",
        });
        return;
      }

      templateIds = [configuredVm.templateId];
    }

    const vmEnabled = body.vm_schedule_enabled === true || body.vmScheduleEnabled === true;
    let vmSchedules: Array<{ start: Date; end: Date }> = [];
    try {
      vmSchedules = team || bookingType === "ADMIN_TEAM" ? [] : vmEnabled ? slots.map(slot => resolveVmSchedule(body, slot)) : [];
    } catch (error) {
      res.status(422).json({ detail: error instanceof Error ? error.message : "Invalid VM schedule." });
      return;
    }

    const batchId = randomUUID();
    const createdItems = [];

    /*
     * Store one reservation for each date because every date
     * may have a different Start Time and End Time.
     */
    for (const [slotIndex, slot] of slots.entries()) {
      const created = await ReservationModel.create({
        reservationId: randomUUID(),
        bookingBatchId: batchId,
        bookedByUserId: actor.userId,
        practiceId: team ? "ADMIN" : practiceId,
        streamId: team ? "ADMIN_TEAM" : streamId,
        purposeId: purpose.purposeId,
        startDate: slot.date,
        endDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        fullDay: slot.fullDay,
        reason,
        status:
          team || bookingType === "ADMIN_TEAM" ? "ADMIN_TEAM" : "ADMIN_BOOKING",
        approvedVmIds: templateIds,
        vmScheduledStartAt: vmSchedules[slotIndex]?.start,
        vmScheduledEndAt: vmSchedules[slotIndex]?.end,
        vmExecutionStatus: vmEnabled ? "PENDING" : "SKIPPED",
      });

      createdItems.push(created.toObject());
    }

    const output = createdItems.map(dto);

    res.status(201).json({
      message: "Booking created successfully.",
      reservation: output[0],
      booking: output[0],
      reservations: output,
      bookings: output,
      bookingBatchId: batchId,
      booking_batch_id: batchId,
    });
  } catch (error) {
    next(error);
  }
}

adminCalendarFinalRouter.post("/admin/full-calendar/reservations", (q, r, n) =>
  create(q, r, n, false),
);
adminCalendarFinalRouter.post(
  "/admin/admin-team-calendar/range-time-bookings",
  (q, r, n) => create(q, r, n, true),
);
