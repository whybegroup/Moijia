import type { Href, Router } from 'expo-router';
import { runGuardedNavigation } from './navigationGuard';
import {
  groupSubpageFromPathname,
  type GroupSubpage,
} from '../components/groupScope/useGroupSubpage';
import { groupIdFromPathname } from '../components/groupScope/groupIdFromPathname';
import { pollIdFromPollsTabPathname } from '../components/pollsScope/pollIdFromPathname';
import { eventIdFromEventsTabPathname } from '../components/eventsScope/eventIdFromPathname';
import { scopedGroupHref, scopedStackRoot } from './scopedNav';

export const ALL_GROUPS_HREF = '/(tabs)/groups' as Href;
export const ALL_POLLS_HREF = '/(tabs)/polls' as Href;
export const ALL_EVENTS_HREF = '/(tabs)/events' as Href;

export function groupsTabParentHref(
  groupId: string,
  subpage: GroupSubpage,
  pathname = '/groups'
): Href | null {
  switch (subpage.kind) {
    case 'overview':
      return scopedStackRoot(pathname);
    case 'poll':
      return scopedGroupHref(pathname, groupId, '/polls');
    case 'event':
      return scopedGroupHref(pathname, groupId, '/events');
    case 'events':
    case 'posts':
    case 'polls':
    case 'members':
    case 'settings':
    case 'storage':
      return scopedGroupHref(pathname, groupId);
    case 'storage-category':
      return scopedGroupHref(pathname, groupId, '/storage');
  }
}

export function groupsTabParentHrefFromPathname(pathname: string): Href | null {
  const groupId = groupIdFromPathname(pathname);
  if (!groupId) return null;
  return groupsTabParentHref(groupId, groupSubpageFromPathname(pathname, groupId), pathname);
}

export function pollsTabParentHrefFromPathname(pathname: string): Href | null {
  if (!pollIdFromPollsTabPathname(pathname)) return null;
  return ALL_POLLS_HREF;
}

export function eventsTabParentHrefFromPathname(pathname: string): Href | null {
  if (!eventIdFromEventsTabPathname(pathname)) return null;
  return ALL_EVENTS_HREF;
}

export function groupSubpageForGroupsTabHref(pathname: string, groupId: string): GroupSubpage | null {
  const target = pathname.trim();
  if (!target.includes(`/groups/${groupId}`) && !target.includes(`/group/${groupId}`)) return null;
  return groupSubpageFromPathname(target, groupId);
}

export function navigateToBreadcrumbTarget(
  router: Pick<Router, 'dismissTo' | 'replace'>,
  target: Href
): void {
  router.dismissTo(target);
}

export type GroupsTabNavCallbacks = {
  setOptimisticAllGroups?: (value: boolean) => void;
  setOptimisticSubpage?: (subpage: GroupSubpage | null) => void;
};

/** Navigate within the Groups tab; updates breadcrumb chrome optimistically when provided. */
export function navigateGroupsTabTo(
  router: Pick<Router, 'dismissTo' | 'replace'>,
  target: Href,
  groupId: string | null,
  callbacks?: GroupsTabNavCallbacks
): void {
  const targetStr = String(target);
  if (targetStr === String(ALL_GROUPS_HREF) || targetStr.endsWith('/groups')) {
    callbacks?.setOptimisticAllGroups?.(true);
    callbacks?.setOptimisticSubpage?.(null);
    router.dismissTo(target);
    return;
  }
  if (groupId) {
    callbacks?.setOptimisticAllGroups?.(false);
    const sub = groupSubpageForGroupsTabHref(targetStr, groupId);
    if (sub) callbacks?.setOptimisticSubpage?.(sub);
  }
  navigateToBreadcrumbTarget(router, target);
}

export type PollsTabNavCallbacks = {
  setOptimisticAllPolls?: (value: boolean) => void;
};

export function navigatePollsTabTo(
  router: Pick<Router, 'dismissTo' | 'replace'>,
  target: Href,
  callbacks?: PollsTabNavCallbacks
): void {
  if (String(target) === String(ALL_POLLS_HREF)) {
    callbacks?.setOptimisticAllPolls?.(true);
  }
  navigateToBreadcrumbTarget(router, target);
}

