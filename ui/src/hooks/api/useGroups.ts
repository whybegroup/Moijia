import { useEffect, useMemo } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  keepPreviousData,
  type QueryClient,
} from '@tanstack/react-query';
import {
  GroupsService,
  type GroupAnnouncement,
  type GroupHierarchy,
  type GroupRelationSummary,
  type GroupInput,
  type GroupUpdate,
  type GroupScoped,
  type MembershipRequestAction,
  type Partial_NotifPrefs_,
  ParentGroupDecisionInput,
} from '@moijia/client';
import { sortGroupsByName } from '../../utils/groupOrder';
import { queryKeys } from '../../config/queryClient';
import { isNotFoundError, refetchIntervalUnlessNotFound, retryUnlessNotFound } from '../../utils/apiErrors';
import { buildGroupBreadcrumbFromHierarchy } from '../../utils/groupBreadcrumbTrail';

/** Reuse list data so group detail can render without waiting on a duplicate GET /groups/:id. */
function readGroupScopedFromCaches(
  queryClient: QueryClient,
  userId: string,
  groupId: string
): GroupScoped | undefined {
  for (const includeDeleted of [false, true] as const) {
    const list = queryClient.getQueryData<GroupScoped[]>(queryKeys.groups.all(userId, includeDeleted));
    const hit = list?.find((g) => g.id === groupId);
    if (hit) return hit;
  }
  return undefined;
}

export function useGroups(userId: string, includeDeleted = false) {
  return useQuery({
    queryKey: queryKeys.groups.all(userId, includeDeleted),
    queryFn: () => GroupsService.getGroups(userId, includeDeleted),
    select: sortGroupsByName,
    enabled: !!userId,
    placeholderData: keepPreviousData, // Avoid flicker when toggling includeDeleted
  });
}

export function useGroup(id: string, userId: string, opts?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.groups.detail(id, userId),
    queryFn: () => GroupsService.getGroup(id, userId),
    enabled: (opts?.enabled ?? true) && !!id && !!userId,
    retry: retryUnlessNotFound,
    placeholderData: (previousData) => {
      const fromList = readGroupScopedFromCaches(queryClient, userId, id);
      if (fromList) return fromList;
      if (previousData && previousData.id === id) return previousData;
      return undefined;
    },
  });
}

export function useGroupMembers(id: string, userId: string, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.groups.members(id),
    queryFn: () => GroupsService.getGroupMembers(id, userId),
    enabled: opts?.enabled !== false && !!id && !!userId,
    retry: retryUnlessNotFound,
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: GroupInput) => GroupsService.createGroup(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
  });
}

