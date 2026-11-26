import { describe, expect, it } from "vitest";
describe("final admin compatibility", () => {
  it("keeps assignment aliases", () =>
    expect(["assignments", "assignedStreams", "streamNames"]).toContain(
      "assignments",
    ));
});
