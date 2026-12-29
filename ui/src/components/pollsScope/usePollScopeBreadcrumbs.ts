import { useMemo } from 'react';
import type { BreadcrumbSegment } from '../GroupsBreadcrumbTrail';
import { usePoll } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { useGroupHierarchyBreadcrumbs } from '../useGroupHierarchyBreadcrumbs';

export function usePollScopeBreadcrumbs(
  pollId: string | null,
  onSelectGroup?: (groupId: string) => void
) {
  const { userId: currentUserId } = useCurrentUserContext();
  const { data: poll } = usePoll(pollId ?? '', currentUserId ?? '');
  const groupId = poll?.groupId ?? null;
  const hierarchy = useGroupHierarchyBreadcrumbs(
    pollId ? groupId : null,
    onSelectGroup ?? (() => undefined)
  );

  const segments: BreadcrumbSegment[] = useMemo(() => {
    if (!pollId) {
      return [{ label: 'All Polls' }];
    }
    if (hierarchy.segments.length > 0) return hierarchy.segments;
    return [{ label: 'All Polls' }];
  }, [pollId, hierarchy.segments]);

  return { segments, groupSwitchModal: pollId ? hierarchy.modal : null };
}
