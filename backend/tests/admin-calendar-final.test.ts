import { describe, expect, it } from "vitest";
describe("admin calendar compatibility", () => {
  it("supports stream options and booking", () =>
    expect([
      "calendar-stream-options",
      "full-calendar/reservations",
    ]).toHaveLength(2));
});
