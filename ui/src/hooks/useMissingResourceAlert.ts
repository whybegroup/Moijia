import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { useIsFocused, usePathname, type Href } from 'expo-router';
import { useAppRouter as useRouter } from './useAppRouter';
import { isNotFoundError } from '../utils/apiErrors';

export type MissingResourceKind = 'event' | 'group' | 'poll' | 'post';

const locallyDeletedGroupIds = new Set<string>();
const alertedMissingKeys = new Set<string>();

export function missingResourceMessage(kind: MissingResourceKind): string {
  return `This ${kind} no longer exists.`;
}

export function markGroupDeletedLocally(groupId: string) {
  if (groupId) locallyDeletedGroupIds.add(groupId);
}

export function unmarkGroupDeletedLocally(groupId: string) {
  locallyDeletedGroupIds.delete(groupId);
}

export function wasGroupDeletedLocally(groupId: string): boolean {
  return !!groupId && locallyDeletedGroupIds.has(groupId);
}

export function alertMissingResource(kind: MissingResourceKind, onDismiss?: () => void) {
  const msg = missingResourceMessage(kind);
  if (Platform.OS === 'web') {
    window.alert(msg);
    onDismiss?.();
    return;
  }
  Alert.alert(msg, undefined, [{ text: 'OK', onPress: onDismiss }]);
}

function pathnameIsGroupsTab(pathname: string | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname.replace(/^\/\(tabs\)/, '') || '/';
  return normalized === '/groups' || normalized.startsWith('/groups/');
}

/** Shows a one-shot alert when `gone` becomes true, then runs `onGone`. */
export function useMissingResourceAlert(
  kind: MissingResourceKind,
  gone: boolean,
  onGone: () => void,
  dedupeKey?: string
) {
  const isFocused = useIsFocused();
  const shownRef = useRef(false);
  const onGoneRef = useRef(onGone);
  onGoneRef.current = onGone;

  useEffect(() => {
    if (!gone) {
      shownRef.current = false;
      return;
    }
    if (!isFocused || shownRef.current) return;
    shownRef.current = true;
    if (dedupeKey && alertedMissingKeys.has(dedupeKey)) {
      onGoneRef.current();
      return;
    }
    if (dedupeKey) alertedMissingKeys.add(dedupeKey);
    alertMissingResource(kind, () => onGoneRef.current());
  }, [gone, kind, isFocused, dedupeKey]);
}

/** True when a React Query result is a 404 / missing resource. */
export function isMissingQueryError(isError: boolean, error: unknown): boolean {
  return isError && isNotFoundError(error);
}

/**
 * Group screens currently bounce away on fetch failure or `membershipStatus === 'none'`.
 * 404s get an alert first; other cases keep the silent redirect.
 * After this client deletes the group, Groups-tab screens leave quietly so Events/Polls
 * can show the alert if that tab still has the group's event or poll open.
 */
export function useMissingGroupRedirect(
  groupId: string,
  isError: boolean,
  error: unknown,
  membershipStatus: string | undefined,
  fallbackHref: Href
) {
  const router = useRouter();
  const pathname = usePathname();
  const isFocused = useIsFocused();
  const gone = isMissingQueryError(isError, error);
  const silentLocalDelete = gone && wasGroupDeletedLocally(groupId) && pathnameIsGroupsTab(pathname);

  useMissingResourceAlert(
    'group',
    gone && !silentLocalDelete,
    () => router.replace(fallbackHref),
    groupId ? `group:${groupId}` : undefined
  );

  useEffect(() => {
    if (!isFocused) return;
    if (silentLocalDelete) {
      router.replace(fallbackHref);
      return;
    }
    if (gone) return;
    if (isError || membershipStatus === 'none') {
      router.replace(fallbackHref);
    }
  }, [silentLocalDelete, gone, isError, membershipStatus, router, fallbackHref, isFocused]);
}
