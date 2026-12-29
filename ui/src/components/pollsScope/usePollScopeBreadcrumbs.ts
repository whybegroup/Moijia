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
    onSelectGroup ?? (() => undefined),
    { pressCurrentGroup: !!pollId }
  );

  const segments: BreadcrumbSegment[] = useMemo(() => {
    if (!pollId) {
      return [];
    }
    return hierarchy.segments;
  }, [pollId, hierarchy.segments]);

  return { segments };
}
