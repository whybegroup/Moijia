import { useMemo, useState, type ReactNode } from 'react';
import type { BreadcrumbSegment } from './GroupsBreadcrumbTrail';
import {
  BREADCRUMB_DROPDOWN_GROUP_MENU_WIDTH,
  GroupsBreadcrumbDropdownModal,
  type BreadcrumbDropdownItem,
} from './groupsBreadcrumbDropdown';
import { useGroup, useGroupBreadcrumb } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';

export function useGroupHierarchyBreadcrumbs(
  groupId: string | null | undefined,
  onSelectGroup: (groupId: string) => void
): { segments: BreadcrumbSegment[]; modal: ReactNode } {
  const { userId: currentUserId } = useCurrentUserContext();
  const enabled = !!groupId && !!currentUserId;
  const { data: trail } = useGroupBreadcrumb(groupId ?? '', currentUserId ?? '', { enabled });
  const { data: group } = useGroup(groupId ?? '', currentUserId ?? '', { enabled });
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

  const path = useMemo(() => {
    if (trail?.path?.length) return trail.path;
    if (!groupId) return [];
    return [{ groupId, name: group?.name?.trim() || 'Group', siblings: [] }];
  }, [trail?.path, groupId, group?.name]);

  const openNode = path.find((node) => node.groupId === openGroupId) ?? null;
  const items: BreadcrumbDropdownItem[] = (openNode?.siblings ?? []).map((item) => ({
    id: item.groupId,
    label: item.name,
  }));

  const segments: BreadcrumbSegment[] = useMemo(
    () =>
      path.map((node) => {
        const canSwitch = (node.siblings?.length ?? 0) > 0;
        return {
          label: node.name,
          ...(canSwitch
            ? {
                showSwitchChevron: true as const,
                switchChevronOpen: openGroupId === node.groupId,
                onSwitchChevronPress: (nextAnchor: { x: number; y: number }) => {
                  setAnchor(nextAnchor);
                  setOpenGroupId((current) => (current === node.groupId ? null : node.groupId));
                },
              }
            : {}),
        };
      }),
    [path, openGroupId]
  );

  const modal =
    openNode && items.length > 0 ? (
      <GroupsBreadcrumbDropdownModal
        visible
        onClose={() => setOpenGroupId(null)}
        anchor={anchor}
        items={items}
        selectedId={openNode.groupId}
        onSelect={onSelectGroup}
        menuWidth={BREADCRUMB_DROPDOWN_GROUP_MENU_WIDTH}
      />
    ) : null;

  return { segments, modal };
}
