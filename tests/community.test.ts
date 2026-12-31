import { describe, expect, it } from "vitest";
import { canModerateCommunity, canPostInCommunity, canViewCommunity, canViewCommunityPost } from "../src/modules/community/community.logic";

describe("community permissions", () => {
  it("only main admin/admin/editor can post", () => {
    expect(canPostInCommunity("MAIN_ADMIN")).toBe(true);
    expect(canPostInCommunity("EDITOR")).toBe(true);
    expect(canPostInCommunity("MEMBER")).toBe(false);
    expect(canPostInCommunity(null)).toBe(false);
  });
  it("editor cannot moderate", () => {
    expect(canModerateCommunity("ADMIN")).toBe(true);
    expect(canModerateCommunity("EDITOR")).toBe(false);
  });
  it("private community hidden from non-members", () => {
    expect(canViewCommunity("PRIVATE", null, false)).toBe(false);
    expect(canViewCommunity("PRIVATE", "MEMBER", false)).toBe(true);
    expect(canViewCommunity("PUBLIC", null, false)).toBe(true);
  });
  it("members-only post needs membership or access code", () => {
    expect(canViewCommunityPost("MEMBERS", null, false, false)).toBe(false);
    expect(canViewCommunityPost("MEMBERS", null, true, false)).toBe(true);
    expect(canViewCommunityPost("MEMBERS", "MEMBER", false, false)).toBe(true);
    expect(canViewCommunityPost("PUBLIC", null, false, false)).toBe(true);
  });
});
