import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SearchService, SearchType as ApiSearchType, type SearchResponse } from '@moijia/client';
import { queryKeys } from '../../config/queryClient';

export type SearchType = 'groups' | 'events' | 'polls' | 'posts';

export function useSearch(params: {
  userId: string;
  type: SearchType;
  q: string;
  lat?: number | null;
  lon?: number | null;
  offset?: number;
  enabled?: boolean;
}) {
  const q = params.q.trim();
  const offset = params.offset ?? 0;
  const browse = q.length === 0 && (params.type === 'groups' || params.type === 'events');
  return useQuery<SearchResponse>({
    queryKey: [...queryKeys.search, params.userId, params.type, q, params.lat ?? null, params.lon ?? null, offset],
    enabled: !!params.userId && params.enabled !== false && (browse || q.length >= 2),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: true,
    refetchInterval: false,
    queryFn: () =>
      SearchService.search(
        params.userId,
        params.type as ApiSearchType,
        q,
        params.lat ?? undefined,
        params.lon ?? undefined,
        20,
        offset
      ),
  });
}
