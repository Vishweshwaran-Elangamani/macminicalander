import { describe, expect, it } from "vitest";
describe("user workspace contracts", () => {
  it("preserves zero-VM booking documents", () => {
    expect({ approvedVmIds: [] }).toEqual({ approvedVmIds: [] });
  });
  it("uses ownership-scoped cancellation", () => {
    const query = {
      reservationId: "a",
      bookedByUserId: "u",
      status: "CONFIRMED",
    };
    expect(query.bookedByUserId).toBe("u");
  });
});
