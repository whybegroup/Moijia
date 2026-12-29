import type { PrismaClient } from '@prisma/client';

/** Include in a user select so synchronous mappers can resolve group-specific names. */
export const GROUP_NAMES_SELECT = {
  where: { displayName: { not: null } },
  select: { groupId: true, displayName: true },
};

type NamedUser = {
  displayName: string;
  name: string;
  groupMemberships?: Array<{ groupId: string; displayName: string | null }>;
};

export function nameInGroup(user: NamedUser, groupId: string | null | undefined): string {
  return user.groupMemberships?.find((m) => m.groupId === groupId)?.displayName || user.displayName || user.name;
}

/** Group-specific display name, falling back to the profile name. */
export async function groupDisplayName(
  prisma: PrismaClient,
  groupId: string | null | undefined,
  userId: string,
  fallback: string
): Promise<string> {
  if (!groupId) return fallback;
  const member = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { displayName: true },
  });
  return member?.displayName || fallback;
}

export async function groupDisplayNames(prisma: PrismaClient, groupId: string): Promise<Map<string, string>> {
  const rows = await prisma.groupMember.findMany({
    where: { groupId, displayName: { not: null } },
    select: { userId: true, displayName: true },
  });
  return new Map(rows.map((r) => [r.userId, r.displayName!]));
}
