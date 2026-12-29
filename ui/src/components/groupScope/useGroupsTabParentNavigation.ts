import { useCallback, useMemo } from 'react';
import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useTabBreadcrumbBackHandler } from '../../hooks/useTabBreadcrumbBackHandler';
import {
  ALL_GROUPS_HREF,
  groupsTabParentHrefFromPathname,
  navigateGroupsTabTo,
} from '../../utils/tabBreadcrumbNav';
import { searchReturnHref, useSearchReturnHistory } from '../../utils/searchReturn';
import { groupIdFromPathname } from './groupIdFromPathname';
import { useGroupScopeNav } from './GroupScopeNavContext';
import { groupSubpageFromPathname } from './useGroupSubpage';

function groupsTabOuterParentHref(pathname: string, hasGroupInPath: boolean): Href | null {
  if (hasGroupInPath) return null;
  if (/\/groups\/invite/.test(pathname)) return ALL_GROUPS_HREF;
  return null;
}

/** Breadcrumb-parent back for the Groups tab (hardware, gesture, and shared navigate helper). */
export function useGroupsTabParentNavigation(options?: { enabled?: boolean }) {
  const enabled = options?.enabled !== false;
  const router = useRouter();
  const pathname = usePathname();
  const groupId = groupIdFromPathname(pathname);
  const navCallbacks = useGroupScopeNav();

  const searchParams = useLocalSearchParams<{
    returnTo?: string | string[];
    postId?: string | string[];
  }>();
  const searchBackHref = searchReturnHref(searchParams.returnTo);
  const postId = Array.isArray(searchParams.postId) ? searchParams.postId[0] : searchParams.postId;
  const landingFromSearch =
    !!searchBackHref &&
    !!groupId &&
    (groupSubpageFromPathname(pathname, groupId).kind === 'overview' ||
      (groupSubpageFromPathname(pathname, groupId).kind === 'posts' && !!postId));
  useSearchReturnHistory(searchBackHref, enabled && landingFromSearch);

  const parentHref = useMemo(() => {
    if (!enabled) return null;
    if (searchBackHref && groupId) {
      const subpage = groupSubpageFromPathname(pathname, groupId);
      if (subpage.kind === 'overview' || (subpage.kind === 'posts' && postId)) {
        return searchBackHref as Href;
      }
    }
    return (
      groupsTabParentHrefFromPathname(pathname) ??
      groupsTabOuterParentHref(pathname, !!groupId)
    );
  }, [enabled, pathname, groupId, searchBackHref, postId]);

  const navigateToParent = useCallback(() => {
    if (!parentHref) return;
    if (searchBackHref && String(parentHref) === searchBackHref) {
      router.replace(searchBackHref as Href);
      return;
    }
    navigateGroupsTabTo(router, parentHref, groupId, navCallbacks);
  }, [parentHref, router, groupId, navCallbacks, searchBackHref]);

  const navigateTo = useCallback(
    (target: Href) => {
      navigateGroupsTabTo(router, target, groupId, navCallbacks);
    },
    [router, groupId, navCallbacks]
  );

  useTabBreadcrumbBackHandler({ parentHref, onNavigateToParent: navigateToParent });

  return { parentHref, navigateToParent, navigateTo };
}
