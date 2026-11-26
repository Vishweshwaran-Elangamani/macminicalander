import { Router, type Response } from "express";
import { z } from "zod";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import { CalendarConfigurationModel } from "../models/calendar-configuration.model.js";
import { AuditLogModel } from "../models/audit-log.model.js";
import { writeAuditLog } from "../services/audit.service.js";

export const calendarConfigurationRouter = Router();
calendarConfigurationRouter.use(requireAuthenticatedUser, requireAdmin);
type Actor = { userId: string; email: string; role: string };
const actor = (response: Response) => response.locals.currentUser as Actor;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const input = z
  .object({
    maximum_booking_days: z.coerce.number().int().min(1).max(31),
    current_month_only: z.coerce.boolean(),
    future_month_requires_approval: z.coerce.boolean(),
    allow_past_dates: z.coerce.boolean(),
    reason_min_length: z.coerce.number().int().min(3).max(100),
    reason_max_length: z.coerce.number().int().min(50).max(2000),
    conflict_policy: z.enum([
      "BLOCK",
      "REQUIRE_ADMIN_APPROVAL",
      "ALLOW_WITH_WARNING",
    ]),
    week_starts_on: z.enum(["SUNDAY", "MONDAY"]),
    default_view: z.enum(["MONTH", "LIST"]),
    show_cancelled: z.coerce.boolean(),
    default_start_time: time,
    default_end_time: time,
    allow_user_time_change: z.coerce.boolean(),
    change_reason: z.string().trim().min(3).max(2000),
  })
  .superRefine((value, context) => {
    if (value.reason_min_length > value.reason_max_length)
      context.addIssue({
        code: "custom",
        path: ["reason_min_length"],
        message: "Minimum reason length cannot exceed maximum.",
      });
    if (value.default_start_time >= value.default_end_time)
      context.addIssue({
        code: "custom",
        path: ["default_end_time"],
        message: "Default end time must be later than start time.",
      });
    if (value.change_reason.length < value.reason_min_length)
      context.addIssue({
        code: "custom",
        path: ["change_reason"],
        message: "Change reason is shorter than the configured minimum.",
      });
  });
