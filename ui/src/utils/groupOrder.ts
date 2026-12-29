import type { GroupScoped } from '@moijia/client';

export function isListMembershipGroup(g: GroupScoped): boolean {
  return (
    g.membershipStatus === 'member' ||
    g.membershipStatus === 'admin' ||
    g.membershipStatus === 'pending'
  );
}

export function filterListGroups(allGroups: GroupScoped[]): GroupScoped[] {
  return allGroups.filter((g) => !g.deletedAt && isListMembershipGroup(g));
}

/** Alphanumeric, case-insensitive order by name. */
export function sortGroupsByName<T extends { id: string; name: string }>(groups: T[]): T[] {
  return [...groups].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' }) ||
      a.id.localeCompare(b.id)
  );
}