export function useRegenerateInviteCode(groupId: string, userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => GroupsService.regenerateInviteCode(groupId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useUpdateGroup(id: string, userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: GroupUpdate) => GroupsService.updateGroup(id, userId, data),
    onMutate: async (data) => {
      if (
        data.thumbnail === undefined &&
        data.avatarSeed === undefined &&
        data.coverPhotos === undefined &&
        data.announcement === undefined
      )
        return;
      const detailKey = queryKeys.groups.detail(id, userId);
      await queryClient.cancelQueries({ queryKey: detailKey });
      const prev = queryClient.getQueryData(detailKey);
      queryClient.setQueryData(detailKey, (old: any) =>
        old
          ? {
              ...old,
              ...(data.thumbnail !== undefined && { thumbnail: data.thumbnail }),
              ...(data.avatarSeed !== undefined && { avatarSeed: data.avatarSeed }),
              ...(data.coverPhotos !== undefined && { coverPhotos: data.coverPhotos }),
              ...(data.announcement !== undefined && { announcement: data.announcement }),
            }
          : old
      );
      return { prev };
    },
    onError: (_err, _data, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKeys.groups.detail(id, userId), ctx.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

function patchGroupInCaches(
  queryClient: QueryClient,
  userId: string,
  groupId: string,
  patch: Partial<GroupScoped>
) {
  queryClient.setQueryData(queryKeys.groups.detail(groupId, userId), (prev: GroupScoped | undefined) =>
    prev && prev.id === groupId ? { ...prev, ...patch } : prev
  );
  for (const includeDeleted of [false, true] as const) {
    queryClient.setQueryData(
      queryKeys.groups.all(userId, includeDeleted),
      (list: GroupScoped[] | undefined) =>
        list?.map((group) => (group.id === groupId ? { ...group, ...patch } : group))
    );
  }
}

type GroupAnnouncementChange =
  | { kind: 'create'; body: string }
  | { kind: 'replace'; id: string; body: string }
  | { kind: 'update'; id: string; entryId: string; body: string }
  | { kind: 'deleteEntry'; id: string; entryId: string }
  | { kind: 'delete'; id: string };

export function useGroupAnnouncementMutation(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: GroupAnnouncementChange): Promise<GroupAnnouncement[]> => {
      if (change.kind === 'create') {
        return GroupsService.createGroupAnnouncement(groupId, userId, { body: change.body });
      }
      if (change.kind === 'replace') {
        return GroupsService.replaceGroupAnnouncement(groupId, change.id, userId, { body: change.body });
      }
      if (change.kind === 'update') {
        return GroupsService.updateGroupAnnouncementEntry(groupId, change.id, change.entryId, userId, {
          body: change.body,
        });
      }
      if (change.kind === 'deleteEntry') {
        return GroupsService.deleteGroupAnnouncementEntry(groupId, change.id, change.entryId, userId);
      }
      return GroupsService.deleteGroupAnnouncement(groupId, change.id, userId);
    },
    onSuccess: async (announcements) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.groups.detail(groupId, userId) });
      patchGroupInCaches(queryClient, userId, groupId, {
        announcements,
        announcement: announcements[0]?.entries[0]?.body ?? null,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useGroupStorageBreakdown(groupId: string, userId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.groups.storageBreakdown(groupId),
    queryFn: () => GroupsService.getStorageBreakdown(groupId, userId),
    enabled: enabled && !!groupId && !!userId,
    retry: retryUnlessNotFound,
  });
}

export function useGroupStorageFiles(groupId: string, category: string, userId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.groups.storageFiles(groupId, category),
    queryFn: () => GroupsService.getStorageFiles(groupId, category, userId),
    enabled: enabled && !!groupId && !!category && !!userId,
    retry: retryUnlessNotFound,
  });
}

export function useDeleteGroupStorageFile(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (urls: string | string[]) => {
      const list = Array.isArray(urls) ? urls : [urls];
      for (const url of list) {
        await GroupsService.deleteStorageFile(groupId, userId, { url });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.storageBreakdown(groupId) });
      queryClient.invalidateQueries({ queryKey: ['groups', groupId, 'storage-files'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId, userId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['polls'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.posts(groupId, userId) });
    },
  });
}

export function useDeleteGroup(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => GroupsService.deleteGroup(id, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
      queryClient.invalidateQueries({ queryKey: queryKeys.users.purchases(userId) });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['polls'] });
    },
  });
}

export function useSoftDeleteGroup(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => GroupsService.softDeleteGroup(groupId, { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useRecoverGroup(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (groupId: string) => GroupsService.recoverGroup(groupId, { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function usePendingRequests(id: string, userId: string, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.groups.pendingRequests(id),
    queryFn: () => GroupsService.getPendingRequests(id, userId),
    enabled: opts?.enabled !== false && !!id && !!userId,
    retry: retryUnlessNotFound,
  });
}

export function useSetMembershipRequestNote(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; note: string }) =>
      GroupsService.setMembershipRequestNote(groupId, userId, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.groups.pendingRequests(groupId) }),
  });
}

export function useLeaveGroup(options?: { onError?: (err: unknown) => void }) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, userId, silent }: { groupId: string; userId: string; silent?: boolean }) =>
      GroupsService.leaveGroup(groupId, { userId, ...(silent ? { silent } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
    onError: options?.onError,
  });
}

export function useJoinByInviteCode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ inviteCode, userId }: { inviteCode: string; userId: string }) =>
      GroupsService.joinByInviteCode({ inviteCode, userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ groupId, userId }: { groupId: string; userId: string }) =>
      GroupsService.joinGroup(groupId, { userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['polls'] });
    },
  });
}

