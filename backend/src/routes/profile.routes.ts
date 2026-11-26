import { Router } from "express";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  requireAuthenticatedUser,
} from "../middleware/authentication.js";

import { PasswordHistoryModel } from
  "../models/password-history.model.js";

import { UserModel } from
  "../models/user.model.js";

import { writeAuditLog } from
  "../services/audit.service.js";

export const profileRouter = Router();

const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1)
    .max(128)
    .optional(),

  current_password: z
    .string()
    .min(1)
    .max(128)
    .optional(),

  newPassword: z
    .string()
    .min(12)
    .max(128)
    .optional(),

  new_password: z
    .string()
    .min(12)
    .max(128)
    .optional(),

  confirmPassword: z
    .string()
    .max(128)
    .optional(),

  confirm_password: z
    .string()
    .max(128)
    .optional(),
});

profileRouter.get(
  "/",
  requireAuthenticatedUser,
  (_request, response) => {
    const user =
      response.locals.currentUser as {
        userId: string;
        fullName: string;
        email: string;
        role: string;
        status: string;
        mustChangePassword: boolean;
      };

    response.json({
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        mustChangePassword:
          user.mustChangePassword,
      },
    });
  },
);

profileRouter.post(
  "/change-password",
  requireAuthenticatedUser,
  async (request, response, next) => {
    try {
      const parsed =
        changePasswordSchema.parse(
          request.body,
        );

      const currentPassword =
        parsed.currentPassword ??
        parsed.current_password;

      const newPassword =
        parsed.newPassword ??
        parsed.new_password;

      const confirmPassword =
        parsed.confirmPassword ??
        parsed.confirm_password ??
        newPassword;

      if (
        !currentPassword ||
        !newPassword
      ) {
        response.status(422).json({
          detail:
            "Current password and new password are required.",
        });
        return;
      }

      if (
        newPassword !==
        confirmPassword
      ) {
        response.status(400).json({
          detail:
            "New password and confirmation do not match.",
        });
        return;
      }

      if (
        !/[A-Z]/.test(newPassword) ||
        !/[a-z]/.test(newPassword) ||
        !/[0-9]/.test(newPassword) ||
        !/[^A-Za-z0-9]/.test(newPassword)
      ) {
        response.status(400).json({
          detail:
            "Password must contain uppercase, lowercase, number, and symbol.",
        });
        return;
      }

      const user =
        await UserModel.findOne({
          userId:
            request.session.userId,
          status: "ACTIVE",
        });

      if (!user) {
        response.status(404).json({
          detail: "User not found.",
        });
        return;
      }

      const currentIsCorrect =
        await bcrypt.compare(
          currentPassword,
          user.passwordHash,
        );

      if (!currentIsCorrect) {
        response.status(400).json({
          detail:
            "Current password is incorrect.",
        });
        return;
      }

      if (
        await bcrypt.compare(
          newPassword,
          user.passwordHash,
        )
      ) {
        response.status(400).json({
          detail:
            "New password must differ from the current password.",
        });
        return;
      }

      const history =
        await PasswordHistoryModel
          .find({
            userId: user.userId,
          })
          .sort({
            changedAt: -1,
          })
          .limit(5)
          .lean();

      for (const item of history) {
        if (
          await bcrypt.compare(
            newPassword,
            item.passwordHash,
          )
        ) {
          response.status(400).json({
            detail:
              "The new password was used recently.",
          });
          return;
        }
      }

      const oldHash =
        user.passwordHash;

      await PasswordHistoryModel.create({
        passwordHistoryId:
          randomUUID(),

        userId: user.userId,
        passwordHash: oldHash,
        changedAt: new Date(),
      });

      user.passwordHash =
        await bcrypt.hash(
          newPassword,
          12,
        );

      user.mustChangePassword = false;
      user.passwordChangedAt =
        new Date();

      await user.save();

      await writeAuditLog({
        actorUserId: user.userId,
        actorEmail: user.email,
        actorRole: user.role,
        action: "PASSWORD_CHANGED",
        entityType: "USER",
        entityId: user.userId,
        result: "SUCCESS",
      });

      const cookieName =
        "fabric_control_mern_session";

      request.session.destroy(error => {
        if (error) {
          next(error);
          return;
        }

        response.clearCookie(cookieName);

        response.json({
          message:
            "Password changed successfully. Sign in again.",
          signedOut: true,
        });
      });
    } catch (error) {
      next(error);
    }
  },
);
