import { describe, expect, it } from "vitest";
import { canViewPost } from "../src/modules/social/social.logic";

const post = (privacy: "PUBLIC" | "FRIENDS" | "ONLY_ME") => ({
  authorId: "author-1",
  privacy,
  deletedAt: null,
});
const viewer = { id: "viewer-1", role: "USER" as const };
const admin = { id: "admin-1", role: "ADMIN" as const };
const ctx = (isFriend: boolean, blocked = false) => ({
  isFriend,
  isBlockedEitherWay: blocked,
});

describe("canViewPost", () => {
  it("public post সবাই দেখতে পারে", () => {
    expect(canViewPost(post("PUBLIC"), viewer, ctx(false))).toBe(true);
  });
  it("friends post শুধু friend দেখতে পারে", () => {
    expect(canViewPost(post("FRIENDS"), viewer, ctx(true))).toBe(true);
    expect(canViewPost(post("FRIENDS"), viewer, ctx(false))).toBe(false);
  });
  it("only-me post অন্য কেউ দেখতে পারে না, author পারে", () => {
    expect(canViewPost(post("ONLY_ME"), viewer, ctx(true))).toBe(false);
    expect(canViewPost(post("ONLY_ME"), { id: "author-1", role: "USER" }, ctx(false))).toBe(true);
  });
  it("blocked হলে public post-ও দেখা যায় না", () => {
    expect(canViewPost(post("PUBLIC"), viewer, ctx(true, true))).toBe(false);
  });
  it("admin moderation-এর জন্য দেখতে পারে, deleted post কেউ না", () => {
    expect(canViewPost(post("ONLY_ME"), admin, ctx(false))).toBe(true);
    expect(
      canViewPost({ ...post("PUBLIC"), deletedAt: new Date() }, admin, ctx(false)),
    ).toBe(false);
  });
});
