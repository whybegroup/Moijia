import { QueryClient } from '@tanstack/react-query';
import { refetchIntervalUnlessNotFound } from '../utils/apiErrors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 10,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      refetchOnReconnect: true,
      refetchInterval: refetchIntervalUnlessNotFound(10_000),
    },
    mutations: {
      retry: 1,
    },
  },
});

export const queryKeys = {
  users: {
    all: ['users'] as const,
    detail: (id: string) => ['users', id] as const,
    quota: (id: string) => ['users', id, 'owned-group-quota'] as const,
    favoriteGroups: (id: string) => ['users', id, 'favorite-groups'] as const,
    purchases: (id: string) => ['users', id, 'purchase-history'] as const,
  },
  groups: {
    _base: ['groups'] as const,
    all: (userId: string, includeDeleted?: boolean) => ['groups', userId, includeDeleted ?? false] as const,
    detail: (id: string, userId: string) => ['groups', 'detail', id, userId] as const,
    members: (id: string) => ['groups', id, 'members'] as const,
    pendingRequests: (id: string) => ['groups', id, 'requests', 'pending'] as const,
    posts: (groupId: string, userId: string) => ['groups', groupId, 'posts', userId] as const,
    storageBreakdown: (groupId: string) => ['groups', groupId, 'storage-breakdown'] as const,
    storageFiles: (groupId: string, category: string) =>
      ['groups', groupId, 'storage-files', category] as const,
    activity: (groupId: string, userId: string) => ['groups', groupId, 'activity', userId] as const,
    hierarchy: (groupId: string, userId: string) =>
      ['groups', groupId, 'hierarchy', userId] as const,
    breadcrumb: (groupId: string, userId: string) =>
      ['groups', groupId, 'breadcrumb', userId] as const,
    memberColor: (groupId: string, userId: string) => ['groups', groupId, 'members', userId, 'color'] as const,
    memberNotifPrefs: (groupId: string, userId: string) =>
      ['groups', groupId, 'members', userId, 'notification-preferences'] as const,
    allMemberColors: (userId: string) => ['groups', 'members', userId, 'colors'] as const,
  },
  events: {
    all: (userId: string) => ['events', userId] as const,
    list: (filters?: Record<string, any>) => ['events', 'list', filters] as const,
    detail: (id: string, userId: string) => ['events', id, userId] as const,
    comments: (id: string) => ['events', id, 'comments'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    user: (userId: string) => ['notifications', 'user', userId] as const,
  },
  polls: {
    list: (userId: string) => ['polls', 'list', userId] as const,
    detail: (id: string, userId: string) => ['polls', id, userId] as const,
    results: (id: string, userId: string) => ['polls', id, 'results', userId] as const,
    optionSuggestions: (id: string, userId: string) => ['polls', id, userId, 'optionSuggestions'] as const,
  },
  search: ['search'] as const,
} as const;

queryClient.getMutationCache().subscribe((event) => {
  if (event.type !== 'updated' || event.action.type !== 'success') return;
  void queryClient.invalidateQueries({ queryKey: queryKeys.search });
});
