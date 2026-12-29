import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GroupsService, type GroupScoped, type User } from '@moijia/client';
import { queryKeys } from '../../config/queryClient';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { useGroup } from './useGroups';
import { useUsers } from './useUsers';

export function useGroupDisplayNames(groupId: string | null | undefined): Record<string, string> | undefined {
  const { userId } = useCurrentUserContext();
  const { data } = useGroup(groupId ?? '', userId ?? '');
  return data?.memberDisplayNames;
}

/** Users with their group-specific display names applied. */
export function useGroupUsers(groupId: string | null | undefined) {
  const query = useUsers();
  const names = useGroupDisplayNames(groupId);
  const data = useMemo<User[] | undefined>(() => {
    if (!query.data || !names || Object.keys(names).length === 0) return query.data;
    return query.data.map((u) => (names[u.id] ? { ...u, displayName: names[u.id] } : u));
  }, [query.data, names]);
  return { ...query, data };
}

export function useSetGroupDisplayName(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string | null) =>
      GroupsService.updateMemberDisplayName(groupId, userId, { displayName }),
    onSuccess: (_r, displayName) => {
      queryClient.setQueryData<GroupScoped>(queryKeys.groups.detail(groupId, userId), (g) => {
        if (!g) return g;
        const { [userId]: _old, ...rest } = g.memberDisplayNames ?? {};
        return { ...g, memberDisplayNames: displayName ? { ...rest, [userId]: displayName } : rest };
      });
      // Events, polls, and notifications embed these names too.
      void queryClient.invalidateQueries();
    },
  });
}
