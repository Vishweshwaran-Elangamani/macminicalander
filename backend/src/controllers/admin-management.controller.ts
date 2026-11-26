import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import type { NextFunction, Request, Response } from "express";

import { UserModel } from "../models/user.model.js";

import { writeAuditLog } from "../services/audit.service.js";

import { createTemporaryPassword } from "../services/temporary-password.service.js";

import { adminResponse } from "../utils/admin-response.js";

import {
  adminListQuerySchema,
  adminReasonSchema,
  createAdminSchema,
  updateAdminSchema,
} from "../validators/admin-management.validators.js";

type CurrentUser = {
  userId: string;
  email: string;
  role: string;
};

function currentUser(response: Response): CurrentUser {
  return response.locals.currentUser as CurrentUser;
}

function routeParameter(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

async function findAdmin(userId: string) {
  return UserModel.findOne({
    userId,
    role: "ADMIN",
  });
}

export async function listAdmins(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = adminListQuerySchema.parse(request.query);

    const filter: Record<string, unknown> = {
      role: "ADMIN",
    };

    if (query.status !== "ALL") {
      filter.status = query.status;
    }

    if (query.search) {
      filter.$or = [
        {
          fullName: {
            $regex: query.search,
            $options: "i",
          },
        },
        {
          email: {
            $regex: query.search,
            $options: "i",
          },
        },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;

    const [admins, total] = await Promise.all([
      UserModel.find(filter)
        .sort({
          createdAt: -1,
        })
        .skip(skip)
        .limit(query.pageSize),

      UserModel.countDocuments(filter),
    ]);

    response.json({
      admins: admins.map(adminResponse),

      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = createAdminSchema.parse(request.body);

    const fullName = payload.fullName ?? payload.full_name;

    if (!fullName) {
      response.status(422).json({
        detail: "Admin full name is required.",
      });
      return;
    }

    const exists = await UserModel.exists({
      email: payload.email,
    });

    if (exists) {
      response.status(409).json({
        detail: "An account with this email already exists.",
      });
      return;
    }

    const temporaryPassword = createTemporaryPassword();

    const admin = await UserModel.create({
      userId: randomUUID(),
      fullName,
      email: payload.email,
      passwordHash: await bcrypt.hash(temporaryPassword, 12),
      role: "ADMIN",
      status: "ACTIVE",
      mustChangePassword: true,
    });

    const actor = currentUser(response);

    await writeAuditLog({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "ADMIN_CREATED",
      entityType: "USER",
      entityId: admin.userId,
      newValue: adminResponse(admin),
      reason: "Admin created by Superadmin",
      result: "SUCCESS",
    });

    response.status(201).json({
      message: "Admin created successfully.",
      admin: adminResponse(admin),
      temporaryPassword,
      temporary_password: temporaryPassword,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const admin = await findAdmin(routeParameter(request.params.userId));

    if (!admin) {
      response.status(404).json({
        detail: "Admin account not found.",
      });
      return;
    }

    response.json({
      admin: adminResponse(admin),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAdmin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = updateAdminSchema.parse(request.body);

    const admin = await findAdmin(routeParameter(request.params.userId));

    if (!admin) {
      response.status(404).json({
        detail: "Admin account not found.",
      });
      return;
    }

    const previousValue = adminResponse(admin);

    const fullName = payload.fullName ?? payload.full_name;

    if (fullName) {
      admin.fullName = fullName;
    }

    if (payload.email && payload.email !== admin.email) {
      const emailExists = await UserModel.exists({
        email: payload.email,
        userId: {
          $ne: admin.userId,
        },
      });

      if (emailExists) {
        response.status(409).json({
          detail: "An account with this email already exists.",
        });
        return;
      }

      admin.email = payload.email;
    }

    await admin.save();

    const actor = currentUser(response);

    await writeAuditLog({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "ADMIN_UPDATED",
      entityType: "USER",
      entityId: admin.userId,
      previousValue,
      newValue: adminResponse(admin),
      result: "SUCCESS",
    });

    response.json({
      message: "Admin updated successfully.",
      admin: adminResponse(admin),
    });
  } catch (error) {
    next(error);
  }
}

export async function resetAdminPassword(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = adminReasonSchema.parse(request.body);

    const admin = await findAdmin(routeParameter(request.params.userId));

    if (!admin) {
      response.status(404).json({
        detail: "Admin account not found.",
      });
      return;
    }

    const temporaryPassword = createTemporaryPassword();

    admin.passwordHash = await bcrypt.hash(temporaryPassword, 12);

    admin.mustChangePassword = true;
    admin.failedLoginAttempts = 0;
    admin.lockedUntil = null;
    admin.passwordChangedAt = new Date();

    await admin.save();

    const actor = currentUser(response);

    await writeAuditLog({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "ADMIN_PASSWORD_RESET",
      entityType: "USER",
      entityId: admin.userId,
      reason: payload.reason,
      result: "SUCCESS",
    });

    response.json({
      message: "Admin password reset successfully.",
      temporaryPassword,
      temporary_password: temporaryPassword,
      admin: adminResponse(admin),
    });
  } catch (error) {
    next(error);
  }
}
