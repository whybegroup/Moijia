import { useMemo } from 'react';
import type { BreadcrumbSegment } from '../GroupsBreadcrumbTrail';
import { useEvent } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { useGroupHierarchyBreadcrumbs } from '../useGroupHierarchyBreadcrumbs';
import type { EventSubpage } from './useEventSubpage';

type UseEventScopeBreadcrumbsOptions = {
  enabled?: boolean;
};

function groupIdFromEventSubpage(subpage: EventSubpage): string | null {
  switch (subpage.kind) {
    case 'group-overview':
    case 'group-events':
    case 'group-event-detail':
    case 'group-polls':
    case 'group-poll-detail':
    case 'group-forum':
    case 'group-members':
    case 'group-settings':
    case 'group-storage':
    case 'group-storage-category':
      return subpage.groupId;
    default:
      return null;
  }
}

export function useEventScopeBreadcrumbs(
  subpage: EventSubpage,
  _fromEventIdProp?: string,
  options?: UseEventScopeBreadcrumbsOptions,
  onSelectGroup?: (groupId: string) => void
) {
  const enabled = options?.enabled !== false;
  const { userId: currentUserId } = useCurrentUserContext();
  const eventId =
    subpage.kind === 'event-detail' || subpage.kind === 'group-event-detail'
      ? subpage.eventId
      : undefined;
  const { data: event } = useEvent(eventId ?? '', currentUserId ?? '');
  const groupId = groupIdFromEventSubpage(subpage) ?? event?.groupId ?? null;
  const showHierarchy = enabled && subpage.kind !== 'all-events' && !!groupId;
  const hierarchy = useGroupHierarchyBreadcrumbs(
    showHierarchy ? groupId : null,
    onSelectGroup ?? (() => undefined)
  );

  const segments: BreadcrumbSegment[] = useMemo(() => {
    if (!enabled || subpage.kind === 'all-events') {
      return [{ label: 'All Events' }];
    }
    if (hierarchy.segments.length > 0) return hierarchy.segments;
    return [{ label: 'All Events' }];
  }, [enabled, subpage.kind, hierarchy.segments]);

  return { segments, groupSwitchModal: showHierarchy ? hierarchy.modal : null };
}
