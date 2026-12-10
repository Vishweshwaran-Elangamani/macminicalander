import { z } from "zod";

export const adminListQuerySchema =
  z.object({
    search: z
      .string()
      .trim()
      .optional(),

    status: z
      .enum([
        "ACTIVE",
        "DISABLED",
        "ALL",
      ])
      .default("ALL"),

    page: z.coerce
      .number()
      .int()
      .positive()
      .default(1),

    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(200)
      .default(50),
  });

export const createAdminSchema =
  z.object({
    fullName: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    full_name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    email: z
      .string()
      .trim()
      .email()
      .transform(value =>
        value.toLowerCase(),
      ),
  })
  .refine(
    value =>
      Boolean(
        value.fullName ??
        value.full_name,
      ),
    {
      message:
        "Admin full name is required.",
      path: ["fullName"],
    },
  );

export const updateAdminSchema =
  z.object({
    fullName: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    full_name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    email: z
      .string()
      .trim()
      .email()
      .transform(value =>
        value.toLowerCase(),
      )
      .optional(),
  })
  .refine(
    value =>
      Boolean(
        value.fullName ??
        value.full_name ??
        value.email,
      ),
    {
      message:
        "Provide at least one field to update.",
    },
  );

export const adminReasonSchema =
  z.object({
    reason: z
      .string()
      .trim()
      .min(5)
      .max(500),
  });

export const adminDeleteReasonSchema =
  z.object({
    reason: z
      .string()
      .trim()
      .min(3)
      .max(500),
  });

export type AdminListQuery =
  z.infer<
    typeof adminListQuerySchema
  >;

export type CreateAdminInput =
  z.infer<
    typeof createAdminSchema
  >;

export type UpdateAdminInput =
  z.infer<
    typeof updateAdminSchema
  >;