async function getConfiguration() {
  return CalendarConfigurationModel.findOneAndUpdate(
    { configurationId: "PRIMARY" },
    { $setOnInsert: { configurationId: "PRIMARY" } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}
const dto = (item: any) => ({
  maximum_booking_days: item.maximumBookingDays,
  current_month_only: Number(item.currentMonthOnly),
  future_month_requires_approval: Number(item.futureMonthRequiresApproval),
  allow_past_dates: Number(item.allowPastDates),
  reason_min_length: item.reasonMinLength,
  reason_max_length: item.reasonMaxLength,
  conflict_policy: item.conflictPolicy,
  week_starts_on: item.weekStartsOn,
  default_view: item.defaultView,
  show_cancelled: Number(item.showCancelled),
  default_start_time: item.defaultStartTime,
  default_end_time: item.defaultEndTime,
  allow_user_time_change: Number(item.allowUserTimeChange),
  updated_by: item.updatedBy ?? null,
  updated_at: item.updatedAt?.toISOString?.() ?? item.updatedAt ?? null,
});
calendarConfigurationRouter.get(
  "/admin/completion/calendar-config",
  async (_request, response, next) => {
    try {
      response.json({ configuration: dto(await getConfiguration()) });
    } catch (error) {
      next(error);
    }
  },
);
calendarConfigurationRouter.put(
  "/admin/completion/calendar-config",
  async (request, response, next) => {
    try {
      const payload = input.parse(request.body);
      const current = actor(response);
      const item: any = await getConfiguration();
      const previousValue = dto(item);
      Object.assign(item, {
        maximumBookingDays: payload.maximum_booking_days,
        currentMonthOnly: payload.current_month_only,
        futureMonthRequiresApproval: payload.future_month_requires_approval,
        allowPastDates: payload.allow_past_dates,
        reasonMinLength: payload.reason_min_length,
        reasonMaxLength: payload.reason_max_length,
        conflictPolicy: payload.conflict_policy,
        weekStartsOn: payload.week_starts_on,
        defaultView: payload.default_view,
        showCancelled: payload.show_cancelled,
        defaultStartTime: payload.default_start_time,
        defaultEndTime: payload.default_end_time,
        allowUserTimeChange: payload.allow_user_time_change,
        updatedBy: current.email,
      });
      await item.save();
      await writeAuditLog({
        actorUserId: current.userId,
        actorEmail: current.email,
        actorRole: current.role,
        action: "CALENDAR_CONFIGURATION_UPDATED",
        entityType: "CALENDAR_CONFIGURATION",
        entityId: "PRIMARY",
        previousValue,
        newValue: dto(item),
        reason: payload.change_reason,
        result: "SUCCESS",
      });
      response.json({
        message: "Calendar configuration saved successfully.",
        configuration: dto(item),
      });
    } catch (error) {
      next(error);
    }
  },
);

const pageMap: Record<string, { actions: string[]; entityTypes: string[] }> = {
  practices: {
    actions: [
      "PRACTICE_CREATED",
      "PRACTICE_UPDATED",
      "PRACTICE_DISABLED",
      "PRACTICE_ACTIVATED",
    ],
    entityTypes: ["PRACTICE"],
  },
  users: {
    actions: [
      "USER_CREATED",
      "USER_UPDATED",
      "USER_DISABLED",
      "USER_ACTIVATED",
      "USER_PASSWORD_RESET",
      "USER_DELETED",
    ],
    entityTypes: ["USER"],
  },
  streams: {
    actions: [
      "STREAM_CREATED",
      "STREAM_UPDATED",
      "STREAM_DISABLED",
      "STREAM_ACTIVATED",
    ],
    entityTypes: ["STREAM"],
  },
  "approved-vms": {
    actions: [
      "TEMPLATE_CREATED",
      "TEMPLATE_UPDATED",
      "TEMPLATE_DELETED",
      "TEMPLATE_STATUS_CHANGED",
    ],
    entityTypes: ["TEMPLATE"],
  },
  calendar: {
    actions: [
      "ADMIN_BOOKING_CREATED",
      "ADMIN_BOOKING_UPDATED",
      "ADMIN_BOOKING_REMOVED_RELEASED",
      "ADMIN_BOOKING_REMOVED_BLOCKED",
      "USER_BOOKING_CREATED",
      "USER_BOOKING_UPDATED",
      "USER_BOOKING_CANCELLED",
    ],
    entityTypes: ["RESERVATION"],
  },
  "calendar-configuration": {
    actions: [
      "CALENDAR_CONFIGURATION_UPDATED",
      "CALENDAR_PURPOSE_CREATED",
      "CALENDAR_PURPOSE_UPDATED",
      "CALENDAR_PURPOSE_DISABLED",
      "CALENDAR_PURPOSE_ACTIVATED",
    ],
    entityTypes: ["CALENDAR_CONFIGURATION", "CALENDAR_PURPOSE"],
  },
  bookings: {
    actions: [
      "ADMIN_BOOKING_CREATED",
      "ADMIN_BOOKING_UPDATED",
      "ADMIN_BOOKING_REMOVED_RELEASED",
      "ADMIN_BOOKING_REMOVED_BLOCKED",
      "USER_BOOKING_CREATED",
      "USER_BOOKING_UPDATED",
      "USER_BOOKING_CANCELLED",
    ],
    entityTypes: ["RESERVATION"],
  },
  conflicts: {
    actions: ["CONFLICT_APPROVED", "CONFLICT_REJECTED", "CONFLICT_CREATED"],
    entityTypes: ["CONFLICT"],
  },
  "vm-inventory": {
    actions: ["VM_CREATED", "VM_UPDATED", "VM_DELETED", "VM_STATUS_CHANGED"],
    entityTypes: ["VM", "TEMPLATE"],
  },
};
const page = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
calendarConfigurationRouter.get(
  "/admin/page-logs/:pageKey/actions",
  async (request, response) => {
    const entry = pageMap[page(request.params.pageKey)];
    if (!entry) {
      response.status(404).json({ detail: "Page Log key not found." });
      return;
    }
    response.json({ actions: entry.actions });
  },
);
calendarConfigurationRouter.get(
  "/admin/page-logs/:pageKey",
  async (request, response, next) => {
    try {
      const pageKey = page(request.params.pageKey);
      const entry = pageMap[pageKey];
      if (!entry) {
        response.status(404).json({ detail: "Page Log key not found." });
        return;
      }
      const pageNumber = Math.max(1, Number(request.query.page ?? 1) || 1);
      const pageSize = Math.min(
        100,
        Math.max(1, Number(request.query.page_size ?? 25) || 25),
      );
      const filter: any = { entityType: { $in: entry.entityTypes } };
      if (typeof request.query.action === "string" && request.query.action)
        filter.action = request.query.action;
      if (typeof request.query.result === "string" && request.query.result)
        filter.result = request.query.result;
      if (
        typeof request.query.actor_email === "string" &&
        request.query.actor_email.trim()
      )
        filter.actorEmail = {
          $regex: request.query.actor_email.trim(),
          $options: "i",
        };
      if (
        typeof request.query.entity_id === "string" &&
        request.query.entity_id.trim()
      )
        filter.entityId = request.query.entity_id.trim();
      if (
        typeof request.query.search === "string" &&
        request.query.search.trim()
      ) {
        const regex = { $regex: request.query.search.trim(), $options: "i" };
        filter.$or = [
          { action: regex },
          { actorEmail: regex },
          { entityType: regex },
          { entityId: regex },
          { reason: regex },
        ];
      }
      const [logs, total] = await Promise.all([
        AuditLogModel.find(filter)
          .sort({ timestamp: -1 })
          .skip((pageNumber - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        AuditLogModel.countDocuments(filter),
      ]);
      response.json({
        pageKey,
        page: pageNumber,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        logs: logs.map((log: any) => ({
          auditId: log.auditId,
          timestamp: log.timestamp,
          action: log.action,
          result: log.result,
          actorUserId: log.actorUserId,
          actorEmail: log.actorEmail,
          actorRole: log.actorRole,
          entityType: log.entityType,
          entityId: log.entityId,
          previousValue: log.previousValue ?? null,
          newValue: log.newValue ?? null,
          reason: log.reason ?? null,
          errorDetails: log.errorDetails ?? null,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);
