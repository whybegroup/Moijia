import { useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import { UsersService } from '@moijia/client';
import { queryKeys } from '../../config/queryClient';
import { apiErrorMessage, isNotFoundError } from '../../utils/apiErrors';

const EMPTY: string[] = [];

type FavoriteChange = { groupId: string; favorite: boolean };

function applyChange(ids: string[], { groupId, favorite }: FavoriteChange): string[] {
  if (!favorite) return ids.filter((id) => id !== groupId);
  return ids.includes(groupId) ? ids : [...ids, groupId];
}

// Device storage is only used while the API does not have the favorites endpoint.
const localKey = (userId: string) => `@moijia/favoriteGroups/v1/${userId}`;

async function readLocal(userId: string): Promise<string[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(localKey(userId))) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function fetchFavorites(userId: string): Promise<string[]> {
  let ids: string[];
  try {
    ids = await UsersService.getFavoriteGroups(userId);
  } catch (e) {
    if (isNotFoundError(e)) return readLocal(userId);
    throw e;
  }
  const local = await readLocal(userId);
  if (local.length > 0) {
    for (const groupId of local) {
      if (ids.includes(groupId)) continue;
      try {
        ids = await UsersService.setFavoriteGroup(userId, groupId, { favorite: true });
      } catch (e) {
        if ((e as { status?: number })?.status !== 400) throw e;
      }
    }
    await AsyncStorage.removeItem(localKey(userId));
  }
  return ids;
}

async function saveFavorite(userId: string, change: FavoriteChange): Promise<string[]> {
  try {
    return await UsersService.setFavoriteGroup(userId, change.groupId, { favorite: change.favorite });
  } catch (e) {
    if (!isNotFoundError(e)) throw e;
    const next = applyChange(await readLocal(userId), change);
    await AsyncStorage.setItem(localKey(userId), JSON.stringify(next));
    return next;
  }
}

export function useFavoriteGroups(userId: string) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.users.favoriteGroups(userId);
  const mutationKey = ['favorite-groups', userId];

  const { data, refetch } = useQuery({
    queryKey,
    queryFn: () => fetchFavorites(userId),
    enabled: !!userId,
  });

  const { mutate } = useMutation({
    mutationKey,
    scope: { id: `favorite-groups:${userId}` },
    mutationFn: (change: FavoriteChange) => saveFavorite(userId, change),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<string[]>(queryKey, (prev = []) => applyChange(prev, change));
    },
    onError: (e, change) => {
      queryClient.setQueryData<string[]>(queryKey, (prev = []) =>
        applyChange(prev, { ...change, favorite: !change.favorite })
      );
      Toast.show({ type: 'error', text1: 'Could not update favorites', text2: apiErrorMessage(e) });
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) <= 1) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  const favoriteGroupIds = data ?? EMPTY;
  const toggleFavorite = useCallback(
    (groupId: string) => {
      const current = queryClient.getQueryData<string[]>(queryKeys.users.favoriteGroups(userId)) ?? EMPTY;
      mutate({ groupId, favorite: !current.includes(groupId) });
    },
    [mutate, queryClient, userId]
  );

  return { favoriteGroupIds, toggleFavorite, refetch };
}
