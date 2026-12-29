import { useMemo } from 'react';
import type { BreadcrumbSegment } from './GroupsBreadcrumbTrail';
import { useGroup, useGroupBreadcrumb, useRelatedGroupHierarchy } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';

export function useGroupHierarchyBreadcrumbs(
  groupId: string | null | undefined,
  onSelectGroup: (groupId: string) => void,
  options?: { pressCurrentGroup?: boolean }
): { segments: BreadcrumbSegment[] } {
  const { userId: currentUserId } = useCurrentUserContext();
  const enabled = !!groupId && !!currentUserId;
  const { data: group } = useGroup(groupId ?? '', currentUserId ?? '', { enabled });
  const isOutsider = group?.membershipStatus === 'none';
  const canReadTrail = !!group && (group.membershipStatus !== 'none' || !!group.isPublic);
  const { data: trail } = useGroupBreadcrumb(groupId ?? '', currentUserId ?? '', {
    enabled: enabled && canReadTrail,
  });
  const needsFallback =
    (isOutsider && !group?.isPublic) || (group?.membershipStatus === 'pending' && !trail?.path?.length);
  const { data: related } = useRelatedGroupHierarchy(groupId ?? '', currentUserId ?? '', enabled && needsFallback);
  const relatedParentId = related?.parent?.groupId;
  const relatedParentName = related?.parent?.name;

  const path = useMemo(() => {
    if (trail?.path?.length) return trail.path;
    if (!groupId) return [];
    const self = { groupId, name: group?.name?.trim() || 'Group', siblings: [] };
    return relatedParentId
      ? [{ groupId: relatedParentId, name: relatedParentName ?? 'Group', siblings: [] }, self]
      : [self];
  }, [trail?.path, groupId, group?.name, relatedParentId, relatedParentName]);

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
