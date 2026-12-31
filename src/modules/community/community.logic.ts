import type { CommunityPrivacy, CommunityPostVisibility, CommunityRole } from "@prisma/client";

export function canPostInCommunity(role: CommunityRole | null): boolean {
  return role === "MAIN_ADMIN" || role === "ADMIN" || role === "EDITOR";
}
export function canModerateCommunity(role: CommunityRole | null): boolean {
  return role === "MAIN_ADMIN" || role === "ADMIN";
}
export function canViewCommunity(privacy: CommunityPrivacy, role: CommunityRole | null, isPlatformAdmin: boolean): boolean {
  if (isPlatformAdmin) return true;
  if (privacy === "PUBLIC") return true;
  return role !== null;
}
export function canViewCommunityPost(
  visibility: CommunityPostVisibility,
  role: CommunityRole | null,
  hasAccessCode: boolean,
  isPlatformAdmin: boolean,
): boolean {
  if (isPlatformAdmin || hasAccessCode) return true;
  if (visibility === "PUBLIC") return true;
  return role !== null;
}
