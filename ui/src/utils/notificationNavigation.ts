import type { Router } from 'expo-router';
import { Notification } from '@moijia/client';
import type { Href } from 'expo-router';
import { resetNavigationLocks, runGuardedNavigation } from './navigationGuard';
import { navigateToEventCommentMention, navigateToGroupForumMention } from './tabBreadcrumbNav';
import { queryClient } from '../config/queryClient';

export type NotificationNavPayload = {
  type?: string | null;
  dest?: string | null;
  eventId?: string | null;
  groupId?: string | null;
  pollId?: string | null;
  postId?: string | null;
  commentId?: string | null;
  navigable?: boolean;
};

/** Identifies the content a path shows, so the same event or poll matches across routes. */
function pageKey(pathname: string): string | null {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, '');
  const nested = path.match(/^(?:\/groups|\/events\/group)\/([^/]+)(?:\/(.+))?$/);
  if (nested) {
    const [, groupId, rest = ''] = nested;
    const detail = rest.match(/^(events|polls)\/([^/]+)$/);
    if (detail) return `${detail[1]}/${detail[2]}`;
    return `groups/${groupId}/${rest}`;
  }
  const detail = path.match(/^\/(events|polls)\/([^/]+)$/);
  return detail ? `${detail[1]}/${detail[2]}` : null;
}

/** Reactions and comments on group activity live on the group page. */
function isActivityThread(postId?: string | null): boolean {
  return !!postId?.startsWith('activity-');
}

function targetPageKey(payload: NotificationNavPayload): string | null {
  const { dest, type, groupId, eventId, pollId, postId, commentId } = payload;
  if (groupId && isActivityThread(postId)) return `groups/${groupId}/`;
  if (groupId && postId) return `groups/${groupId}/forum`;
  if (eventId && commentId) return `events/${eventId}`;
  if (type === 'group_join_request' && groupId) return `groups/${groupId}/members`;
  if (dest === Notification.dest.EVENT && eventId) return `events/${eventId}`;
  if (dest === Notification.dest.GROUP && groupId) return `groups/${groupId}/`;
  if (dest === Notification.dest.POLL && pollId) return `polls/${pollId}`;
  return null;
}

async function refreshCurrentPage(router: Router, payload: NotificationNavPayload): Promise<void> {
  await queryClient.invalidateQueries();
  // Focus after refetching so newly created content is already loaded.
  if (payload.groupId && payload.postId) {
    router.setParams({ postId: payload.postId, commentId: payload.commentId ?? undefined });
  } else if (payload.eventId && payload.commentId) {
    router.setParams({ commentId: payload.commentId });
  }
}

export function navigateFromNotificationPayload(
  router: Router,
  pathname: string,
  payload: NotificationNavPayload
): void {
  if (payload.navigable === false) return;
  const target = targetPageKey(payload);
  if (target && target === pageKey(pathname)) {
    void refreshCurrentPage(router, payload);
    return;
  }
  resetNavigationLocks();
  const dest = payload.dest;
  runGuardedNavigation(() => {
    if (payload.groupId && payload.postId && isActivityThread(payload.postId)) {
      router.push({
        pathname: '/(tabs)/groups/[id]',
        params: {
          id: payload.groupId,
          postId: payload.postId,
          ...(payload.commentId ? { commentId: payload.commentId } : {}),
        },
      } as Href);
    } else if (payload.groupId && payload.postId) {
      navigateToGroupForumMention(
        router,
        pathname,
        payload.groupId,
        payload.postId,
        payload.commentId
      );
    } else if (payload.eventId && payload.commentId) {
      navigateToEventCommentMention(router, pathname, payload.eventId, payload.commentId);
    } else if (payload.type === 'group_join_request' && payload.groupId) {
      router.push(`/(tabs)/groups/${payload.groupId}/members` as Href);
    } else if (dest === Notification.dest.EVENT && payload.eventId) {
      router.push(`/(tabs)/events/${payload.eventId}` as Href);
    } else if (dest === Notification.dest.GROUP && payload.groupId) {
      router.push(`/(tabs)/groups/${payload.groupId}` as Href);
    } else if (dest === Notification.dest.POLL && payload.pollId) {
      router.push(`/(tabs)/polls/${payload.pollId}` as Href);
    }
  }, 1200);
}

export function navigateFromNotification(
  router: Router,
  pathname: string,
  n: Pick<
    Notification,
    'type' | 'dest' | 'eventId' | 'groupId' | 'pollId' | 'postId' | 'commentId' | 'navigable'
  >
): void {
  navigateFromNotificationPayload(router, pathname, n);
}