export type EventsTabNavCallbacks = {
  setOptimisticAllEvents?: (value: boolean) => void;
  setFromEventId?: (id: string | undefined) => void;
};

export function navigateEventsTabTo(
  router: Pick<Router, 'dismissTo' | 'replace'>,
  target: Href,
  callbacks?: EventsTabNavCallbacks
): void {
  if (String(target) === String(ALL_EVENTS_HREF)) {
    callbacks?.setOptimisticAllEvents?.(true);
  }
  navigateToBreadcrumbTarget(router, target);
}

export function groupsTabGroupOverviewHref(groupId: string, pathname = '/groups'): Href {
  return scopedGroupHref(pathname, groupId);
}

/**
 * Open group overview on the Groups tab.
 * Uses dismissTo when already under that tab; push when coming from Polls tab or a modal.
 */
export function navigateToGroupsTabGroupOverview(
  router: Pick<Router, 'dismissTo' | 'replace' | 'push'>,
  groupId: string,
  options?: { withinGroupsTab?: boolean; groupsTabNav?: GroupsTabNavCallbacks; pathname?: string }
): void {
  const href = groupsTabGroupOverviewHref(groupId, options?.pathname);
  options?.groupsTabNav?.setOptimisticAllGroups?.(false);
  options?.groupsTabNav?.setOptimisticSubpage?.({ kind: 'overview' });
  runGuardedNavigation(() => {
    router.push(href);
  }, 1200);
}

export function groupForumHref(
  groupId: string,
  query?: { postId?: string; commentId?: string },
  pathname = '/groups'
): Href {
  const base = String(scopedGroupHref(pathname, groupId, '/forum'));
  if (!query?.postId && !query?.commentId) {
    return base as Href;
  }
  const params = new URLSearchParams();
  if (query.postId) params.set('postId', query.postId);
  if (query.commentId) params.set('commentId', query.commentId);
  return `${base}?${params.toString()}` as Href;
}

export function eventDetailHref(
  eventId: string,
  query?: { commentId?: string }
): Href {
  if (!query?.commentId) {
    return `/(tabs)/events/${eventId}` as Href;
  }
  return {
    pathname: '/(tabs)/events/[eventId]',
    params: { eventId, commentId: query.commentId },
  } as Href;
}

/**
 * Open event detail focused on a comment (mention notification deep link).
 */
export function navigateToEventCommentMention(
  router: Pick<Router, 'dismissTo' | 'replace' | 'push'>,
  pathname: string,
  eventId: string,
  commentId: string
): void {
  const href = eventDetailHref(eventId, { commentId });
  const onEventsTab =
    pathname.includes('/events') && !/\/groups\/[^/]+\/events\//.test(pathname);

  runGuardedNavigation(() => {
    if (!onEventsTab) {
      router.replace(ALL_EVENTS_HREF);
    }
    router.push(href);
  }, 1200);
}

/**
 * Open group forum focused on a post/comment.
 * Seeds group overview on the stack when needed so back → group page, not All Groups.
 */
export function navigateToGroupForumMention(
  router: Pick<Router, 'dismissTo' | 'replace' | 'push'>,
  pathname: string,
  groupId: string,
  postId: string,
  commentId?: string | null,
  callbacks?: GroupsTabNavCallbacks
): void {
  const href = groupForumHref(groupId, {
    postId,
    commentId: commentId ?? undefined,
  });
  const overviewHref = groupsTabGroupOverviewHref(groupId);

  callbacks?.setOptimisticAllGroups?.(false);
  callbacks?.setOptimisticSubpage?.({ kind: 'posts' });

  const onGroupsTab = pathname.includes('/groups');
  const currentGroupId = groupIdFromPathname(pathname);
  const sameGroup = onGroupsTab && currentGroupId === groupId;

  runGuardedNavigation(() => {
    if (!onGroupsTab) {
      router.replace(ALL_GROUPS_HREF);
    } else if (currentGroupId && currentGroupId !== groupId) {
      router.replace(ALL_GROUPS_HREF);
    }

    if (sameGroup) {
      router.push(href);
      return;
    }

    router.push(overviewHref);
    router.push(href);
  }, 1200);
}
