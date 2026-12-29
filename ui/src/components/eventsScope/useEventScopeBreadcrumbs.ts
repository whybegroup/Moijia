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
  const pressCurrentGroup = [
    'event-detail',
    'group-event-detail',
    'group-poll-detail',
    'group-events',
    'group-polls',
    'group-forum',
  ].includes(subpage.kind);
  const hierarchy = useGroupHierarchyBreadcrumbs(
    showHierarchy ? groupId : null,
    onSelectGroup ?? (() => undefined),
    { pressCurrentGroup }
  );

  const segments: BreadcrumbSegment[] = useMemo(() => {
    if (!enabled || subpage.kind === 'all-events') {
      return [];
    }
    return hierarchy.segments;
  }, [enabled, subpage.kind, hierarchy.segments]);

  return { segments };
}
