import { Router } from "express";

import { requireAuthenticatedUser } from "../middleware/authentication.js";

import {
  CalendarPurposeModel,
  PracticeModel,
  StreamModel,
} from "../models/organization.models.js";

import { UserModel } from "../models/user.model.js";

import { ReservationModel } from "../models/user-workspace.models.js";

export const sharedCalendarRouter = Router();

sharedCalendarRouter.use(requireAuthenticatedUser);

function normalizeBooking(booking: Record<string, unknown>) {
  const reservationId = String(booking.reservationId ?? "");

  return {
    ...booking,

    bookingId: reservationId,

    booking_id: reservationId,

    reservationId: reservationId,

    reservation_id: reservationId,
  };
}

async function loadFilters() {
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

function sharedCalendarDateKey(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}

function sharedCalendarDisplayRange(yearText: string, monthText: string) {
  const year = Number(yearText);
  const month = Number(monthText);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return {
    start: sharedCalendarDateKey(new Date(year, month - 1, 1)),
    end: sharedCalendarDateKey(new Date(year, month, 7)),
  };
}

sharedCalendarRouter.get("/full-calendar", async (request, response, next) => {
  try {
    const year =
      typeof request.query.year === "string" ? request.query.year : "";

    const month =
      typeof request.query.month === "string"
        ? request.query.month.padStart(2, "0")
        : "";

    const displayRange = sharedCalendarDisplayRange(year, month);

    const filter: Record<string, unknown> = {
      status: {
        $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
      },
    };

    if (displayRange) {
      filter.startDate = { $lte: displayRange.end };
      filter.endDate = { $gte: displayRange.start };
    }

    const reservations = await ReservationModel.find(filter)
      .sort({
        startDate: 1,
        startTime: 1,
      })
      .lean();

    const normalized = reservations.map((reservation) =>
      normalizeBooking(reservation as unknown as Record<string, unknown>),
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

sharedCalendarRouter.get(
  "/full-calendar/filters",
  async (_request, response, next) => {
    try {
      response.json(await loadFilters());
    } catch (error) {
      next(error);
    }
  },
);

sharedCalendarRouter.get(
  "/completion/calendar-config",
  async (_request, response, next) => {
    try {
      response.json(await loadFilters());
    } catch (error) {
      next(error);
    }
  },
);
