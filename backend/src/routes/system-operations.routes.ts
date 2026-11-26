import { Router } from "express";
import { z } from "zod";

import {
  requireAuthenticatedUser,
  requireSuperadmin,
} from "../middleware/authentication.js";

import { ControllerSettingsModel } from "../models/controller-settings.model.js";

import { SystemErrorModel } from "../models/system-error.model.js";

import { writeAuditLog } from "../services/audit.service.js";

export const systemOperationsRouter = Router();

systemOperationsRouter.use(requireAuthenticatedUser, requireSuperadmin);

type CurrentUser = {
  userId: string;
  email: string;
  role: string;
};

const enforcementModes = [
  "MONITOR_ONLY",
  "NOTIFY_ONLY",
  "WARN_AND_STOP",
  "STRICT",
] as const;

const enableSchema = z.object({
  reason: z.string().trim().min(10).max(500),

  enforcement_mode: z.enum(enforcementModes),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

const modeSchema = z.object({
  reason: z.string().trim().min(5).max(500),

  enforcement_mode: z.enum(enforcementModes),
});

const errorQuerySchema = z.object({
  status: z.enum(["ALL", "OPEN", "RESOLVED", "IGNORED"]).default("ALL"),

  severity: z
    .enum(["ALL", "INFO", "WARNING", "ERROR", "CRITICAL"])
    .default("ALL"),
});

function currentUser(
  response: Parameters<Parameters<typeof systemOperationsRouter.get>[1]>[1],
): CurrentUser {
  return response.locals.currentUser as CurrentUser;
}

async function getSettings() {
  return ControllerSettingsModel.findOneAndUpdate(
    {
      settingsId: "PRIMARY",
    },
    {
      $setOnInsert: {
        settingsId: "PRIMARY",
      },
    },
    {
      upsert: true,
      new: true,
    },
  );
}

function controllerResponse(settings: Awaited<ReturnType<typeof getSettings>>) {
  return {
    enabled: settings.controllerEnabled,

    monitoringEnabled: settings.monitoringEnabled,

    notificationsEnabled: settings.notificationsEnabled,

    terminalWarningsEnabled: settings.terminalWarningsEnabled,

    provisioningEnabled: settings.provisioningEnabled,

    automaticDeletionEnabled: settings.automaticDeletionEnabled,

    enforcementMode: settings.enforcementMode,

    firstActivationAt: settings.firstActivationAt,

    lastEnabledAt: settings.lastEnabledAt,

    lastDisabledAt: settings.lastDisabledAt,

    updatedAt: settings.updatedAt,
  };
}

function prerequisites() {
  return [
    {
      key: "MONGODB",
      label: "MongoDB database available",
      passed: true,
      details: "MongoDB connection is active.",
    },
    {
      key: "SYSTEM_AGENT",
      label: "System Agent installed and healthy",
      passed: false,
      details: "System Agent migration is pending.",
    },
    {
      key: "LEGACY_CLASSIFICATION",
      label: "Existing VMs classified",
      passed: false,
      details: "Legacy VM classification is pending.",
    },
  ];
}

systemOperationsRouter.get(
  "/system-control",
  async (_request, response, next) => {
    try {
      const settings = await getSettings();

      const checks = prerequisites();

      response.json({
        controller: controllerResponse(settings),

        prerequisites: checks,

        activationAllowed: checks.every((check) => check.passed),
      });
    } catch (error) {
      next(error);
    }
  },
);

systemOperationsRouter.post(
  "/system-control/enable",
  async (request, response, next) => {
    try {
      const payload = enableSchema.parse(request.body);

      const checks = prerequisites();

      const failed = checks.filter((check) => !check.passed);

      if (failed.length > 0) {
        response.status(409).json({
          detail: {
            message:
              "Controller activation is blocked until all prerequisites are complete.",

            failed,
          },
        });
        return;
      }

      const settings = await getSettings();

      if (settings.controllerEnabled) {
        response.status(409).json({
          detail: "Fabric Controller is already ON.",
        });
        return;
      }

      const previousValue = controllerResponse(settings);

      const now = new Date();

      settings.controllerEnabled = true;

      settings.monitoringEnabled = true;

      settings.notificationsEnabled =
        payload.enforcement_mode !== "MONITOR_ONLY";

      settings.terminalWarningsEnabled = ["WARN_AND_STOP", "STRICT"].includes(
        payload.enforcement_mode,
      );

      settings.enforcementMode = payload.enforcement_mode;

      settings.firstActivationAt ??= now;

      settings.lastEnabledAt = now;

      const actor = currentUser(response);

      settings.updatedBy = actor.userId;

      await settings.save();

      await writeAuditLog({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "SYSTEM_CONTROL_ENABLED",
        entityType: "CONTROLLER_SETTINGS",
        entityId: settings.settingsId,
        previousValue,
        newValue: controllerResponse(settings),
        reason: payload.reason,
        result: "SUCCESS",
      });

      response.json({
        message: "Fabric Controller enabled successfully.",

        controller: controllerResponse(settings),
      });
    } catch (error) {
      next(error);
    }
  },
);

systemOperationsRouter.post(
  "/system-control/disable",
  async (request, response, next) => {
    try {
      const payload = reasonSchema.parse(request.body);

      const settings = await getSettings();

      if (!settings.controllerEnabled) {
        response.status(409).json({
          detail: "Fabric Controller is already OFF.",
        });
        return;
      }

      const previousValue = controllerResponse(settings);

      settings.controllerEnabled = false;

      settings.monitoringEnabled = false;

      settings.notificationsEnabled = false;

      settings.terminalWarningsEnabled = false;

      settings.provisioningEnabled = false;

      settings.automaticDeletionEnabled = false;

      settings.enforcementMode = "OFF";

      settings.lastDisabledAt = new Date();

      const actor = currentUser(response);

      settings.updatedBy = actor.userId;

      await settings.save();

      await writeAuditLog({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "SYSTEM_CONTROL_DISABLED",
        entityType: "CONTROLLER_SETTINGS",
        entityId: settings.settingsId,
        previousValue,
        newValue: controllerResponse(settings),
        reason: payload.reason,
        result: "SUCCESS",
      });

      response.json({
        message: "Fabric Controller disabled successfully.",

        controller: controllerResponse(settings),
      });
    } catch (error) {
      next(error);
    }
  },
);

systemOperationsRouter.post(
  "/system-control/enforcement-mode",
  async (request, response, next) => {
    try {
      const payload = modeSchema.parse(request.body);

      const settings = await getSettings();

      if (!settings.controllerEnabled) {
        response.status(409).json({
          detail: "Enable Fabric Controller before changing enforcement mode.",
        });
        return;
      }

      const previousValue = controllerResponse(settings);

      settings.enforcementMode = payload.enforcement_mode;

      settings.notificationsEnabled =
        payload.enforcement_mode !== "MONITOR_ONLY";

      settings.terminalWarningsEnabled = ["WARN_AND_STOP", "STRICT"].includes(
        payload.enforcement_mode,
      );

      const actor = currentUser(response);

      settings.updatedBy = actor.userId;

      await settings.save();

      await writeAuditLog({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "ENFORCEMENT_MODE_CHANGED",
        entityType: "CONTROLLER_SETTINGS",
        entityId: settings.settingsId,
        previousValue,
        newValue: controllerResponse(settings),
        reason: payload.reason,
        result: "SUCCESS",
      });

      response.json({
        message: "Enforcement mode updated successfully.",

        controller: controllerResponse(settings),
      });
    } catch (error) {
      next(error);
    }
  },
);

systemOperationsRouter.get(
  "/system-errors",
  async (request, response, next) => {
    try {
      const query = errorQuerySchema.parse(request.query);

      const filter: Record<string, unknown> = {};

      if (query.status !== "ALL") {
        filter.status = query.status;
      }

      if (query.severity !== "ALL") {
        filter.severity = query.severity;
      }

      const errors = await SystemErrorModel.find(filter)
        .sort({
          lastSeenAt: -1,
        })
        .lean();

      response.json({
        errors: errors.map((error) => ({
          error_id: error.errorId,
          source: error.source,
          severity: error.severity,
          error_type: error.errorType,
          message: error.message,
          technical_details: error.technicalDetails ?? null,
          status: error.status,
          first_seen_at: error.firstSeenAt,
          last_seen_at: error.lastSeenAt,
          occurrence_count: error.occurrenceCount,
          resolution_note: error.resolutionNote ?? null,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);

async function routeErrorId(request: {
  params: {
    errorId?: string | string[];
  };
}): Promise<string> {
  const value = request.params.errorId;

  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

systemOperationsRouter.post(
  "/system-errors/:errorId/resolve",
  async (request, response, next) => {
    try {
      const payload = reasonSchema.parse(request.body);

      const errorId = await routeErrorId(request);

      const actor = currentUser(response);

      const systemError = await SystemErrorModel.findOne({
        errorId,
      });

      if (!systemError) {
        response.status(404).json({
          detail: "System error not found.",
        });
        return;
      }

      systemError.status = "RESOLVED";

      systemError.resolutionNote = payload.reason;

      systemError.resolvedAt = new Date();

      systemError.resolvedBy = actor.userId;

      await systemError.save();

      await writeAuditLog({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "SYSTEM_ERROR_RESOLVED",
        entityType: "SYSTEM_ERROR",
        entityId: errorId,
        reason: payload.reason,
        result: "SUCCESS",
      });

      response.json({
        message: "System error resolved successfully.",
      });
    } catch (error) {
      next(error);
    }
  },
);

systemOperationsRouter.post(
  "/system-errors/:errorId/reopen",
  async (request, response, next) => {
    try {
      const payload = reasonSchema.parse(request.body);

      const errorId = await routeErrorId(request);

      const actor = currentUser(response);

      const systemError = await SystemErrorModel.findOne({
        errorId,
      });

      if (!systemError) {
        response.status(404).json({
          detail: "System error not found.",
        });
        return;
      }

      systemError.status = "OPEN";
      systemError.resolutionNote = payload.reason;
      systemError.resolvedAt = null;
      systemError.resolvedBy = null;

      await systemError.save();

      await writeAuditLog({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "SYSTEM_ERROR_REOPENED",
        entityType: "SYSTEM_ERROR",
        entityId: errorId,
        reason: payload.reason,
        result: "SUCCESS",
      });

      response.json({
        message: "System error reopened successfully.",
      });
    } catch (error) {
      next(error);
    }
  },
);