export function useGroupActivity(groupId: string, userId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.groups.activity(groupId, userId),
    queryFn: ({ pageParam }) => GroupsService.getGroupActivity(groupId, userId, pageParam, 15),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    enabled: !!groupId && !!userId,
    staleTime: 0,
    refetchInterval: refetchIntervalUnlessNotFound(30_000),
    retry: retryUnlessNotFound,
  });
}

export function useGroupHierarchy(groupId: string, userId: string, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.groups.hierarchy(groupId, userId),
    queryFn: () => GroupsService.getGroupHierarchy(groupId, userId),
    enabled: (opts?.enabled ?? true) && !!groupId && !!userId,
    retry: retryUnlessNotFound,
  });
}

function relationSummary(group: GroupScoped): GroupRelationSummary {
  return {
    groupId: group.id,
    name: group.name,
    thumbnail: group.thumbnail,
    avatarSeed: group.avatarSeed,
    membershipStatus: group.membershipStatus,
    memberCount: group.memberCount,
  };
}

/**
 * The hierarchy endpoint is members-only, so for a group the user hasn't joined this
 * rebuilds its links to the user's own groups from those groups' hierarchies.
 */
export function useRelatedGroupHierarchy(
  groupId: string,
  userId: string,
  enabled: boolean
): { data: GroupHierarchy | undefined; isLoading: boolean; isRelated: boolean } {
  const active = enabled && !!groupId && !!userId;
  const groupsQuery = useGroups(active ? userId : '');
  const myGroups = useMemo(
    () =>
      active
        ? (groupsQuery.data ?? []).filter(
            (g) =>
              g.id !== groupId &&
              !g.deletedAt &&
              (g.membershipStatus === 'member' || g.membershipStatus === 'admin')
          )
        : [],
    [active, groupsQuery.data, groupId]
  );
  const results = useQueries({
    queries: myGroups.map((g) => ({
      queryKey: queryKeys.groups.hierarchy(g.id, userId),
      queryFn: () => GroupsService.getGroupHierarchy(g.id, userId),
      retry: retryUnlessNotFound,
    })),
  });

  // Groups awaiting approval only expose their ancestor path.
  const pendingGroups = useMemo(
    () =>
      active
        ? (groupsQuery.data ?? []).filter(
            (g) => g.id !== groupId && !g.deletedAt && g.membershipStatus === 'pending'
          )
        : [],
    [active, groupsQuery.data, groupId]
  );
  const pendingTrails = useQueries({
    queries: pendingGroups.map((g) => ({
      queryKey: queryKeys.groups.breadcrumb(g.id, userId),
      queryFn: () => GroupsService.getGroupBreadcrumb(g.id, userId),
      retry: false,
    })),
  });

  let parent: GroupRelationSummary | null = null;
  const children: GroupRelationSummary[] = [];
  results.forEach((result, i) => {
    const hierarchy = result.data;
    if (!hierarchy) return;
    if (hierarchy.parent?.groupId === groupId) children.push(relationSummary(myGroups[i]));
    if (hierarchy.children?.some((child) => child.groupId === groupId)) {
      parent = relationSummary(myGroups[i]);
    }
  });

  let onPendingPath = false;
  pendingTrails.forEach((result, i) => {
    const path = result.data?.path ?? [];
    const at = path.findIndex((node) => node.groupId === groupId);
    if (at < 0) return;
    onPendingPath = true;
    const above = path[at - 1];
    if (!parent && above) {
      parent = above.siblings.find((s) => s.groupId === above.groupId) ?? null;
    }
    const child = pendingGroups[i];
    if (at === path.length - 2 && !children.some((c) => c.groupId === child.id)) {
      children.push(relationSummary(child));
    }
  });

  const isRelated = onPendingPath || !!parent || children.length > 0;
  const isLoading =
    active &&
    !isRelated &&
    (groupsQuery.isLoading ||
      results.some((result) => result.isLoading) ||
      pendingTrails.some((result) => result.isLoading));
  return {
    data: isRelated ? { parent, pendingParent: null, children, pendingChildren: [] } : undefined,
    isLoading,
    isRelated,
  };
}

