import fs from "node:fs/promises";
import path from "node:path";

import { Router, type Response } from "express";

import { z } from "zod";

import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";

import { UserModel } from "../models/user.model.js";

import {
  CalendarPurposeModel,
  PracticeModel,
  StreamModel,
  TemplateModel,
} from "../models/organization.models.js";

import { ReservationModel } from "../models/user-workspace.models.js";

export const adminUiCompatRouter = Router();

adminUiCompatRouter.use(requireAuthenticatedUser, requireAdmin);

const allowedFolderRoot = "/Users/Superadmin";

const availabilitySchema = z.object({
  practiceId: z.string().min(1).optional(),

  practice_id: z.string().min(1).optional(),

  streamId: z.string().min(1).optional(),

  stream_id: z.string().min(1).optional(),

  fabricId: z.string().min(1).optional(),

  startDate: z.string().optional(),

  start_date: z.string().optional(),

  endDate: z.string().optional(),

  end_date: z.string().optional(),

  startTime: z.string().optional(),

  start_time: z.string().optional(),

  endTime: z.string().optional(),

  end_time: z.string().optional(),

  fullDay: z.boolean().optional(),

  full_day: z.boolean().optional(),
});

function minutes(value: string): number {
  const [hoursText, minutesText] = value.split(":");

  const hours = Number(hoursText ?? 0);

  const minute = Number(minutesText ?? 0);

  return hours * 60 + minute;
}

function bookingResponse(booking: Record<string, unknown>) {
  const reservationId = String(booking.reservationId ?? "");

  return {
    ...booking,

    bookingId: reservationId,

    booking_id: reservationId,

    reservationId: reservationId,

    reservation_id: reservationId,
  };
}

async function calendarFilters() {
  const [practices, streams, purposes, users] = await Promise.all([
    PracticeModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    StreamModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    CalendarPurposeModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    UserModel.find(
      {
        role: "USER",
        status: "ACTIVE",
      },
      {
        passwordHash: 0,
      },
    )
      .sort({
        fullName: 1,
      })
      .lean(),
  ]);

  const practiceNameById = new Map(
    practices.map((practice) => [practice.practiceId, practice.name]),
  );

  const normalizedStreams = streams.map((stream) => ({
    streamId: stream.streamId,

    stream_id: stream.streamId,

    fabricId: stream.streamId,

    fabric_id: stream.streamId,

    practiceId: stream.practiceId,

    practice_id: stream.practiceId,

    practiceName: practiceNameById.get(stream.practiceId) ?? "",

    practice_name: practiceNameById.get(stream.practiceId) ?? "",

    projectId: stream.projectId,

    project_id: stream.projectId,

    name: stream.name,

    description: stream.description ?? null,

    status: stream.status,
  }));

  const normalizedPractices = practices.map((practice) => {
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
  });

  return {
    practices: normalizedPractices,

    streams: normalizedStreams,

    fabrics: normalizedStreams,

    purposes: purposes.map((purpose) => ({
      purposeId: purpose.purposeId,

      purpose_id: purpose.purposeId,

      name: purpose.name,

      description: purpose.description ?? null,

      status: purpose.status,
    })),

    users: users.map((user) => ({
      userId: user.userId,

      user_id: user.userId,

      fullName: user.fullName,

      full_name: user.fullName,

      email: user.email,

      status: user.status,
    })),
  };
}

