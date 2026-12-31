import type { PostPrivacy, UserRole } from "@prisma/client";

export interface PostVisibilityInput {
  authorId: string;
  privacy: PostPrivacy;
  deletedAt: Date | null;
}

/** Post কে দেখতে পারবে — privacy + block + admin moderation। */
export function canViewPost(
  post: PostVisibilityInput,
  viewer: { id: string; role: UserRole },
  context: { isFriend: boolean; isBlockedEitherWay: boolean },
): boolean {
  if (post.deletedAt) return false;
  if (viewer.id === post.authorId) return true;
  if (context.isBlockedEitherWay) return false;
  if (viewer.role === "ADMIN" || viewer.role === "SUPER_ADMIN") return true;
  if (post.privacy === "PUBLIC") return true;
  if (post.privacy === "FRIENDS") return context.isFriend;
  return false; // ONLY_ME
}

export function isAdminRole(role: UserRole): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}
