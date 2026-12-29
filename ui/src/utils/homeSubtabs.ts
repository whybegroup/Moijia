import type { Href } from 'expo-router';

export type HomeSubtab = 'groups' | 'events' | 'polls' | 'posts';

export const HOME_SUBTABS: Array<{ key: HomeSubtab; label: string; href: Href }> = [
  { key: 'groups', label: 'Groups', href: '/(tabs)/groups' },
  { key: 'events', label: 'Events', href: '/(tabs)/events' },
  { key: 'polls', label: 'Polls', href: '/(tabs)/polls' },
  { key: 'posts', label: 'Posts', href: '/(tabs)/posts' },
];

export const HOME_SUBTAB_HREF: Record<HomeSubtab, Href> = {
  groups: '/(tabs)/groups',
  events: '/(tabs)/events',
  polls: '/(tabs)/polls',
  posts: '/(tabs)/posts',
};

export function homeSearchHref(from: HomeSubtab): Href {
  return `/(tabs)/search?from=${from}` as Href;
}

export function homeSubtabFromSearchParam(value: string | undefined): HomeSubtab | null {
  if (value === 'groups' || value === 'events' || value === 'polls' || value === 'posts') return value;
  return null;
}

export function normalizeTabPath(pathname: string): string {
  return pathname.replace(/^\/\(tabs\)/, '') || '/';
}

export function homeSubtabFromPath(pathname: string): HomeSubtab | null {
  const normalized = normalizeTabPath(pathname);
  if (normalized === '/groups' || normalized.startsWith('/groups/')) return 'groups';
  if (normalized === '/events' || normalized.startsWith('/events/')) return 'events';
  if (normalized === '/polls' || normalized.startsWith('/polls/')) return 'polls';
  if (normalized === '/posts' || normalized.startsWith('/posts/')) return 'posts';
  return null;
}

export function isSearchPath(pathname: string): boolean {
  const normalized = normalizeTabPath(pathname);
  return normalized === '/search' || normalized.startsWith('/search/');
}

export function isHomePath(pathname: string): boolean {
  return homeSubtabFromPath(pathname) != null || isSearchPath(pathname);
}

export function isHomeSubtabRoot(pathname: string, tab: HomeSubtab): boolean {
  return normalizeTabPath(pathname) === `/${tab}`;
}

export function isHomeSubtabRootPath(pathname: string): boolean {
  const tab = homeSubtabFromPath(pathname);
  return tab != null && isHomeSubtabRoot(pathname, tab);
}

export function isProfilePath(pathname: string): boolean {
  const normalized = normalizeTabPath(pathname);
  return normalized === '/profile' || normalized.startsWith('/profile/');
}
