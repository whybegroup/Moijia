import { useMemo } from 'react';
import { usePathname } from 'expo-router';
import { scopedGroupHref } from '../../utils/scopedNav';
import {
  isGroupStorageCategory,
  type GroupStorageCategory,
} from '../../utils/groupStorageCategories';

export type GroupSubpage =
  | { kind: 'overview' }
  | { kind: 'events' }
  | { kind: 'posts' }
  | { kind: 'polls' }
  | { kind: 'poll'; pollId: string }
  | { kind: 'event'; eventId: string }
  | { kind: 'members' }
  | { kind: 'settings' }
  | { kind: 'storage' }
  | { kind: 'storage-category'; category: GroupStorageCategory };

export function groupSubpageFromPathname(pathname: string, groupId: string): GroupSubpage {
  const idEsc = groupId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const storageCatMatch = pathname.match(new RegExp(`/groups?/${idEsc}/storage/([^/]+)`));
  if (storageCatMatch?.[1]) {
    const category = storageCatMatch[1];
    if (isGroupStorageCategory(category)) {
      return { kind: 'storage-category', category };
    }
    return { kind: 'storage' };
  }
  if (new RegExp(`/groups?/${idEsc}/storage`).test(pathname)) return { kind: 'storage' };

  const eventDetailMatch = pathname.match(new RegExp(`/groups?/${idEsc}/events/([^/]+)`));
  if (eventDetailMatch?.[1]) {
    return { kind: 'event', eventId: eventDetailMatch[1] };
  }
  if (new RegExp(`/groups?/${idEsc}/events`).test(pathname)) return { kind: 'events' };

  if (new RegExp(`/groups?/${idEsc}/forum`).test(pathname)) return { kind: 'posts' };
  if (new RegExp(`/groups?/${idEsc}/members`).test(pathname)) return { kind: 'members' };
  if (new RegExp(`/groups?/${idEsc}/settings`).test(pathname)) return { kind: 'settings' };

  const pollDetailMatch = pathname.match(new RegExp(`/groups?/${idEsc}/polls/([^/]+)`));
  if (pollDetailMatch?.[1]) {
    return { kind: 'poll', pollId: pollDetailMatch[1] };
  }
  if (new RegExp(`/groups?/${idEsc}/polls`).test(pathname)) return { kind: 'polls' };

  return { kind: 'overview' };
}

export function useGroupSubpage(groupId: string): GroupSubpage {
  const pathname = usePathname();
  return useMemo(() => groupSubpageFromPathname(pathname, groupId), [groupId, pathname]);
}

export function groupSubpageHref(
  groupId: string,
  subpage: GroupSubpage,
  returnToQuery?: string,
  pathname = '/groups'
): string {
  const q = returnToQuery ?? '';
  const href = (suffix = '') => `${String(scopedGroupHref(pathname, groupId, suffix))}${q}`;
  switch (subpage.kind) {
    case 'overview':
      return href();
    case 'events':
      return href('/events');
    case 'posts':
      return href('/forum');
    case 'polls':
      return href('/polls');
    case 'poll':
      return href(`/polls/${subpage.pollId}`);
    case 'event':
      return href(`/events/${subpage.eventId}`);
    case 'members':
      return href('/members');
    case 'settings':
      return href('/settings');
    case 'storage':
      return href('/storage');
    case 'storage-category':
      return href(`/storage/${subpage.category}`);
  }
}
