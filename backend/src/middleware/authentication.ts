import type { NextFunction, Request, Response } from "express";

import { UserModel } from "../models/user.model.js";

export type ApplicationRole = "SUPERADMIN" | "ADMIN" | "USER";

export async function requireAuthenticatedUser(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = request.session.userId;

    if (!userId) {
      response.status(401).json({
        detail: "Authentication required.",
      });
      return;
    }

    const user = await UserModel.findOne({
      userId,
      status: "ACTIVE",
    }).lean();

    if (!user) {
      request.session.destroy(() => undefined);

      response.status(401).json({
        detail: "Authentication required.",
      });
      return;
    }

    response.locals.currentUser = user;

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...allowedRoles: ApplicationRole[]) {
  return function roleMiddleware(
    _request: Request,
    response: Response,
    next: NextFunction,
  ): void {
    const currentUser = response.locals.currentUser as
      | {
          role?: ApplicationRole;
        }
      | undefined;

    if (!currentUser?.role || !allowedRoles.includes(currentUser.role)) {
      response.status(403).json({
        detail: "Access denied.",
      });
      return;
    }

    next();
  };
}

export const requireSuperadmin = requireRole("SUPERADMIN");

export const requireAdmin = requireRole("ADMIN", "SUPERADMIN");

export const requireUser = requireRole("USER");
