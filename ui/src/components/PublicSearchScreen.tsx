import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, type Href } from 'expo-router';
import * as Location from 'expo-location';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { useSearch, type SearchType } from '../hooks/api/useSearch';
import type { SearchResponse } from '@moijia/client';
import { firstSearchParam } from '../utils/navigationReturn';
import { homeSubtabFromSearchParam } from '../utils/homeSubtabs';
import { formatSuggestionDistance } from '../utils/locationSuggestions';
import { requestPermissionPrompt } from '../utils/permissions';
import { resolveDeviceCoords } from '../hooks/useLocationSuggestions';

export function PublicSearchScreen() {
  const router = useRouter();
  const { userId } = useCurrentUserContext();
  const params = useLocalSearchParams<{ from?: string | string[] }>();
  const type = (homeSubtabFromSearchParam(firstSearchParam(params.from)) ?? 'groups') as SearchType;
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [loaded, setLoaded] = useState<SearchResponse | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const allowed = await requestPermissionPrompt(
        () => Location.getForegroundPermissionsAsync(),
        () => Location.requestForegroundPermissionsAsync(),
        {
          title: 'Location',
          message: 'Allow location access to rank nearby groups and events first.',
        }
      );
      if (!allowed || cancelled) return;
      const next = await resolveDeviceCoords();
      if (!cancelled) setCoords(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setOffset(0);
    setLoaded(null);
  }, [debounced, type, coords?.lat, coords?.lon]);

  const search = useSearch({
    userId: userId ?? '',
    type,
    q: debounced,
    lat: coords?.lat ?? null,
    lon: coords?.lon ?? null,
    offset,
  });

  useEffect(() => {
    if (!search.data) return;
    if (offset === 0) {
      setLoaded(search.data);
      return;
    }
    setLoaded((prev) => {
      if (!prev) return search.data ?? null;
      return {
        ...search.data!,
        groups: [...(prev.groups ?? []), ...(search.data?.groups ?? [])],
        events: [...(prev.events ?? []), ...(search.data?.events ?? [])],
        polls: [...(prev.polls ?? []), ...(search.data?.polls ?? [])],
        posts: [...(prev.posts ?? []), ...(search.data?.posts ?? [])],
      };
    });
  }, [search.data, offset]);

  const placeholder = useMemo(() => {
    if (type === 'events') return 'Search events';
    if (type === 'polls') return 'Search polls';
    if (type === 'posts') return 'Search posts';
    return 'Search groups';
  }, [type]);

  const emptyHint =
    debounced.length === 0
      ? type === 'groups'
        ? 'Public groups near you'
        : type === 'events'
          ? 'Upcoming public events near you'
          : 'Type at least 2 characters'
      : debounced.length < 2
        ? 'Type at least 2 characters'
        : null;

  const data = loaded ?? search.data;
  const rows =
    type === 'groups'
      ? data?.groups ?? []
      : type === 'events'
        ? data?.events ?? []
        : type === 'polls'
          ? data?.polls ?? []
          : data?.posts ?? [];

  return (
    <View style={styles.root}>
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={Colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      {emptyHint ? <Text style={styles.hint}>{emptyHint}</Text> : null}
      {search.isFetching ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={Colors.accent} />
      ) : null}
      {!search.isFetching && !emptyHint && rows.length === 0 ? (
        <Text style={styles.hint}>No results</Text>
      ) : null}
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        {type === 'groups'
          ? (data?.groups ?? []).map((g) => (
              <Pressable
                key={g.id}
                style={styles.row}
                onPress={() => router.push(`/(tabs)/groups/${g.id}` as Href)}
              >
                <Text style={styles.title}>{g.name}</Text>
                {g.snippet ? <Text style={styles.snippet}>{String(g.snippet)}</Text> : null}
                {typeof g.distanceMeters === 'number' ? (
                  <Text style={styles.meta}>{formatSuggestionDistance(g.distanceMeters)}</Text>
                ) : null}
              </Pressable>
            ))
          : null}
        {type === 'events'
          ? (data?.events ?? []).map((ev) => (
              <Pressable
                key={ev.id}
                style={styles.row}
                onPress={() => router.push(`/(tabs)/events/${ev.id}` as Href)}
              >
                <Text style={styles.title}>{ev.name}</Text>
                {ev.snippet ? <Text style={styles.snippet}>{String(ev.snippet)}</Text> : null}
                {typeof ev.distanceMeters === 'number' ? (
                  <Text style={styles.meta}>{formatSuggestionDistance(ev.distanceMeters)}</Text>
                ) : null}
              </Pressable>
            ))
          : null}
        {type === 'polls'
          ? (data?.polls ?? []).map((poll) => (
              <Pressable
                key={poll.id}
                style={styles.row}
                onPress={() => router.push(`/(tabs)/polls/${poll.id}` as Href)}
              >
                <Text style={styles.title}>{poll.title}</Text>
                {poll.snippet ? <Text style={styles.snippet}>{String(poll.snippet)}</Text> : null}
              </Pressable>
            ))
          : null}
        {type === 'posts'
          ? (data?.posts ?? []).map((post) => (
              <Pressable
                key={post.id}
                style={styles.row}
                onPress={() =>
                  router.push(
                    `/(tabs)/groups/${post.groupId}/forum?postId=${encodeURIComponent(post.id)}` as Href
                  )
                }
              >
                <Text style={styles.title}>{post.title}</Text>
                {post.groupName ? <Text style={styles.meta}>{String(post.groupName)}</Text> : null}
                {post.snippet ? <Text style={styles.snippet}>{String(post.snippet)}</Text> : null}
              </Pressable>
            ))
          : null}
        {data?.nextOffset != null ? (
          <Pressable style={styles.row} onPress={() => setOffset(data.nextOffset ?? 0)}>
            <Text style={styles.title}>Load more</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.bg },
  searchWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
    paddingVertical: 8,
  },
  hint: {
    marginHorizontal: 20,
    marginTop: 8,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 13,
  },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 8 },
  row: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: 12,
    gap: 4,
  },
  title: { color: Colors.text, fontFamily: Fonts.bold, fontSize: 16 },
  snippet: { color: Colors.textSub, fontFamily: Fonts.regular, fontSize: 13 },
  meta: { color: Colors.textMuted, fontFamily: Fonts.regular, fontSize: 12 },
}));
