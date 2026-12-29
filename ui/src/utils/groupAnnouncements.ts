import type { GroupAnnouncement, GroupScoped } from '@moijia/client';

/** A group's announcement threads, highest priority first. Each thread's current text is its first entry. */
export function groupAnnouncements(
  group: Pick<GroupScoped, 'announcement' | 'announcements'>
): GroupAnnouncement[] {
  if (group.announcements) {
    return group.announcements
      .filter((a) => a.entries?.length)
      .sort((a, b) => a.position - b.position);
  }
  const body = (group.announcement ?? '').trim();
  if (!body) return [];
  const entry = { id: 'legacy', body, createdAt: '', updatedAt: '' };
  return [{ id: 'legacy', position: 1, createdAt: '', entries: [entry] }];
}
