import { Router } from "express";
import { z } from "zod";

import {
  requireAuthenticatedUser,
  requireSuperadmin,
} from "../middleware/authentication.js";

import { AuditLogModel } from "../models/audit-log.model.js";

export const auditRouter = Router();

const querySchema = z.object({
  search: z.string().trim().optional(),

  action: z.string().trim().optional(),

  result: z.enum(["ALL", "SUCCESS", "FAILURE"]).default("ALL"),

  page: z.coerce.number().int().positive().default(1),

  pageSize: z.coerce.number().int().min(1).max(200).default(50),

  limit: z.coerce.number().int().min(1).max(500).optional(),
});

auditRouter.get(
  "/",
  requireAuthenticatedUser,
  requireSuperadmin,
  async (request, response, next) => {
    try {
      const query = querySchema.parse(request.query);

      const filter: Record<string, unknown> = {};

      if (query.action) {
        filter.action = query.action;
      }

      if (query.result !== "ALL") {
        filter.result = query.result;
      }

      if (query.search) {
        filter.$or = [
          {
            actorEmail: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            action: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            entityType: {
              $regex: query.search,
              $options: "i",
            },
          },
          {
            entityId: {
              $regex: query.search,
              $options: "i",
            },
          },
        ];
      }

      const effectivePageSize = query.limit ?? query.pageSize;

      const skip = (query.page - 1) * effectivePageSize;

      const [logs, total] = await Promise.all([
        AuditLogModel.find(filter)
          .sort({
            timestamp: -1,
          })
          .skip(skip)
          .limit(effectivePageSize)
          .lean(),

        AuditLogModel.countDocuments(filter),
      ]);

      response.json({
        logs: logs.map((log) => ({
          auditId: log.auditId,
          timestamp: log.timestamp,
          actorUserId: log.actorUserId,
          actorEmail: log.actorEmail,
          actorRole: log.actorRole,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          previousValue: log.previousValue,
          newValue: log.newValue,
          reason: log.reason,
          result: log.result,
          errorDetails: log.errorDetails,
          hostAccount: log.hostAccount,
        })),

        pagination: {
          page: query.page,
          pageSize: effectivePageSize,
          total,
          totalPages: Math.ceil(total / effectivePageSize),
        },
      });
    } catch (error) {
      next(error);
    }
  },
);
