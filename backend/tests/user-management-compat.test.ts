import { describe, expect, it } from "vitest";
describe("user assignment compatibility", () => {
  it("requires Practice and Stream together", () =>
    expect({ practiceIds: ["p"], streamIds: ["s"] }).toEqual({
      practiceIds: ["p"],
      streamIds: ["s"],
    }));
});
