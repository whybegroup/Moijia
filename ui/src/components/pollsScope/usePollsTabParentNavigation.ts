import { useCallback, useMemo } from 'react';
import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useTabBreadcrumbBackHandler } from '../../hooks/useTabBreadcrumbBackHandler';
import {
  ALL_POLLS_HREF,
  pollsTabParentHrefFromPathname,
  navigatePollsTabTo,
} from '../../utils/tabBreadcrumbNav';
import { searchReturnHref, useSearchReturnHistory } from '../../utils/searchReturn';
import { usePollScopeNav } from './PollScopeNavContext';

/** Breadcrumb-parent back for the Polls tab (hardware, gesture, and shared navigate helper). */
export function usePollsTabParentNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const navCallbacks = usePollScopeNav();

  const searchParams = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const searchBackHref = searchReturnHref(searchParams.returnTo);
  useSearchReturnHistory(searchBackHref, !!pollsTabParentHrefFromPathname(pathname));
  const parentHref = useMemo(() => {
    if (searchBackHref && pollsTabParentHrefFromPathname(pathname)) {
      return searchBackHref as Href;
    }
    return pollsTabParentHrefFromPathname(pathname);
  }, [pathname, searchBackHref]);

  const navigateToParent = useCallback(() => {
    if (!parentHref) return;
    if (searchBackHref && String(parentHref) === searchBackHref) {
      router.replace(searchBackHref as Href);
      return;
    }
    navigatePollsTabTo(router, parentHref, navCallbacks);
  }, [parentHref, router, navCallbacks, searchBackHref]);

  const navigateToAllPolls = useCallback(() => {
    navigatePollsTabTo(router, ALL_POLLS_HREF, navCallbacks);
  }, [router, navCallbacks]);

  useTabBreadcrumbBackHandler({ parentHref, onNavigateToParent: navigateToParent });

  return { parentHref, navigateToParent, navigateToAllPolls };
}
