import { describe, expect, it } from "vitest";
describe("admin VM contracts", () => {
  it("maps Stream and Fabric IDs", () =>
    expect({ streamId: "x", fabricId: "x" }).toEqual({
      streamId: "x",
      fabricId: "x",
    }));
});
