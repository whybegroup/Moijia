import type { BreadcrumbSegment } from '../GroupsBreadcrumbTrail';
import { useGroupHierarchyBreadcrumbs } from '../useGroupHierarchyBreadcrumbs';

type UseGroupScopeBreadcrumbsOptions = {
  enabled?: boolean;
};

export function useGroupScopeBreadcrumbs(
  groupId: string,
  onSwitchGroup: (nextId: string) => void,
  options?: UseGroupScopeBreadcrumbsOptions
) {
  const enabled = options?.enabled !== false && !!groupId;
  const hierarchy = useGroupHierarchyBreadcrumbs(enabled ? groupId : null, onSwitchGroup);
  const segments: BreadcrumbSegment[] = enabled ? hierarchy.segments : [{ label: 'Groups' }];
  return {
    segments,
    groupSwitchModal: enabled ? hierarchy.modal : null,
  };
}
