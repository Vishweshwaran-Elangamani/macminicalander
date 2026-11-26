import { describe, expect, it } from "vitest";

import { createTemporaryPassword } from "../src/services/temporary-password.service.js";

import {
  adminReasonSchema,
  createAdminSchema,
  updateAdminSchema,
} from "../src/validators/admin-management.validators.js";

describe("Admin Management foundation", () => {
  it("creates a policy-compliant temporary password", () => {
    const password = createTemporaryPassword();

    expect(password.length).toBeGreaterThanOrEqual(12);

    expect(password).toMatch(/[A-Z]/);

    expect(password).toMatch(/[a-z]/);

    expect(password).toMatch(/[0-9]/);

    expect(password).toMatch(/[^A-Za-z0-9]/);
  });

  it("accepts the existing frontend create contract", () => {
    const result = createAdminSchema.parse({
      fullName: "MERN Test Admin",
      email: "ADMIN@FABRIC.LOCAL",
    });

    expect(result.email).toBe("admin@fabric.local");
  });

  it("requires meaningful reasons for sensitive actions", () => {
    expect(() =>
      adminReasonSchema.parse({
        reason: "no",
      }),
    ).toThrow();
  });

  it("rejects an empty update", () => {
    expect(() => updateAdminSchema.parse({})).toThrow();
  });
});
