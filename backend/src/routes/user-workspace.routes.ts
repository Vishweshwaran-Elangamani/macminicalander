import { randomUUID } from "node:crypto";
import { resolveVmSchedule } from "../services/vm-schedule-validation.service.js";
import { Router, type Response } from "express";
import { existingBookingVmRouter } from "../services/existing-booking-vm.service.js";
import { z } from "zod";
import {
  requireAuthenticatedUser,
  requireUser,
} from "../middleware/authentication.js";
import { UserModel } from "../models/user.model.js";
import {
  PracticeModel,
  StreamModel,
  TemplateModel,
  CalendarPurposeModel,
} from "../models/organization.models.js";
import {
  UserAssignmentModel,
  ReservationModel,
} from "../models/user-workspace.models.js";
import { CalendarConfigurationModel } from "../models/calendar-configuration.model.js";
import { writeAuditLog } from "../services/audit.service.js";
import { sendApplicationEmail } from "../services/application-email.service.js";

export const userWorkspaceRouter = Router();
userWorkspaceRouter.use("/bookings", existingBookingVmRouter);
userWorkspaceRouter.use(requireAuthenticatedUser, requireUser);
export const calendarStreamOptionsRouter = Router();
calendarStreamOptionsRouter.use(requireAuthenticatedUser);

type CurrentUser = {
  userId: string;
  fullName: string;
  email: string;
  role: string;
};
const current = (res: Response) => res.locals.currentUser as CurrentUser;
const routeParam = (v: string | string[] | undefined) =>
  Array.isArray(v) ? (v[0] ?? "") : (v ?? "");

function calendarDateKey(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}

function maximumUserBookingDate(reference = new Date()) {
  return calendarDateKey(
    new Date(reference.getFullYear(), reference.getMonth() + 1, 7),
  );
}

function userCalendarDisplayRange(yearText: string, monthText: string) {
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return {
    start: calendarDateKey(new Date(year, month - 1, 1)),
    end: calendarDateKey(new Date(year, month, 7)),
  };
}
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeText = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const bookingSchema = z.object({
  practiceId: z.string().min(1).optional(),
  practice_id: z.string().min(1).optional(),
  streamId: z.string().min(1).optional(),
  stream_id: z.string().min(1).optional(),
  fabricId: z.string().min(1).optional(),
  purposeId: z.string().min(1).optional(),
  purpose_id: z.string().min(1).optional(),
  purpose: z.string().min(1).optional(),
  startDate: dateText.optional(),
  start_date: dateText.optional(),
  endDate: dateText.optional(),
  end_date: dateText.optional(),
  startTime: timeText.optional(),
  start_time: timeText.optional(),
  endTime: timeText.optional(),
  end_time: timeText.optional(),
  fullDay: z.boolean().optional(),
  full_day: z.boolean().optional(),
  reason: z.string().trim().min(3).max(1000),
});
const cancelSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  selectedDates: z.array(dateText).optional(),
  selected_dates: z.array(dateText).optional(),
});