adminUiCompatRouter.get(
  "/completion/dashboard-occupancy",
  async (_request, response, next) => {
    try {
      const today = new Date().toISOString().slice(0, 10);

      const [
        totalUsers,
        activeStreams,
        approvedVms,
        activeBookings,
        todayBookings,
      ] = await Promise.all([
        UserModel.countDocuments({
          role: "USER",
          status: "ACTIVE",
        }),

        StreamModel.countDocuments({
          status: "ACTIVE",
        }),

        TemplateModel.countDocuments({
          enabled: true,
        }),

        ReservationModel.countDocuments({
          status: {
            $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
          },
        }),

        ReservationModel.find({
          status: {
            $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
          },

          startDate: {
            $lte: today,
          },

          endDate: {
            $gte: today,
          },
        }).lean(),
      ]);

      response.json({
        totalUsers,
        total_users: totalUsers,

        activeStreams,
        active_streams: activeStreams,

        approvedVms,
        approved_vms: approvedVms,

        activeBookings,
        active_bookings: activeBookings,

        occupiedToday: todayBookings.length,

        occupied_today: todayBookings.length,

        bookings: todayBookings.map((booking) =>
          bookingResponse(booking as unknown as Record<string, unknown>),
        ),

        occupancy: todayBookings.map((booking) =>
          bookingResponse(booking as unknown as Record<string, unknown>),
        ),
      });
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/completion/calendar-config",
  async (_request, response, next) => {
    try {
      response.json(await calendarFilters());
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/full-calendar/filters",
  async (_request, response, next) => {
    try {
      response.json(await calendarFilters());
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get("/full-calendar", async (request, response, next) => {
  try {
    const year =
      typeof request.query.year === "string" ? request.query.year : "";

    const month =
      typeof request.query.month === "string"
        ? request.query.month.padStart(2, "0")
        : "";

    const prefix = year && month ? `${year}-${month}` : "";

    const filter: Record<string, unknown> = {
      status: {
        $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
      },
    };

    if (prefix) {
      filter.$or = [
        {
          startDate: {
            $regex: `^${prefix}`,
          },
        },
        {
          endDate: {
            $regex: `^${prefix}`,
          },
        },
      ];
    }

    const reservations = await ReservationModel.find(filter)
      .sort({
        startDate: 1,
        startTime: 1,
      })
      .lean();

    const normalized = reservations.map((reservation) =>
      bookingResponse(reservation as unknown as Record<string, unknown>),
    );

    response.json({
      reservations: normalized,

      bookings: normalized,

      events: normalized,
    });
  } catch (error) {
    next(error);
  }
});

async function availability(requestBody: unknown, response: Response) {
  const body = availabilitySchema.parse(requestBody);

  const streamId = body.streamId ?? body.stream_id ?? body.fabricId ?? "";

  const startDate = body.startDate ?? body.start_date ?? "";

  const endDate = body.endDate ?? body.end_date ?? startDate;

  const fullDay = body.fullDay ?? body.full_day ?? true;

  const startTime = fullDay
    ? "00:00"
    : (body.startTime ?? body.start_time ?? "");

  const endTime = fullDay ? "23:59" : (body.endTime ?? body.end_time ?? "");

  if (!startDate || !endDate) {
    response.status(422).json({ detail: "Date range is required." });

    return;
  }

  const candidates = await ReservationModel.find({
    ...(streamId ? { streamId } : {}),

    status: {
      $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
    },

    startDate: {
      $lte: endDate,
    },

    endDate: {
      $gte: startDate,
    },
  }).lean();

  const conflicts = candidates.filter((candidate) => {
    if (fullDay || candidate.fullDay) {
      return true;
    }

    return (
      minutes(startTime) < minutes(candidate.endTime) &&
      minutes(endTime) > minutes(candidate.startTime)
    );
  });

  response.json({
    available: conflicts.length === 0,

    conflicts: conflicts.map((conflict) =>
      bookingResponse(conflict as unknown as Record<string, unknown>),
    ),

    occupied: conflicts.length > 0,

    occupiedBookings: conflicts.map((conflict) =>
      bookingResponse(conflict as unknown as Record<string, unknown>),
    ),
  });
}

adminUiCompatRouter.post(
  "/admin-team-calendar/range-time-availability",
  async (request, response, next) => {
    try {
      await availability(request.body, response);
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.post(
  "/full-calendar/range-time-availability",
  async (request, response, next) => {
    try {
      await availability(request.body, response);
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/macmini-folders/roots",
  async (_request, response) => {
    response.json({
      roots: [
        {
          path: "/Users/Superadmin",

          name: "Superadmin Home",

          label: "Superadmin Home",
        },
        {
          path: "/Users/Superadmin/macmini-fabric-control-mern",

          name: "Fabric Control MERN",

          label: "Fabric Control MERN",
        },
      ],
    });
  },
);

adminUiCompatRouter.get(
  "/macmini-folders/browse",
  async (request, response, next) => {
    try {
      const requested =
        typeof request.query.path === "string"
          ? request.query.path
          : allowedFolderRoot;

      const resolved = path.resolve(requested);

      if (
        resolved !== allowedFolderRoot &&
        !resolved.startsWith(`${allowedFolderRoot}${path.sep}`)
      ) {
        response.status(403).json({
          detail: "Folder path is outside the allowed Mac Mini root.",
        });

        return;
      }

      const entries = await fs.readdir(resolved, {
        withFileTypes: true,
      });

      const folders = entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => ({
          name: entry.name,

          path: path.join(resolved, entry.name),

          type: "directory",

          isDirectory: true,

          is_directory: true,
        }))
        .sort((left, right) => left.name.localeCompare(right.name));

      response.json({
        currentPath: resolved,

        current_path: resolved,

        parentPath:
          resolved === allowedFolderRoot ? null : path.dirname(resolved),

        parent_path:
          resolved === allowedFolderRoot ? null : path.dirname(resolved),

        folders,
        entries: folders,
      });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code === "ENOENT" || code === "ENOTDIR") {
        response.status(404).json({
          detail: "Folder was not found.",
        });

        return;
      }

      next(error);
    }
  },
);
