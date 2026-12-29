import { useMemo } from 'react';
import type { BreadcrumbSegment } from './GroupsBreadcrumbTrail';
import { useGroup, useGroupBreadcrumb } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';

export function useGroupHierarchyBreadcrumbs(
  groupId: string | null | undefined,
  onSelectGroup: (groupId: string) => void,
  options?: { pressCurrentGroup?: boolean }
): { segments: BreadcrumbSegment[] } {
  const { userId: currentUserId } = useCurrentUserContext();
  const enabled = !!groupId && !!currentUserId;
  const { data: trail } = useGroupBreadcrumb(groupId ?? '', currentUserId ?? '', { enabled });
  const { data: group } = useGroup(groupId ?? '', currentUserId ?? '', { enabled });

  const path = useMemo(() => {
    if (trail?.path?.length) return trail.path;
    if (!groupId) return [];
    return [{ groupId, name: group?.name?.trim() || 'Group', siblings: [] }];
  }, [trail?.path, groupId, group?.name]);

  const segments: BreadcrumbSegment[] = useMemo(
    () =>
      path.map((node) => ({
        label: node.name,
        ...(node.groupId !== groupId || options?.pressCurrentGroup
          ? { onPress: () => onSelectGroup(node.groupId) }
          : {}),
      })),
    [path, groupId, onSelectGroup, options?.pressCurrentGroup]
  );

  return { segments };
}
