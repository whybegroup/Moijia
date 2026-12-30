import type { Href } from 'expo-router';

type NavRouter = {
  back: () => void;
  canGoBack: () => boolean;
  replace: (href: Href) => void;
  dismissTo: (href: Href) => void;
};
import {
  HOME_SUBTAB_HREF,
  homeSubtabFromPath,
  isSearchPath,
  normalizeTabPath,
} from './homeSubtabs';

export function scopedGroupRoot(pathname: string): string {
  const normalized = normalizeTabPath(pathname);
  if (isSearchPath(pathname)) return '/(tabs)/search/groups';
  if (normalized === '/events' || normalized.startsWith('/events/')) return '/(tabs)/events/group';
  if (normalized === '/polls' || normalized.startsWith('/polls/')) return '/(tabs)/polls/group';
  return '/(tabs)/groups';
}

export function scopedGroupHref(pathname: string, groupId: string, suffix = ''): Href {
  return `${scopedGroupRoot(pathname)}/${groupId}${suffix}` as Href;
}

export function scopedEventHref(pathname: string, eventId: string, groupId?: string): Href {
  const normalized = normalizeTabPath(pathname);
  if (isSearchPath(pathname)) {
    return groupId
      ? (`/(tabs)/search/groups/${groupId}/events/${eventId}` as Href)
      : (`/(tabs)/search/events/${eventId}` as Href);
  }
  if (normalized === '/events' || normalized.startsWith('/events/')) {
    return groupId
      ? (`/(tabs)/events/group/${groupId}/events/${eventId}` as Href)
      : (`/(tabs)/events/${eventId}` as Href);
  }
  if (groupId) return `/(tabs)/groups/${groupId}/events/${eventId}` as Href;
  return `/(tabs)/events/${eventId}` as Href;
}

export function scopedPollHref(pathname: string, pollId: string, groupId?: string): Href {
  const normalized = normalizeTabPath(pathname);
  if (isSearchPath(pathname)) {
    return groupId
      ? (`/(tabs)/search/groups/${groupId}/polls/${pollId}` as Href)
      : (`/(tabs)/search/polls/${pollId}` as Href);
  }
  if (normalized === '/polls' || normalized.startsWith('/polls/')) {
    return groupId
      ? (`/(tabs)/polls/group/${groupId}/polls/${pollId}` as Href)
      : (`/(tabs)/polls/${pollId}` as Href);
  }
  if (normalized === '/events' || normalized.startsWith('/events/')) {
    return groupId
      ? (`/(tabs)/events/group/${groupId}/polls/${pollId}` as Href)
      : (`/(tabs)/polls/${pollId}` as Href);
  }
  if (groupId) return `/(tabs)/groups/${groupId}/polls/${pollId}` as Href;
  return `/(tabs)/polls/${pollId}` as Href;
}

export function scopedStackRoot(pathname: string): Href {
  if (isSearchPath(pathname)) return '/(tabs)/search' as Href;
  const tab = homeSubtabFromPath(pathname);
  if (tab) return HOME_SUBTAB_HREF[tab];
  return HOME_SUBTAB_HREF.groups;
}

export function openHomeSearch(router: Pick<NavRouter, 'dismissTo'>): void {
  router.dismissTo('/(tabs)/search' as Href);
}

export function popOrFallback(
  router: NavRouter,
  fallback: Href
): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.dismissTo(fallback);
}
