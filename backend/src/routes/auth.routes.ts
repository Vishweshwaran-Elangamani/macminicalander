import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";

import { requireAuthenticatedUser } from "../middleware/authentication.js";

import { UserModel } from "../models/user.model.js";

import { writeAuditLog } from "../services/audit.service.js";

export const authRouter = Router();

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),

  password: z.string().min(1).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),

  newPassword: z.string().min(8).max(128),
});

authRouter.post("/login", async (request, response, next) => {
  try {
    const payload = loginSchema.parse(request.body);

    const user = await UserModel.findOne({
      email: payload.email,
    });

    if (!user || user.status !== "ACTIVE") {
      response.status(401).json({
        detail: "Invalid email or password.",
      });
      return;
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      response.status(423).json({
        detail: "The account is temporarily locked.",
      });
      return;
    }

    const validPassword = await bcrypt.compare(
      payload.password,
      user.passwordHash,
    );

    if (!validPassword) {
      user.failedLoginAttempts += 1;

      if (user.failedLoginAttempts >= 5) {
        user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      }

      await user.save();

      response.status(401).json({
        detail: "Invalid email or password.",
      });
      return;
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();

    await user.save();

    await new Promise<void>((resolve, reject) => {
      request.session.regenerate((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    request.session.userId = user.userId;

    request.session.role = user.role;

    request.session.email = user.email;

      await writeAuditLog({
        actorUserId: user.userId,
        actorEmail: user.email,
        actorRole: user.role,
        action: "LOGIN_SUCCESS",
        entityType: "SESSION",
        entityId: request.sessionID,
        result: "SUCCESS",
      });

    response.json({
      message: "Login successful.",

      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (error) {
    next(error);
  }
});

// frontend-compatible-session-route
authRouter.get("/session", async (request, response, next) => {
  try {
    const userId = request.session.userId;

    if (!userId) {
      response.status(200).json({
        authenticated: false,
        user: null,
      });
      return;
    }

    const user = await UserModel.findOne({
      userId,
      status: "ACTIVE",
    }).lean();

    if (!user) {
      request.session.destroy(() => undefined);

      response.status(200).json({
        authenticated: false,
        user: null,
      });
      return;
    }

    response.status(200).json({
      authenticated: true,

      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuthenticatedUser, (_request, response) => {
  const user = response.locals.currentUser as {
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
      mustChangePassword: user.mustChangePassword,
    },
  });
});

authRouter.post("/logout", (request, response, next) => {
  request.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }

    response.clearCookie("fabric_control_mern_session");

    response.json({
      message: "Logout successful.",
    });
  });
});

authRouter.post(
  "/change-password",
  requireAuthenticatedUser,
  async (request, response, next) => {
    try {
      const payload = changePasswordSchema.parse(request.body);

      const user = await UserModel.findOne({
        userId: request.session.userId,
      });

      if (!user) {
        response.status(404).json({
          detail: "User not found.",
        });
        return;
      }

      const correctPassword = await bcrypt.compare(
        payload.currentPassword,
        user.passwordHash,
      );

      if (!correctPassword) {
        response.status(400).json({
          detail: "Current password is incorrect.",
        });
        return;
      }

      const samePassword = await bcrypt.compare(
        payload.newPassword,
        user.passwordHash,
      );

      if (samePassword) {
        response.status(400).json({
          detail: "New password must be different.",
        });
        return;
      }

      user.passwordHash = await bcrypt.hash(payload.newPassword, 12);

      user.mustChangePassword = false;
      user.passwordChangedAt = new Date();

      await user.save();

      response.json({
        message: "Password changed successfully.",
      });
    } catch (error) {
      next(error);
    }
  },
);