async function assignedStreamIds(userId: string) {
  const assignment = await UserAssignmentModel.findOne({ userId }).lean();
  if (assignment) return assignment.streamIds;
  const user = (await UserModel.findOne({ userId }).lean()) as any;
  return Array.isArray(user?.streamIds) ? user.streamIds : [];
}
function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && aEnd >= bStart;
}
function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
function bookingDto(value: any) {
  return {
    bookingId: value.reservationId,
    reservationId: value.reservationId,
    bookingBatchId: value.bookingBatchId,
    bookedByUserId: value.bookedByUserId,
    practiceId: value.practiceId,
    streamId: value.streamId,
    purposeId: value.purposeId,
    startDate: value.startDate,
    endDate: value.endDate,
    startTime: value.startTime,
    endTime: value.endTime,
    fullDay: value.fullDay,
    reason: value.reason,
    status: value.status,
    approvedVmIds: value.approvedVmIds ?? [],
    sourceConflictRequestId: value.sourceConflictRequestId ?? null,
    conflictRequestLocked: Boolean(value.sourceConflictRequestId),
    conflictRequestLockedReason: value.sourceConflictRequestId ? "This interval was assigned through an approved conflict request and cannot be requested again." : null,
      vmScheduledStartAt: value.vmScheduledStartAt ?? null,
      vmScheduledEndAt: value.vmScheduledEndAt ?? null,
      vmExecutionStatus: value.vmExecutionStatus ?? "SKIPPED",
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
async function ensureAssigned(userId: string, streamId: string) {
  const ids = await assignedStreamIds(userId);
  return ids.includes(streamId);
}
async function findConflict(
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string,
  fullDay: boolean,
  excludeId?: string,
) {
  const query: any = {
    status: {
      $in: [
        "CONFIRMED",
        "ADMIN_TEAM",
        "ADMIN_BOOKING",
        "OVERRIDDEN",
        "REMOVED_BLOCKED",
      ],
    },
    startDate: {
      $lte: endDate,
    },
    endDate: {
      $gte: startDate,
    },
  };

  if (excludeId) {
    query.reservationId = {
      $ne: excludeId,
    };
  }

  const existing = await ReservationModel.find(query)
    .sort({
      startDate: 1,
      startTime: 1,
    })
    .lean();

  return (
    existing.find((item: any) => {
      if (!overlaps(startDate, endDate, item.startDate, item.endDate)) {
        return false;
      }

      if (fullDay || item.fullDay) {
        return true;
      }

      return (
        minutes(startTime) < minutes(item.endTime) &&
        minutes(endTime) > minutes(item.startTime)
      );
    }) ?? null
  );
}

async function hasConflict(
  streamId: string,
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string,
  fullDay: boolean,
  excludeId?: string,
) {
  const query: any = {
    status: {
      $in: [
        "CONFIRMED",
        "ADMIN_TEAM",
        "ADMIN_BOOKING",
        "OVERRIDDEN",
        "REMOVED_BLOCKED",
      ],
    },
    startDate: {
      $lte: endDate,
    },
    endDate: {
      $gte: startDate,
    },
  };
  if (excludeId) query.reservationId = { $ne: excludeId };
  const existing = await ReservationModel.find(query).lean();
  return existing.some((item: any) => {
    if (!overlaps(startDate, endDate, item.startDate, item.endDate))
      return false;
    if (fullDay || item.fullDay) return true;
    return (
      minutes(startTime) < minutes(item.endTime) &&
      minutes(endTime) > minutes(item.startTime)
    );
  });
}

async function calendarConfiguration() {
  return CalendarConfigurationModel.findOneAndUpdate(
    {
      configurationId: "PRIMARY",
    },
    {
      $setOnInsert: {
        configurationId: "PRIMARY",
      },
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    },
  ).lean();
}

function datesBetween(startDate: string, endDate: string): string[] {
  const values: string[] = [];

  const cursor = new Date(`${startDate}T00:00:00.000Z`);

  const finalDate = new Date(`${endDate}T00:00:00.000Z`);

  while (cursor <= finalDate) {
    values.push(cursor.toISOString().slice(0, 10));

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return values;
}

function nextMonthDate(monthKey: string): string {
  const [yearText, monthText] = monthKey.split("-");

  const year = Number(yearText);
  const month = Number(monthText);

  if (month === 12) {
    return `${year + 1}-01-01`;
  }

  return `${year}-` + String(month + 1).padStart(2, "0") + "-01";
}

async function enforceMonthlyUserBookingLimit(
  userId: string,
  requestedDates: string[],
  excludedReservationId?: string,
) {
  const configuration = await calendarConfiguration();

  const maximumBookingDays = Number(configuration?.maximumBookingDays ?? 7);

  const uniqueDates = Array.from(new Set(requestedDates)).sort();

  const months = Array.from(
    new Set(uniqueDates.map((date) => date.slice(0, 7))),
  );

  for (const month of months) {
    const query: Record<string, unknown> = {
      bookedByUserId: userId,

      status: {
        $in: ["CONFIRMED", "OVERRIDDEN"],
      },

      startDate: {
        $lt: nextMonthDate(month),
      },

      endDate: {
        $gte: `${month}-01`,
      },
    };

    if (excludedReservationId) {
      query.reservationId = {
        $ne: excludedReservationId,
      };
    }

    const existing = await ReservationModel.find(query, {
      startDate: 1,
      endDate: 1,
    }).lean();

    const usedDates = new Set<string>();

    for (const reservation of existing) {
      for (const date of datesBetween(
        reservation.startDate,
        reservation.endDate,
      )) {
        if (date.slice(0, 7) === month) {
          usedDates.add(date);
        }
      }
    }

    const newDates = uniqueDates.filter(
      (date) => date.slice(0, 7) === month && !usedDates.has(date),
    );

    if (usedDates.size + newDates.length > maximumBookingDays) {
      return {
        allowed: false as const,
        month,
        maximumBookingDays,
        usedBookingDays: usedDates.size,
        requestedNewDays: newDates.length,
      };
    }
  }

  return {
    allowed: true as const,
  };
}

async function activeCalendarConfiguration() {
  return CalendarConfigurationModel.findOneAndUpdate(
    {
      configurationId: "PRIMARY",
    },
    {
      $setOnInsert: {
        configurationId: "PRIMARY",
      },
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    },
  ).lean();
}

function uniqueDatesBetween(startDate: string, endDate: string): string[] {
  const values: string[] = [];

  const cursor = new Date(`${startDate}T00:00:00.000Z`);

  const finalDate = new Date(`${endDate}T00:00:00.000Z`);

  while (cursor <= finalDate) {
    values.push(cursor.toISOString().slice(0, 10));

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return values;
}

function firstDateOfNextMonth(monthKey: string): string {
  const [yearText, monthText] = monthKey.split("-");

  const year = Number(yearText);
  const month = Number(monthText);

  if (month === 12) {
    return `${year + 1}-01-01`;
  }

  return `${year}-` + String(month + 1).padStart(2, "0") + "-01";
}

async function enforceMonthlyUserLimit(
  userId: string,
  requestedDates: string[],
  excludedReservationId?: string,
) {
  const configuration = await activeCalendarConfiguration();

  const maximumBookingDays = Number(configuration?.maximumBookingDays ?? 7);

  const uniqueRequestedDates = Array.from(new Set(requestedDates)).sort();

  const months = Array.from(
    new Set(uniqueRequestedDates.map((date) => date.slice(0, 7))),
  );

  for (const month of months) {
    const query: Record<string, unknown> = {
      bookedByUserId: userId,

      status: {
        $in: ["CONFIRMED", "OVERRIDDEN"],
      },

      startDate: {
        $lt: firstDateOfNextMonth(month),
      },

      endDate: {
        $gte: `${month}-01`,
      },
    };

    if (excludedReservationId) {
      query.reservationId = {
        $ne: excludedReservationId,
      };
    }

    const existing = await ReservationModel.find(query, {
      startDate: 1,
      endDate: 1,
    }).lean();

    const usedDates = new Set<string>();

    for (const reservation of existing) {
      for (const date of uniqueDatesBetween(
        reservation.startDate,
        reservation.endDate,
      )) {
        if (date.slice(0, 7) === month) {
          usedDates.add(date);
        }
      }
    }

    const newDates = uniqueRequestedDates.filter(
      (date) => date.slice(0, 7) === month && !usedDates.has(date),
    );

    if (usedDates.size + newDates.length > maximumBookingDays) {
      return {
        allowed: false as const,
        month,
        maximumBookingDays,
        usedBookingDays: usedDates.size,
        requestedNewDays: newDates.length,
      };
    }
  }

  return {
    allowed: true as const,
  };
}

async function optionPayload(response: Response) {
  const user = current(response);

  const assignment = await UserAssignmentModel.findOne({
    userId: user.userId,
  }).lean();

  const assignedPracticeIds = assignment?.practiceIds ?? [];

  const assignedStreamIds = assignment?.streamIds ?? [];

  const [practices, streams, templates, purposes, configuration] =
    await Promise.all([
      PracticeModel.find({
        practiceId: {
          $in: assignedPracticeIds,
        },
        status: "ACTIVE",
      })
        .sort({
          name: 1,
        })
        .lean(),

      StreamModel.find({
        streamId: {
          $in: assignedStreamIds,
        },
        practiceId: {
          $in: assignedPracticeIds,
        },
        status: "ACTIVE",
      })
        .sort({
          name: 1,
        })
        .lean(),

      TemplateModel.find({
        streamId: {
          $in: assignedStreamIds,
        },
        enabled: true,
      })
        .sort({
          displayName: 1,
        })
        .lean(),

      CalendarPurposeModel.find({
        status: "ACTIVE",
        audience: "USER",
      })
        .sort({
          name: 1,
        })
        .lean(),

      calendarConfiguration(),
    ]);

  const normalizedStreams = streams.map((stream) => {
    const streamVms = templates
      .filter((template) => template.streamId === stream.streamId)
      .map((template) => ({
        templateId: template.templateId,

        template_id: template.templateId,

        displayName: template.displayName,

        display_name: template.displayName,

        name: template.displayName,

        expectedVmName: template.expectedVmName,

        expected_vm_name: template.expectedVmName,
      }));

    return {
      streamId: stream.streamId,

      stream_id: stream.streamId,

      fabricId: stream.streamId,

      fabric_id: stream.streamId,

      practiceId: stream.practiceId,

      practice_id: stream.practiceId,

      name: stream.name,

      status: stream.status,

      assignmentLevel:
        assignment?.assignments?.find(
          (item: any) => item.streamId === stream.streamId,
        )?.assignmentLevel ?? null,

      assignment_level:
        assignment?.assignments?.find(
          (item: any) => item.streamId === stream.streamId,
        )?.assignmentLevel ?? null,

      vms: streamVms,

      approvedVms: streamVms,

      approved_vms: streamVms,
    };
  });

  const normalizedPractices = practices
    .map((practice) => {
      const practiceStreams = normalizedStreams.filter(
        (stream) => stream.practiceId === practice.practiceId,
      );

      return {
        practiceId: practice.practiceId,

        practice_id: practice.practiceId,

        name: practice.name,

        description: practice.description ?? null,

        status: practice.status,

        streams: practiceStreams,

        fabrics: practiceStreams,
      };
    })
    .filter((practice) => practice.streams.length > 0);

  return {
    user: {
      userId: user.userId,

      user_id: user.userId,

      fullName: user.fullName,

      full_name: user.fullName,

      email: user.email,
    },

    practices: normalizedPractices,

    streams: normalizedStreams,

    fabrics: normalizedStreams,

    purposes: purposes.map((purpose) => ({
      purposeId: purpose.purposeId,

      purpose_id: purpose.purposeId,

      name: purpose.name,

      description: purpose.description ?? null,
      audience: purpose.audience ?? "USER",
    })),

    calendarConfiguration: {
      maximumBookingDays: configuration?.maximumBookingDays ?? 7,

      defaultStartTime: configuration?.defaultStartTime ?? "09:00",

      defaultEndTime: configuration?.defaultEndTime ?? "18:00",
    },

    calendar_configuration: {
      maximum_booking_days: configuration?.maximumBookingDays ?? 7,

      default_start_time: configuration?.defaultStartTime ?? "09:00",

      default_end_time: configuration?.defaultEndTime ?? "18:00",
    },
  };
}

calendarStreamOptionsRouter.get("/:streamId", async (req, res, next) => {
  try {
    const streamId = routeParam(req.params.streamId);
    const authenticatedUser = current(res);

    if (!streamId) {
      res.status(400).json({
        detail: "Stream is required.",
      });
      return;
    }

    /*
     * USER accounts may load VM details only for assigned Streams.
     * ADMIN and SUPERADMIN retain access to active Stream details.
     */
    if (
      authenticatedUser.role === "USER" &&
      !(await ensureAssigned(authenticatedUser.userId, streamId))
    ) {
      res.status(403).json({
        detail: "The selected Stream is not assigned to this User.",
      });
      return;
    }

    const stream = await StreamModel.findOne({
      streamId,
      status: "ACTIVE",
    }).lean();

    if (!stream) {
      res.status(404).json({
        detail: "Active Stream not found.",
      });
      return;
    }

    const [practice, templates] = await Promise.all([
      PracticeModel.findOne({
        practiceId: stream.practiceId,
        status: "ACTIVE",
      }).lean(),
      TemplateModel.find({
        streamId,
        enabled: true,
      })
        .sort({
          displayName: 1,
        })
        .lean(),
    ]);

    const approvedVms = templates.map((template: any) => ({
      templateId: template.templateId,
      template_id: template.templateId,
      approvedVmId: template.templateId,
      approved_vm_id: template.templateId,
      displayName: template.displayName,
      display_name: template.displayName,
      name: template.displayName,
      vmName: template.expectedVmName ?? template.displayName,
      vm_name: template.expectedVmName ?? template.displayName,
      expectedVmName: template.expectedVmName ?? null,
      expected_vm_name: template.expectedVmName ?? null,
      terraformFolder: template.terraformFolder ?? null,
      terraform_folder: template.terraformFolder ?? null,
      creationCommands: template.creationCommands ?? [],
      creation_commands: template.creationCommands ?? [],

      deletionCommands: template.deletionCommands ?? [],
      deletion_commands: template.deletionCommands ?? [],
      enabled: template.enabled,
    }));

    const practiceName = (practice as any)?.name ?? "";

    res.json({
      stream: {
        streamId: stream.streamId,
        stream_id: stream.streamId,
        fabricId: stream.streamId,
        fabric_id: stream.streamId,
        practiceId: stream.practiceId,
        practice_id: stream.practiceId,
        name: stream.name,
        practiceName,
        practice_name: practiceName,
      },
      streamId: stream.streamId,
      stream_id: stream.streamId,
      streamName: stream.name,
      stream_name: stream.name,
      practiceId: stream.practiceId,
      practice_id: stream.practiceId,
      practiceName,
      practice_name: practiceName,
      approvedVms,
      approved_vms: approvedVms,
      vms: approvedVms,
    });
  } catch (error) {
    next(error);
  }
});

calendarStreamOptionsRouter.get("/", async (_req, res, next) => {
  try {
    res.json(await optionPayload(res));
  } catch (e) {
    next(e);
  }
});
userWorkspaceRouter.get("/options", async (_req, res, next) => {
  try {
    res.json(await optionPayload(res));
  } catch (e) {
    next(e);
  }
});
userWorkspaceRouter.get("/dashboard", async (_req, res, next) => {
  try {
    const user = current(res);
    const streamIds = await assignedStreamIds(user.userId);
    const activeBookings = await ReservationModel.countDocuments({
      bookedByUserId: user.userId,
      status: "CONFIRMED",
    });
    res.json({
      user: { userId: user.userId, fullName: user.fullName, email: user.email },
      assignedStreamCount: streamIds.length,
      activeBookingCount: activeBookings,
      upcomingBookings: (
        await ReservationModel.find({
          bookedByUserId: user.userId,
          status: "CONFIRMED",
          endDate: { $gte: new Date().toISOString().slice(0, 10) },
        })
          .sort({ startDate: 1 })
          .limit(10)
      ).map(bookingDto),
    });
  } catch (e) {
    next(e);
  }
});
userWorkspaceRouter.get("/bookings", async (_req, res, next) => {
  try {
    const user = current(res);
    res.json({
      bookings: (
        await ReservationModel.find({
          bookedByUserId: user.userId,
          status: { $ne: "REMOVED" },
        }).sort({ startDate: 1, startTime: 1 })
      ).map(bookingDto),
    });
  } catch (e) {
    next(e);
  }
});
userWorkspaceRouter.get("/calendar", async (req, res, next) => {
  try {
    const year = typeof req.query.year === "string" ? req.query.year : "";

    const month =
      typeof req.query.month === "string"
        ? req.query.month.padStart(2, "0")
        : "";

    const displayRange = userCalendarDisplayRange(year, month);

    const query: any = {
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

    if (displayRange) {
      query.startDate = { $lte: displayRange.end };
      query.endDate = { $gte: displayRange.start };
    }

    const reservations = await ReservationModel.find(query)
      .sort({
        startDate: 1,
        startTime: 1,
      })
      .lean();

    const userIds = [
      ...new Set(
        reservations
          .map((reservation: any) => reservation.bookedByUserId)
          .filter(Boolean),
      ),
    ];

    const practiceIds = [
      ...new Set(
        reservations
          .map((reservation: any) => reservation.practiceId)
          .filter(Boolean),
      ),
    ];

    const streamIds = [
      ...new Set(
        reservations
          .map((reservation: any) => reservation.streamId)
          .filter(Boolean),
      ),
    ];

    const purposeIds = [
      ...new Set(
        reservations
          .map((reservation: any) => reservation.purposeId)
          .filter(Boolean),
      ),
    ];

    const [bookingUsers, practices, streams, purposes] = await Promise.all([
      UserModel.find({
        userId: {
          $in: userIds,
        },
      }).lean(),

      PracticeModel.find({
        practiceId: {
          $in: practiceIds,
        },
      }).lean(),

      StreamModel.find({
        streamId: {
          $in: streamIds,
        },
      }).lean(),

      CalendarPurposeModel.find({
        purposeId: {
          $in: purposeIds,
        },
      }).lean(),
    ]);

    const usersById = new Map(
      bookingUsers.map((user: any) => [user.userId, user]),
    );

    const practicesById = new Map(
      practices.map((practice: any) => [practice.practiceId, practice]),
    );

    const streamsById = new Map(
      streams.map((stream: any) => [stream.streamId, stream]),
    );

    const purposesById = new Map(
      purposes.map((purpose: any) => [purpose.purposeId, purpose]),
    );

    const bookings = reservations.map((reservation: any) => {
      const base = bookingDto(reservation);

      const creator = usersById.get(reservation.bookedByUserId) as any;

      const practice = practicesById.get(reservation.practiceId) as any;

      const stream = streamsById.get(reservation.streamId) as any;

      const purpose = purposesById.get(reservation.purposeId) as any;

      const isAdminTeam = reservation.status === "ADMIN_TEAM";

      const creatorName = creator?.fullName ?? "Unknown creator";

      const creatorEmail = creator?.email ?? "Email unavailable";

      const creatorRole = creator?.role ?? (isAdminTeam ? "ADMIN" : "USER");

      const practiceName = isAdminTeam
        ? "Admin Team"
        : (practice?.name ?? reservation.practiceName ?? "Unknown Practice");

      const streamName = isAdminTeam
        ? "All Streams"
        : (stream?.name ?? reservation.streamName ?? "Unknown Stream");

      const purposeName =
        purpose?.name ?? reservation.purposeName ?? "Unknown Purpose";

      return {
        ...base,

        bookingType: isAdminTeam ? "ADMIN_TEAM" : "STREAM",

        booking_type: isAdminTeam ? "ADMIN_TEAM" : "STREAM",

        practiceName,
        practice_name: practiceName,

        practice: {
          practiceId: reservation.practiceId ?? "",
          name: practiceName,
        },

        streamName,
        stream_name: streamName,

        stream: {
          streamId: reservation.streamId ?? "",
          name: streamName,
        },

        purpose: purposeName,
        purposeName,
        purpose_name: purposeName,

        createdBy: {
          fullName: creatorName,
          email: creatorEmail,
          role: creatorRole,
        },

        created_by: {
          fullName: creatorName,
          email: creatorEmail,
          role: creatorRole,
        },

        bookedBy: {
          fullName: creatorName,
          email: creatorEmail,
        },

        booked_by: {
          fullName: creatorName,
          email: creatorEmail,
        },

        isAdminBooking:
          creatorRole === "ADMIN" ||
          creatorRole === "SUPERADMIN" ||
          isAdminTeam,
      };
    });

    res.json({
      bookings,
      events: bookings,
    });
  } catch (error) {
    next(error);
  }
});

userWorkspaceRouter.get("/booking-limit-status", async (req, res, next) => {
  try {
    const user = current(res);

    const month = typeof req.query.month === "string" ? req.query.month : "";

    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({
        detail: "Month must use YYYY-MM format.",
      });
      return;
    }

    const configuration = await activeCalendarConfiguration();

    const maximumBookingDays = Number(configuration?.maximumBookingDays ?? 7);

    const existing = await ReservationModel.find(
      {
        bookedByUserId: user.userId,

        status: {
          $in: ["CONFIRMED", "OVERRIDDEN"],
        },

        startDate: {
          $lt: firstDateOfNextMonth(month),
        },

        endDate: {
          $gte: `${month}-01`,
        },
      },
      {
        startDate: 1,
        endDate: 1,
      },
    ).lean();

    const usedDates = new Set<string>();

    for (const reservation of existing) {
      for (const date of uniqueDatesBetween(
        reservation.startDate,
        reservation.endDate,
      )) {
        if (date.slice(0, 7) === month) {
          usedDates.add(date);
        }
      }
    }

    const usedBookingDays = usedDates.size;

    const remainingBookingDays = Math.max(
      0,
      maximumBookingDays - usedBookingDays,
    );

    res.json({
      month,

      maximumBookingDays,
      maximum_booking_days: maximumBookingDays,

      usedBookingDays,
      used_booking_days: usedBookingDays,

      remainingBookingDays,
      remaining_booking_days: remainingBookingDays,

      bookedDates: Array.from(usedDates).sort(),

      booked_dates: Array.from(usedDates).sort(),
    });
  } catch (error) {
    next(error);
  }
});

userWorkspaceRouter.post("/bookings", async (req, res, next) => {
  try {
    const rawBody = req.body as Record<string, unknown>;

    const user = current(res);

    const configuration = await calendarConfiguration();

    const readText = (camelCaseKey: string, snakeCaseKey: string): string => {
      const camelCaseValue = rawBody[camelCaseKey];

      const snakeCaseValue = rawBody[snakeCaseKey];

      if (typeof camelCaseValue === "string" && camelCaseValue.trim()) {
        return camelCaseValue.trim();
      }

      if (typeof snakeCaseValue === "string" && snakeCaseValue.trim()) {
        return snakeCaseValue.trim();
      }

      return "";
    };

    const practiceId = readText("practiceId", "practice_id");

    const streamId =
      readText("streamId", "stream_id") || readText("fabricId", "fabric_id");

    const purposeValue =
      readText("purposeId", "purpose_id") || readText("purpose", "purpose");

    const reason = readText("reason", "reason");

    const commonStartDate = readText("startDate", "start_date");

    const commonEndDate = readText("endDate", "end_date") || commonStartDate;

    const rawFullDay = rawBody.fullDay ?? rawBody.full_day;

    const commonFullDay = rawFullDay === true || rawFullDay === "true";

    const commonStartTime = commonFullDay
      ? "00:00"
      : readText("startTime", "start_time") ||
        configuration?.defaultStartTime ||
        "09:00";

    const commonEndTime = commonFullDay
      ? "23:59"
      : readText("endTime", "end_time") ||
        configuration?.defaultEndTime ||
        "18:00";

    if (
      !practiceId ||
      !streamId ||
      !purposeValue ||
      !commonStartDate ||
      !commonEndDate
    ) {
      res.status(422).json({
        detail: "Practice, Stream, Purpose, and dates are required.",
      });
      return;
    }

    if (reason.length < 5) {
      res.status(422).json({
        detail: "Booking reason must contain at least 5 characters.",
      });
      return;
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(commonStartDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(commonEndDate) ||
      commonEndDate < commonStartDate
    ) {
      res.status(422).json({
        detail: "A valid Start Date and End Date are required.",
      });
      return;
    }

    const maximumDate = maximumUserBookingDate();
    if (commonStartDate > maximumDate || commonEndDate > maximumDate) {
      res.status(422).json({
        detail: `Bookings are allowed only through ${maximumDate}, the seventh day of next month.`,
      });
      return;
    }

    if (!(await ensureAssigned(user.userId, streamId))) {
      res.status(403).json({
        detail: "You can book only an assigned Stream.",
      });
      return;
    }

    const activeStream = await StreamModel.exists({
      streamId,
      practiceId,
      status: "ACTIVE",
    });

    if (!activeStream) {
      res.status(422).json({
        detail: "Active assigned Stream not found.",
      });
      return;
    }

    const purpose = await CalendarPurposeModel.findOne({
      status: "ACTIVE",
      audience: "USER",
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
        detail: "Active booking Purpose not found.",
      });
      return;
    }

    type DailySlot = {
      date: string;
      startTime: string;
      endTime: string;
      fullDay: boolean;
    };

    const rawDailyTimes = Array.isArray(rawBody.dailyTimes)
      ? rawBody.dailyTimes
      : Array.isArray(rawBody.daily_times)
        ? rawBody.daily_times
        : [];

    const readDailyText = (
      daily: Record<string, unknown>,
      camelCaseKey: string,
      snakeCaseKey: string,
    ): string => {
      const camelCaseValue = daily[camelCaseKey];

      const snakeCaseValue = daily[snakeCaseKey];

      if (typeof camelCaseValue === "string" && camelCaseValue.trim()) {
        return camelCaseValue.trim();
      }

      if (typeof snakeCaseValue === "string" && snakeCaseValue.trim()) {
        return snakeCaseValue.trim();
      }

      return "";
    };

    let slots: DailySlot[] = [];

    if (rawDailyTimes.length > 0) {
      slots = rawDailyTimes
        .filter(
          (daily): daily is Record<string, unknown> =>
            Boolean(daily) && typeof daily === "object",
        )
        .map((daily) => {
          const date =
            readDailyText(daily, "date", "date") ||
            readDailyText(daily, "startDate", "start_date");

          const dailyFullDayValue = daily.fullDay ?? daily.full_day;

          const dailyFullDay =
            dailyFullDayValue === true || dailyFullDayValue === "true";

          const startTime = dailyFullDay
            ? "00:00"
            : readDailyText(daily, "startTime", "start_time") ||
              commonStartTime;

          const endTime = dailyFullDay
            ? "23:59"
            : readDailyText(daily, "endTime", "end_time") || commonEndTime;

          return {
            date,
            startTime,
            endTime,
            fullDay: dailyFullDay,
          };
        });
    } else {
      const dateCursor = new Date(`${commonStartDate}T00:00:00.000Z`);

      const lastDate = new Date(`${commonEndDate}T00:00:00.000Z`);

      while (dateCursor <= lastDate) {
        slots.push({
          date: dateCursor.toISOString().slice(0, 10),
          startTime: commonStartTime,
          endTime: commonEndTime,
          fullDay: commonFullDay,
        });

        dateCursor.setUTCDate(dateCursor.getUTCDate() + 1);
      }
    }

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

      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.startTime) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.endTime)
      ) {
        res.status(422).json({
          detail: `Invalid booking time on ${slot.date}.`,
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

    const monthlyLimit = await enforceMonthlyUserBookingLimit(
      user.userId,
      slots.map((slot) => slot.date),
    );

    if (!monthlyLimit.allowed) {
      res.status(409).json({
        code: "MONTHLY_BOOKING_LIMIT_REACHED",

        detail: "Monthly booking limit reached.",

        month: monthlyLimit.month,

        maximumBookingDays: monthlyLimit.maximumBookingDays,

        maximum_booking_days: monthlyLimit.maximumBookingDays,

        usedBookingDays: monthlyLimit.usedBookingDays,

        used_booking_days: monthlyLimit.usedBookingDays,

        requestedNewDays: monthlyLimit.requestedNewDays,

        requested_new_days: monthlyLimit.requestedNewDays,
      });

      return;
    }

    /*
     * Check each date independently using that date's effective
     * Start Time and End Time.
     *
     * Existing: 09:00-12:00
     * Requested: 02:00-04:59
     * Result: no conflict.
     */
    for (const slot of slots) {
      const conflict = await findConflict(
        slot.date,
        slot.date,
        slot.startTime,
        slot.endTime,
        slot.fullDay,
      );

      if (conflict) {
        const conflictStartTime = conflict.fullDay
          ? "00:00"
          : conflict.startTime;

        const conflictEndTime = conflict.fullDay ? "23:59" : conflict.endTime;

        res.status(409).json({
          detail:
            `${slot.date} from ` +
            `${slot.startTime} to ${slot.endTime} ` +
            `overlaps an existing booking from ` +
            `${conflictStartTime} to ${conflictEndTime}.`,
          conflictDate: slot.date,
          conflict_date: slot.date,
          requestedStartTime: slot.startTime,
          requested_start_time: slot.startTime,
          requestedEndTime: slot.endTime,
          requested_end_time: slot.endTime,
          conflict: bookingDto(conflict),
        });

        return;
      }
    }



    // Automatically use the Approved VM configured
    // by Admin for this Practice and Stream.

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
          + "An administrator must configure a default VM.",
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
          "Terraform configuration folder is missing.",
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
          "Approved VM commands are missing or invalid.",
      });
      return;
    }

    const selectedApprovedVmIds = [
      configuredVm.templateId,
    ];

    const vmEnabled = rawBody.vm_schedule_enabled === true || rawBody.vmScheduleEnabled === true;
    let vmSchedules: Array<{ start: Date; end: Date }> = [];
    try {
      vmSchedules = vmEnabled ? slots.map(slot => resolveVmSchedule(rawBody, slot)) : [];
    } catch (error) {
      res.status(422).json({ detail: error instanceof Error ? error.message : "Invalid VM schedule." });
      return;
    }

    const batchId = randomUUID();
    const createdBookings = [];

    /*
     * Store one reservation for each date because each date can
     * have a different time. All reservations share one batch ID.
     */
    for (const [slotIndex, slot] of slots.entries()) {
      const created = await ReservationModel.create({
        reservationId: randomUUID(),
        bookingBatchId: batchId,
        bookedByUserId: user.userId,
        practiceId,
        streamId,
        purposeId: purpose.purposeId,
        startDate: slot.date,
        endDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        fullDay: slot.fullDay,
        reason,
        status: "CONFIRMED",
        approvedVmIds: selectedApprovedVmIds,
        vmScheduledStartAt: vmSchedules[slotIndex]?.start,
        vmScheduledEndAt: vmSchedules[slotIndex]?.end,
        vmExecutionStatus: vmEnabled ? "PENDING" : "SKIPPED",
      });

      createdBookings.push(created.toObject());
    }

    await writeAuditLog({
      actorUserId: user.userId,
      actorEmail: user.email,
      actorRole: user.role,
      action: "USER_BOOKING_CREATED",
      entityType: "RESERVATION_BATCH",
      entityId: batchId,
      newValue: {
        bookingBatchId: batchId,
        dates: slots,
        reservationIds: createdBookings.map(
          (booking: any) => booking.reservationId,
        ),
      },
      result: "SUCCESS",
    });

    const responseBookings = createdBookings.map(bookingDto);

    res.status(201).json({
      message: "Booking created successfully.",
      booking: responseBookings[0],
      reservation: responseBookings[0],
      bookings: responseBookings,
      reservations: responseBookings,
      bookingBatchId: batchId,
      booking_batch_id: batchId,
    });
  } catch (error) {
    next(error);
  }
});

userWorkspaceRouter.put("/bookings/:id", async (req, res, next) => {
  try {
    const body = bookingSchema.parse(req.body);
    const user = current(res);
    const id = routeParam(req.params.id);
    const item = await ReservationModel.findOne({
      reservationId: id,
      bookedByUserId: user.userId,
      status: "CONFIRMED",
    });
    if (!item) {
      res.status(404).json({ detail: "Owned active booking not found." });
      return;
    }
    const practiceId = body.practiceId ?? body.practice_id ?? item.practiceId;
    const streamId =
      body.streamId ?? body.stream_id ?? body.fabricId ?? item.streamId;
    let purposeId = body.purposeId ?? body.purpose_id ?? item.purposeId;
    if (body.purpose) {
      const record = await CalendarPurposeModel.findOne({
        name: body.purpose,
        status: "ACTIVE",
      }).lean();
      purposeId = record?.purposeId ?? purposeId;
    }
    const startDate = body.startDate ?? body.start_date ?? item.startDate;
    const endDate = body.endDate ?? body.end_date ?? startDate;
    const fullDay = body.fullDay ?? body.full_day ?? item.fullDay;
    const startTime = fullDay
      ? "00:00"
      : (body.startTime ?? body.start_time ?? item.startTime);
    const endTime = fullDay
      ? "23:59"
      : (body.endTime ?? body.end_time ?? item.endTime);
    const maximumDate = maximumUserBookingDate();
    if (startDate > maximumDate || endDate > maximumDate) {
      res.status(422).json({
        detail: `Bookings are allowed only through ${maximumDate}, the seventh day of next month.`,
      });
      return;
    }
    if (!(await ensureAssigned(user.userId, streamId))) {
      res.status(403).json({ detail: "You can book only an assigned Stream." });
      return;
    }
    if (!fullDay && minutes(endTime) - minutes(startTime) < 60) {
      res.status(422).json({ detail: "Booking duration must be at least 1 hour (60 minutes).", code: "MINIMUM_ONE_HOUR_REQUIRED" });
      return;
    }
        const monthlyLimit = await enforceMonthlyUserBookingLimit(
      user.userId,
      datesBetween(startDate, endDate),
      id,
    );

    if (!monthlyLimit.allowed) {
      res.status(409).json({
        code: "MONTHLY_BOOKING_LIMIT_REACHED",

        detail: "Monthly booking limit reached.",

        month: monthlyLimit.month,

        maximumBookingDays: monthlyLimit.maximumBookingDays,

        maximum_booking_days: monthlyLimit.maximumBookingDays,

        usedBookingDays: monthlyLimit.usedBookingDays,

        used_booking_days: monthlyLimit.usedBookingDays,

        requestedNewDays: monthlyLimit.requestedNewDays,

        requested_new_days: monthlyLimit.requestedNewDays,
      });

      return;
    }

    if (
      await hasConflict(
        streamId,
        startDate,
        endDate,
        startTime,
        endTime,
        fullDay,
        id,
      )
    ) {
      res.status(409).json({
        detail:
          "The selected date or time is already booked. Choose a different date or an available time.",
      });
      return;
    }
    Object.assign(item, {
      practiceId,
      streamId,
      purposeId,
      startDate,
      endDate,
      fullDay,
      startTime,
      endTime,
      reason: body.reason,
    });
    await item.save();
    await writeAuditLog({
      actorUserId: user.userId,
      actorEmail: user.email,
      actorRole: user.role,
      action: "USER_BOOKING_UPDATED",
      entityType: "RESERVATION",
      entityId: id,
      newValue: bookingDto(item),
      result: "SUCCESS",
    });
    res.json({
      message: "Booking updated successfully.",
      booking: bookingDto(item),
    });
  } catch (e) {
    next(e);
  }
});

userWorkspaceRouter.post("/bookings/:id/cancel", async (req, res, next) => {
  try {
    const body = cancelSchema.parse(req.body);
    const user = current(res);
    const id = routeParam(req.params.id);

    const item: any = await ReservationModel.findOne({
      reservationId: id,
      bookedByUserId: user.userId,
      status: {
        $in: ["CONFIRMED", "ADMIN_BOOKING", "OVERRIDDEN"],
      },
    });

    if (!item) {
      res.status(404).json({
        detail: "Active User booking not found.",
      });
      return;
    }

    const selectedDates = Array.from(
      new Set(
        (body.selectedDates ?? body.selected_dates ?? []).filter(
          (date) => date >= item.startDate && date <= item.endDate,
        ),
      ),
    ).sort();

    const allDates: string[] = [];

    const rangeCursor = new Date(item.startDate + "T00:00:00.000Z");

    const rangeEnd = new Date(item.endDate + "T00:00:00.000Z");

    while (rangeCursor <= rangeEnd) {
      allDates.push(rangeCursor.toISOString().slice(0, 10));

      rangeCursor.setUTCDate(rangeCursor.getUTCDate() + 1);
    }

    /*
     * Preserve backward compatibility:
     * no selected_dates means cancel the complete booking.
     */
    const datesToRemove = selectedDates.length > 0 ? selectedDates : allDates;

    const removeSet = new Set(datesToRemove);

    const remainingDates = allDates.filter((date) => !removeSet.has(date));

    if (datesToRemove.length === 0) {
      res.status(422).json({
        detail: "Select at least one booked date to remove.",
      });
      return;
    }

    /*
     * Convert remaining individual dates into contiguous ranges.
     * Example:
     * 25-30, remove 26 and 28
     * remaining ranges become 25, 27, and 29-30.
     */
    const remainingRanges: Array<{
      startDate: string;
      endDate: string;
    }> = [];

    for (const date of remainingDates) {
      const currentRange = remainingRanges.at(-1);

      if (!currentRange) {
        remainingRanges.push({
          startDate: date,
          endDate: date,
        });
        continue;
      }

      const expectedNextDate = new Date(
        currentRange.endDate + "T00:00:00.000Z",
      );

      expectedNextDate.setUTCDate(expectedNextDate.getUTCDate() + 1);

      const expectedDateText = expectedNextDate.toISOString().slice(0, 10);

      if (date === expectedDateText) {
        currentRange.endDate = date;
      } else {
        remainingRanges.push({
          startDate: date,
          endDate: date,
        });
      }
    }

    const originalSnapshot = item.toObject();

    const batchId = item.bookingBatchId || item.reservationId;

    const preservedBookings: any[] = [];

    if (remainingRanges.length === 0) {
      /*
       * Every booked date was selected.
       * Cancel the original reservation.
       */
      item.status = "CANCELLED";
      item.cancellationReason = body.reason;
      item.cancelledAt = new Date();

      await item.save();
    } else {
      /*
       * Reuse the original reservation for the first remaining
       * contiguous range.
       */
      const firstRange = remainingRanges.at(0);

      if (!firstRange) {
        throw new Error("Unable to preserve remaining booking dates.");
      }

      item.startDate = firstRange.startDate;
      item.endDate = firstRange.endDate;
      item.bookingBatchId = batchId;
      item.status = "CONFIRMED";
      item.cancellationReason = undefined;
      item.cancelledAt = undefined;

      await item.save();

      preservedBookings.push(item.toObject());

      /*
       * Create one reservation for each additional remaining
       * contiguous range.
       */
      for (const remainingRange of remainingRanges.slice(1)) {
        const created = await ReservationModel.create({
          ...originalSnapshot,
          _id: undefined,
          reservationId: randomUUID(),
          bookingBatchId: batchId,
          startDate: remainingRange.startDate,
          endDate: remainingRange.endDate,
          status: "CONFIRMED",
          cancellationReason: undefined,
          cancelledAt: undefined,
          createdAt: undefined,
          updatedAt: undefined,
        });

        preservedBookings.push(created.toObject());
      }
    }

    await writeAuditLog({
      actorUserId: user.userId,
      actorEmail: user.email,
      actorRole: user.role,
      action:
        remainingRanges.length === 0
          ? "USER_BOOKING_CANCELLED"
          : "USER_BOOKING_DATES_REMOVED",
      entityType: "RESERVATION",
      entityId: id,
      reason: body.reason,
      newValue: {
        originalBooking: originalSnapshot,
        removedDates: datesToRemove,
        preservedRanges: remainingRanges,
        bookingBatchId: batchId,
      },
      result: "SUCCESS",
    });

    res.json({
      message:
        remainingRanges.length === 0
          ? "Booking cancelled successfully."
          : "Selected booking dates removed successfully.",
      removedDates: datesToRemove,
      removed_dates: datesToRemove,
      preservedRanges: remainingRanges,
      preserved_ranges: remainingRanges,
      bookings: preservedBookings.map(bookingDto),
    });
  } catch (error) {
    next(error);
  }
});

userWorkspaceRouter.post("/range-time-availability", async (req, res, next) => {
  try {
    const user = current(res);
    const body = req.body as Record<string, unknown>;

    const readText = (camelCaseKey: string, snakeCaseKey: string): string => {
      const camelCaseValue = body[camelCaseKey];

      const snakeCaseValue = body[snakeCaseKey];

      if (typeof camelCaseValue === "string" && camelCaseValue.trim()) {
        return camelCaseValue.trim();
      }

      if (typeof snakeCaseValue === "string" && snakeCaseValue.trim()) {
        return snakeCaseValue.trim();
      }

      return "";
    };

    const practiceId = readText("practiceId", "practice_id");

    const streamId = readText("streamId", "stream_id");

    const startDate = readText("startDate", "start_date");

    const endDate = readText("endDate", "end_date") || startDate;

    const startTime = readText("startTime", "start_time") || "00:00";

    const endTime = readText("endTime", "end_time") || "23:59";

    const fullDayValue = body.fullDay ?? body.full_day;

    const fullDay = fullDayValue === true || fullDayValue === "true";

    const excludeReservationId = readText(
      "excludeReservationId",
      "exclude_reservation_id",
    );

    if (!practiceId || !streamId || !startDate || !endDate) {
      res.status(422).json({
        detail: "Practice, Stream, and date range are required.",
      });
      return;
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
      endDate < startDate
    ) {
      res.status(422).json({
        detail: "A valid date range is required.",
      });
      return;
    }

    if (!(await ensureAssigned(user.userId, streamId))) {
      res.status(403).json({
        detail: "The selected Stream is not assigned to this User.",
      });
      return;
    }

    const activeStream = await StreamModel.exists({
      streamId,
      practiceId,
      status: "ACTIVE",
    });

    if (!activeStream) {
      res.status(422).json({
        detail: "Active assigned Stream not found under the selected Practice.",
      });
      return;
    }

    const query: any = {
      status: {
        $in: [
          "CONFIRMED",
          "ADMIN_TEAM",
          "ADMIN_BOOKING",
          "OVERRIDDEN",
          "REMOVED_BLOCKED",
        ],
      },
      startDate: {
        $lte: endDate,
      },
      endDate: {
        $gte: startDate,
      },
    };

    if (excludeReservationId) {
      query.reservationId = { $ne: excludeReservationId };
    }

    const possibleConflicts = await ReservationModel.find(query)
      .sort({
        startDate: 1,
        startTime: 1,
      })
      .lean();

    const activeConflicts = possibleConflicts.filter(
      (reservation: any) =>
        fullDay ||
        reservation.fullDay ||
        (minutes(startTime) < minutes(reservation.endTime) &&
          minutes(endTime) > minutes(reservation.startTime)),
    );

    const dates: string[] = [];

    const cursor = new Date(startDate + "T00:00:00.000Z");

    const lastDate = new Date(endDate + "T00:00:00.000Z");

    while (cursor <= lastDate) {
      dates.push(cursor.toISOString().slice(0, 10));

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const days = dates.map((date) => {
      const dayConflicts = activeConflicts.filter(
        (reservation: any) =>
          reservation.startDate <= date && reservation.endDate >= date,
      );

      const occupiedSlots = dayConflicts.map((reservation: any) => ({
        bookingId: reservation.reservationId,
        booking_id: reservation.reservationId,
        startTime: reservation.startTime,
        start_time: reservation.startTime,
        endTime: reservation.endTime,
        end_time: reservation.endTime,
        fullDay: reservation.fullDay,
        full_day: reservation.fullDay,
        reason: reservation.reason,
        status: reservation.status,
      }));

      const available = dayConflicts.length === 0;

      return {
        date,
        available,
        isAvailable: available,
        is_available: available,
        occupied: occupiedSlots,
        conflicts: occupiedSlots,
        bookings: occupiedSlots,
        occupiedSlots,
        occupied_slots: occupiedSlots,
      };
    });

    const available = activeConflicts.length === 0;

    res.json({
      available,
      isAvailable: available,
      is_available: available,
      practiceId,
      practice_id: practiceId,
      streamId,
      stream_id: streamId,
      startDate,
      start_date: startDate,
      endDate,
      end_date: endDate,
      days,
      conflicts: activeConflicts.map(bookingDto),
      occupiedBookings: activeConflicts.map(bookingDto),
      occupied_bookings: activeConflicts.map(bookingDto),
    });
  } catch (error) {
    next(error);
  }
});

userWorkspaceRouter.get("/range-time-availability", async (req, res, next) => {
  try {
    const streamId =
      typeof req.query.streamId === "string"
        ? req.query.streamId
        : typeof req.query.stream_id === "string"
          ? req.query.stream_id
          : "";
    const startDate =
      typeof req.query.startDate === "string"
        ? req.query.startDate
        : typeof req.query.start_date === "string"
          ? req.query.start_date
          : "";
    const endDate =
      typeof req.query.endDate === "string"
        ? req.query.endDate
        : typeof req.query.end_date === "string"
          ? req.query.end_date
          : startDate;
    const startTime =
      typeof req.query.startTime === "string"
        ? req.query.startTime
        : typeof req.query.start_time === "string"
          ? req.query.start_time
          : "00:00";
    const endTime =
      typeof req.query.endTime === "string"
        ? req.query.endTime
        : typeof req.query.end_time === "string"
          ? req.query.end_time
          : "23:59";
    const fullDay =
      req.query.fullDay === "true" || req.query.full_day === "true";
    if (!streamId || !startDate || !endDate) {
      res.status(422).json({ detail: "Stream and date range are required." });
      return;
    }
    const available = !(await hasConflict(
      streamId,
      startDate,
      endDate,
      startTime,
      endTime,
      fullDay,
    ));
    res.json({
      available,
      conflicts: available ? [] : [{ message: "Selected range is occupied." }],
    });
  } catch (e) {
    next(e);
  }
});
