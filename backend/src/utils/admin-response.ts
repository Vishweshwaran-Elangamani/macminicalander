import type { UserDocument } from "../models/user.model.js";

type AdminSource = UserDocument & {
  createdAt?: Date;
  updatedAt?: Date;
};

export function adminResponse(admin: AdminSource) {
  return {
    userId: admin.userId,
    fullName: admin.fullName,
    email: admin.email,
    role: admin.role,
    status: admin.status,

    mustChangePassword: admin.mustChangePassword,

    lastLoginAt: admin.lastLoginAt ?? null,

    passwordChangedAt: admin.passwordChangedAt ?? null,

    createdAt: admin.createdAt ?? null,

    updatedAt: admin.updatedAt ?? null,
  };
}