export function useGroupBreadcrumb(groupId: string, userId: string, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.groups.breadcrumb(groupId, userId),
    queryFn: async () => {
      try {
        return await GroupsService.getGroupBreadcrumb(groupId, userId);
      } catch (error) {
        if (!isNotFoundError(error)) throw error;
        return buildGroupBreadcrumbFromHierarchy(groupId, userId);
      }
    },
    enabled: (opts?.enabled ?? true) && !!groupId && !!userId,
    retry: retryUnlessNotFound,
  });
}

export function useRequestParentGroup(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteCode: string) =>
      GroupsService.requestParentGroup(groupId, { inviteCode, userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useClearParentGroup(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => GroupsService.clearParentGroup(groupId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useDecideChildGroupRequest(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      childGroupId,
      action,
    }: {
      childGroupId: string;
      action: 'approve' | 'reject';
    }) =>
      GroupsService.decideChildGroupRequest(groupId, childGroupId, {
        userId,
        action:
          action === 'approve'
            ? ParentGroupDecisionInput.action.APPROVE
            : ParentGroupDecisionInput.action.REJECT,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useRemoveChildGroup(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (childGroupId: string) =>
      GroupsService.removeChildGroup(groupId, childGroupId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useHandleMembershipRequest(id: string, userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: MembershipRequestAction) => GroupsService.handleMembershipRequest(id, userId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(id, userId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.members(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.pendingRequests(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useRemoveMember(groupId: string, performedBy: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (memberId: string) =>
      GroupsService.removeMember(groupId, memberId, { performedBy }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId, performedBy) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.members(groupId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.pendingRequests(groupId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useSetMemberRole(groupId: string, performedBy: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: 'admin' | 'member' }) =>
      GroupsService.setMemberRole(groupId, memberId, { performedBy, role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId, performedBy) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.members(groupId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useSetOwner(groupId: string, performedBy: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) =>
      GroupsService.setOwner(groupId, { performedBy, userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId, performedBy) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.members(groupId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    },
  });
}

export function useGroupMemberColor(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.groups.memberColor(groupId, userId),
    queryFn: async () => {
      const batchKey = queryKeys.groups.allMemberColors(userId);
      const batchState = queryClient.getQueryState(batchKey);
      const batch = queryClient.getQueryData<Record<string, string>>(batchKey);
      if (batchState?.status === 'success') {
        return { colorHex: batch?.[groupId] ?? null };
      }
      return GroupsService.getMemberColor(groupId, userId);
    },
    enabled: !!groupId && !!userId,
  });
}

export function useUpdateGroupMemberColor(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (colorHex: string) => GroupsService.updateMemberColor(groupId, userId, { colorHex }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.memberColor(groupId, userId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.allMemberColors(userId) });
    },
  });
}

export function useGroupMemberNotifPrefs(groupId: string, userId: string) {
  return useQuery({
    queryKey: queryKeys.groups.memberNotifPrefs(groupId, userId),
    queryFn: () => GroupsService.getMemberNotifPrefs(groupId, userId),
    enabled: !!groupId && !!userId,
  });
}

export function useUpdateGroupMemberNotifPrefs(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial_NotifPrefs_) =>
      GroupsService.updateMemberNotifPrefs(groupId, userId, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.memberNotifPrefs(groupId, userId) });
    },
  });
}

export function useAllGroupMemberColors(userId: string) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.groups.allMemberColors(userId),
    queryFn: () => GroupsService.getAllMemberColors(userId),
    enabled: !!userId,
  });

  useEffect(() => {
    const data = query.data;
    if (!userId || !data || typeof data !== 'object') return;
    for (const [gid, hex] of Object.entries(data as Record<string, string>)) {
      queryClient.setQueryData(queryKeys.groups.memberColor(gid, userId), {
        colorHex: hex || null,
      });
    }
  }, [userId, query.data, queryClient]);

  return query;
}
