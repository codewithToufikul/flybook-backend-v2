import { describe, expect, it } from "vitest";
import { directKey } from "../src/modules/chat/chat.logic";

describe("direct conversation key", () => {
  it("দুই দিক থেকে একই key", () => {
    expect(directKey("user-a", "user-b")).toBe(directKey("user-b", "user-a"));
  });
  it("আলাদা জুটির আলাদা key", () => {
    expect(directKey("user-a", "user-b")).not.toBe(directKey("user-a", "user-c"));
  });
});
