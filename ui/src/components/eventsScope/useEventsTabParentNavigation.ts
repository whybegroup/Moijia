import { useCallback, useMemo } from 'react';
import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useTabBreadcrumbBackHandler } from '../../hooks/useTabBreadcrumbBackHandler';
import {
  ALL_EVENTS_HREF,
  eventsTabParentHrefFromPathname,
  navigateEventsTabTo,
} from '../../utils/tabBreadcrumbNav';
import { searchReturnHref, useSearchReturnHistory } from '../../utils/searchReturn';
import { useEventScopeNav } from './EventScopeNavContext';

/** Breadcrumb-parent back for the Events tab (hardware, gesture, and shared navigate helper). */
export function useEventsTabParentNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const navCallbacks = useEventScopeNav();

  const searchParams = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const searchBackHref = searchReturnHref(searchParams.returnTo);
  useSearchReturnHistory(searchBackHref, !!eventsTabParentHrefFromPathname(pathname));
  const parentHref = useMemo(() => {
    if (searchBackHref && eventsTabParentHrefFromPathname(pathname)) {
      return searchBackHref as Href;
    }
    return eventsTabParentHrefFromPathname(pathname);
  }, [pathname, searchBackHref]);

  const navigateToParent = useCallback(() => {
    if (!parentHref) return;
    if (searchBackHref && String(parentHref) === searchBackHref) {
      router.replace(searchBackHref as Href);
      return;
    }
    navigateEventsTabTo(router, parentHref, navCallbacks);
  }, [parentHref, router, navCallbacks, searchBackHref]);

  const navigateToAllEvents = useCallback(() => {
    navigateEventsTabTo(router, ALL_EVENTS_HREF, navCallbacks);
  }, [router, navCallbacks]);

  useTabBreadcrumbBackHandler({ parentHref, onNavigateToParent: navigateToParent });

  return { parentHref, navigateToParent, navigateToAllEvents };
}
