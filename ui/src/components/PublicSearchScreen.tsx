import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import type {
  GroupScoped,
  SearchEventHit,
  SearchGroupHit,
  SearchPollHit,
  SearchPostHit,
  SearchResponse,
} from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { useAllGroupMemberColors, useEvents, useGroups, useUsers } from '../hooks/api';
import { useSearch, type SearchType } from '../hooks/api/useSearch';
import { queryKeys } from '../config/queryClient';
import { getDefaultGroupThemeFromName, getGroupColor, groupAvatarBorderRadius } from '../utils/helpers';
import { locationDisplayLines } from '../utils/locationSuggestions';
import { requestPermissionPrompt } from '../utils/permissions';
import { resolveDeviceCoords } from '../hooks/useLocationSuggestions';
import { firstSearchParam } from '../utils/navigationReturn';
import {
  consumeSearchReturning,
  markSearchReturning,
  parseSearchTabParam,
  readSearchSession,
  saveSearchSession,
  withSearchReturn,
} from '../utils/searchReturn';
import { EventRow } from './EventRow';
import { GroupAvatar } from './GroupAvatar';
import { PollRow, getDeadlineUrgency } from './PollRow';

type SearchTab = 'all' | SearchType;

const TABS: Array<{ key: SearchTab; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'groups', label: 'Groups' },
  { key: 'events', label: 'Events' },
  { key: 'polls', label: 'Polls' },
  { key: 'posts', label: 'Posts' },
];

const ALL_PREVIEW = 3;

function GroupSearchCard({
  group,
  colorHex,
  upcomingEventCount,
  currentUserId,
  onPress,
}: {
  group: SearchGroupHit;
  colorHex: string;
  upcomingEventCount: number;
  currentUserId: string | null | undefined;
  onPress: () => void;
}) {
  const p = getGroupColor(colorHex);
  const location = locationDisplayLines(group);
  const membershipBadge =
    group.membershipStatus === 'pending' ? (
      <View style={[styles.adminBadge, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
        <Text style={[styles.adminBadgeText, { color: '#B45309' }]}>Pending</Text>
      </View>
    ) : group.ownerId === currentUserId ? (
      <View style={[styles.adminBadge, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
        <Text style={[styles.adminBadgeText, { color: '#854D0E' }]}>Owner</Text>
      </View>
    ) : group.membershipStatus === 'admin' ? (
      <View style={styles.adminBadge}>
        <Text style={styles.adminBadgeText}>Admin</Text>
      </View>
    ) : null;
  return (
    <Pressable
      style={styles.homeCard}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={group.name}
    >
      <View style={styles.groupRow}>
        <View style={styles.groupNameRow}>
          <View style={[styles.groupIconOuter, { backgroundColor: p.cal }]}>
            <View style={styles.groupIconInner}>
              <GroupAvatar seed={group.avatarSeed ?? undefined} thumbnail={group.thumbnail} name={group.name} size={22} />
            </View>
          </View>
          <Text style={styles.groupName} numberOfLines={1}>
            {group.name}
          </Text>
          {!group.isPublic ? (
            <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} />
          ) : null}
          {membershipBadge}
        </View>
        <View style={styles.groupDetails}>
          <View style={styles.groupMetaRow}>
            <Ionicons name="people-outline" size={13} color={Colors.textMuted} />
            <Text style={styles.groupMeta}>{group.memberCount} members</Text>
          </View>
          {upcomingEventCount > 0 ? (
            <View style={styles.groupMetaRow}>
              <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
              <Text style={styles.groupMeta}>{upcomingEventCount} upcoming events</Text>
            </View>
          ) : null}
          {location ? (
            <View style={[styles.groupMetaRow, styles.groupLocationRow]}>
              <Ionicons name="location-outline" size={13} color={Colors.textMuted} style={styles.groupLocationIcon} />
              <View style={styles.groupLocationText}>
                <Text style={styles.groupMeta} numberOfLines={1}>
                  {location.name}
                </Text>
                {location.address ? (
                  <Text style={styles.groupMeta} numberOfLines={2}>
                    {location.address}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export function PublicSearchScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams<{ q?: string | string[]; tab?: string | string[] }>();
  const urlQuery = firstSearchParam(params.q) ?? '';
  const urlTab = parseSearchTabParam(firstSearchParam(params.tab));
  const session = readSearchSession();
  const initialQuery = urlQuery || (session.returning ? session.query : '');
  const initialTab = urlQuery || firstSearchParam(params.tab) ? urlTab : session.returning ? session.tab : 'all';
  const queryClient = useQueryClient();
  const { userId } = useCurrentUserContext();
  const { data: groupsList = [] } = useGroups(userId ?? '');
  const { data: groupColors = {} } = useAllGroupMemberColors(userId || '');
  const { data: allUsers = [] } = useUsers();
  const { data: memberEvents = [] } = useEvents({ userId: userId ?? '' });
  const upcomingWeekEnd = useMemo(() => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), []);
  const groupsById = useMemo(() => {
    const map: Record<string, GroupScoped> = {};
    for (const g of groupsList) map[g.id] = g;
    return map;
  }, [groupsList]);
  const [tab, setTab] = useState<SearchTab>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery.trim());
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [paged, setPaged] = useState<SearchResponse | null>(null);
  const wasFocusedRef = useRef(isFocused);

  useEffect(() => {
    consumeSearchReturning();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!isFocused) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.search });
  }, [isFocused, queryClient]);

  useEffect(() => {
    const regainedFocus = isFocused && !wasFocusedRef.current;
    wasFocusedRef.current = isFocused;
    if (!regainedFocus) return;
    if (consumeSearchReturning()) {
      const next = readSearchSession();
      setQuery(next.query);
      setTab(next.tab);
      setDebounced(next.query.trim());
      return;
    }
    if (urlQuery || firstSearchParam(params.tab)) {
      setQuery(urlQuery);
      setTab(urlTab);
      setDebounced(urlQuery.trim());
    }
  }, [isFocused, urlQuery, urlTab, params.tab]);

  useEffect(() => {
    saveSearchSession(query, tab);
  }, [query, tab]);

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
    setPaged(null);
  }, [debounced, tab, coords?.lat, coords?.lon]);

  const searchArgs = {
    userId: userId ?? '',
    q: debounced,
    lat: coords?.lat ?? null,
    lon: coords?.lon ?? null,
  };
  const groupsSearch = useSearch({
    ...searchArgs,
    type: 'groups',
    offset: tab === 'groups' ? offset : 0,
    enabled: tab === 'all' || tab === 'groups',
  });
  const eventsSearch = useSearch({
    ...searchArgs,
    type: 'events',
    offset: tab === 'events' ? offset : 0,
    enabled: tab === 'all' || tab === 'events',
  });
  const pollsSearch = useSearch({
    ...searchArgs,
    type: 'polls',
    offset: tab === 'polls' ? offset : 0,
    enabled: tab === 'all' || tab === 'polls',
  });
  const postsSearch = useSearch({
    ...searchArgs,
    type: 'posts',
    offset: tab === 'posts' ? offset : 0,
    enabled: tab === 'all' || tab === 'posts',
  });

  const activeSearch =
    tab === 'groups'
      ? groupsSearch
      : tab === 'events'
        ? eventsSearch
        : tab === 'polls'
          ? pollsSearch
          : tab === 'posts'
            ? postsSearch
            : null;

  useEffect(() => {
    if (!activeSearch?.data) return;
    if (offset === 0) {
      setPaged(activeSearch.data);
      return;
    }
    setPaged((prev) => {
      if (!prev) return activeSearch.data ?? null;
      return {
        ...activeSearch.data!,
        groups: [...(prev.groups ?? []), ...(activeSearch.data?.groups ?? [])],
        events: [...(prev.events ?? []), ...(activeSearch.data?.events ?? [])],
        polls: [...(prev.polls ?? []), ...(activeSearch.data?.polls ?? [])],
        posts: [...(prev.posts ?? []), ...(activeSearch.data?.posts ?? [])],
      };
    });
  }, [activeSearch?.data, offset]);

  const loading =
    (tab === 'all' || tab === 'groups' ? groupsSearch.isLoading : false) ||
    (tab === 'all' || tab === 'events' ? eventsSearch.isLoading : false) ||
    (tab === 'all' || tab === 'polls' ? pollsSearch.isLoading : false) ||
    (tab === 'all' || tab === 'posts' ? postsSearch.isLoading : false);

  const groups = (tab === 'groups' ? paged?.groups ?? groupsSearch.data?.groups : groupsSearch.data?.groups) ?? [];
  const events = (tab === 'events' ? paged?.events ?? eventsSearch.data?.events : eventsSearch.data?.events) ?? [];
  const polls = (tab === 'polls' ? paged?.polls ?? pollsSearch.data?.polls : pollsSearch.data?.polls) ?? [];
  const posts = (tab === 'posts' ? paged?.posts ?? postsSearch.data?.posts : postsSearch.data?.posts) ?? [];

  const queryReady = debounced.length >= 2;
  const browsing = debounced.length === 0;
  const showTypeHint = !browsing && !queryReady;

  const emptyHint = useMemo(() => {
    if (showTypeHint) return 'Type at least 2 characters';
    if (browsing && (tab === 'polls' || tab === 'posts')) return 'Type at least 2 characters';
    return null;
  }, [browsing, showTypeHint, tab]);

  const dismissKeyboard = () => Keyboard.dismiss();

  const openResult = (href: ReturnType<typeof withSearchReturn>) => {
    dismissKeyboard();
    saveSearchSession(query, tab);
    markSearchReturning();
    router.push(href);
  };
  const openGroup = (g: SearchGroupHit) =>
    openResult(withSearchReturn(`/(tabs)/search/groups/${g.id}`, query, tab));
  const openEvent = (ev: SearchEventHit) =>
    openResult(withSearchReturn(`/(tabs)/search/events/${ev.id}`, query, tab));
  const openPoll = (poll: SearchPollHit) =>
    openResult(withSearchReturn(`/(tabs)/search/polls/${poll.id}`, query, tab));
  const openPost = (post: SearchPostHit) =>
    openResult(
      withSearchReturn(
        `/(tabs)/search/post?groupId=${encodeURIComponent(post.groupId)}&postId=${encodeURIComponent(post.id)}`,
        query,
        tab
      )
    );

  const groupColor = (groupId: string, name: string) =>
    groupColors[groupId] || getDefaultGroupThemeFromName(name);

  const upcomingCountForGroup = (g: SearchGroupHit) => {
    if (typeof g.upcomingEventCount === 'number') return g.upcomingEventCount;
    const now = new Date();
    return memberEvents.filter((event) => {
      const start = new Date(event.start);
      return event.groupId === g.id && start >= now && start <= upcomingWeekEnd;
    }).length;
  };

  const renderGroup = (g: SearchGroupHit) => (
    <GroupSearchCard
      key={g.id}
      group={g}
      colorHex={groupColor(g.id, g.name)}
      upcomingEventCount={upcomingCountForGroup(g)}
      currentUserId={userId}
      onPress={() => openGroup(g)}
    />
  );

  const renderEvent = (ev: SearchEventHit) => {
    const group = groupsById[ev.groupId];
    return (
      <View key={ev.id} style={styles.homeCard}>
        <EventRow
          ev={ev}
          group={group}
          groupColorHex={groupColor(ev.groupId, group?.name ?? ev.name)}
          onPress={() => openEvent(ev)}
          isLast
          showGroup
          showDate
          meId={userId ?? undefined}
          users={allUsers}
        />
      </View>
    );
  };

  const renderPoll = (poll: SearchPollHit) => {
    const group = groupsById[poll.groupId];
    return (
      <View key={poll.id} style={styles.homeCard}>
        <PollRow
          poll={poll}
          group={group}
          groupColorHex={groupColor(poll.groupId, group?.name ?? poll.title)}
          onPress={() => openPoll(poll)}
          isLast
          showGroup
          urgency={getDeadlineUrgency(poll)}
        />
      </View>
    );
  };

  const renderPost = (post: SearchPostHit) => (
    <Pressable
      key={post.id}
      style={styles.postCard}
      onPress={() => openPost(post)}
      accessibilityRole="button"
      accessibilityLabel={post.title}
    >
      <Text style={styles.postTitle} numberOfLines={2}>
        {post.title}
      </Text>
      {post.groupName ? (
        <View style={styles.postGroupRow}>
          <Ionicons name="people-outline" size={14} color={Colors.textMuted} />
          <Text style={styles.postGroupName} numberOfLines={1}>
            {post.groupName}
          </Text>
        </View>
      ) : null}
      {post.snippet ? (
        <Text style={styles.postSnippet} numberOfLines={2}>
          {String(post.snippet)}
        </Text>
      ) : null}
    </Pressable>
  );

  const typedRows =
    tab === 'groups' ? groups : tab === 'events' ? events : tab === 'polls' ? polls : tab === 'posts' ? posts : [];
  const typedNext = tab === 'all' ? null : (paged ?? activeSearch?.data)?.nextOffset ?? null;

  const allEmpty =
    tab === 'all' &&
    !loading &&
    (queryReady || browsing) &&
    groups.length === 0 &&
    events.length === 0 &&
    polls.length === 0 &&
    posts.length === 0;

  return (
    <View style={styles.root}>
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={16} color={Colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search Moijia"
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
          autoFocus={!initialQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body} onPointerDown={dismissKeyboard} onTouchStart={dismissKeyboard}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabs}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={dismissKeyboard}
        onScroll={dismissKeyboard}
      >
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                dismissKeyboard();
                setTab(item.key);
              }}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
              {active ? <View style={styles.tabUnderline} /> : <View style={styles.tabUnderlineSpacer} />}
            </Pressable>
          );
        })}
      </ScrollView>

      {emptyHint ? <Text style={styles.hint}>{emptyHint}</Text> : null}
      {loading &&
      (tab === 'all'
        ? groups.length === 0 && events.length === 0 && polls.length === 0 && posts.length === 0
        : typedRows.length === 0) ? (
        <ActivityIndicator style={{ marginTop: 20 }} color={Colors.accent} />
      ) : null}
      {!loading && ((tab !== 'all' && !emptyHint && typedRows.length === 0) || allEmpty) ? (
        <Text style={styles.hint}>No results</Text>
      ) : null}

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={dismissKeyboard}
        onScroll={dismissKeyboard}
      >
        {tab === 'all' ? (
          <>
            {groups.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Groups</Text>
                {groups.slice(0, ALL_PREVIEW).map(renderGroup)}
                {groups.length > ALL_PREVIEW || groupsSearch.data?.nextOffset != null ? (
                  <Pressable style={styles.seeMore} onPress={() => { dismissKeyboard(); setTab('groups'); }}>
                    <Text style={styles.seeMoreLabel}>See more</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {events.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Events</Text>
                {events.slice(0, ALL_PREVIEW).map(renderEvent)}
                {events.length > ALL_PREVIEW || eventsSearch.data?.nextOffset != null ? (
                  <Pressable style={styles.seeMore} onPress={() => { dismissKeyboard(); setTab('events'); }}>
                    <Text style={styles.seeMoreLabel}>See more</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {polls.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Polls</Text>
                {polls.slice(0, ALL_PREVIEW).map(renderPoll)}
                {polls.length > ALL_PREVIEW || pollsSearch.data?.nextOffset != null ? (
                  <Pressable style={styles.seeMore} onPress={() => { dismissKeyboard(); setTab('polls'); }}>
                    <Text style={styles.seeMoreLabel}>See more</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {posts.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Posts</Text>
                {posts.slice(0, ALL_PREVIEW).map(renderPost)}
                {posts.length > ALL_PREVIEW || postsSearch.data?.nextOffset != null ? (
                  <Pressable style={styles.seeMore} onPress={() => { dismissKeyboard(); setTab('posts'); }}>
                    <Text style={styles.seeMoreLabel}>See more</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </>
        ) : (
          <>
            {tab === 'groups' ? groups.map(renderGroup) : null}
            {tab === 'events' ? events.map(renderEvent) : null}
            {tab === 'polls' ? polls.map(renderPoll) : null}
            {tab === 'posts' ? posts.map(renderPost) : null}
            {typedNext != null ? (
              <Pressable style={styles.seeMore} onPress={() => { dismissKeyboard(); setOffset(typedNext); }}>
                <Text style={styles.seeMoreLabel}>See more</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
      </View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.bg },
  body: { flex: 1 },
  searchWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    backgroundColor: Colors.surface,
    borderRadius: 22,
    paddingHorizontal: 14,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    color: Colors.text,
    fontFamily: Fonts.regular,
    fontSize: 16,
    paddingVertical: 10,
  },
  tabsScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  tabs: {
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 4,
  },
  tab: {
    paddingHorizontal: 12,
    paddingTop: 8,
    alignItems: 'center',
  },
  tabLabel: {
    color: Colors.textMuted,
    fontFamily: Fonts.medium,
    fontSize: 15,
  },
  tabLabelActive: {
    color: Colors.text,
    fontFamily: Fonts.bold,
  },
  tabUnderline: {
    marginTop: 8,
    height: 2,
    alignSelf: 'stretch',
    backgroundColor: Colors.text,
    borderRadius: 1,
  },
  tabUnderlineSpacer: {
    marginTop: 8,
    height: 2,
  },
  hint: {
    marginHorizontal: 20,
    marginTop: 12,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
    fontSize: 13,
  },
  listScroll: { flex: 1 },
  list: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32, gap: 8 },
  section: {
    gap: 8,
  },
  sectionTitle: {
    paddingHorizontal: 2,
    paddingBottom: 2,
    color: Colors.text,
    fontFamily: Fonts.bold,
    fontSize: 16,
  },
  homeCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  groupRow: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  groupNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    minHeight: 24,
    marginBottom: 6,
  },
  groupIconOuter: {
    width: 24,
    height: 24,
    borderRadius: groupAvatarBorderRadius(22) + 1,
    padding: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  groupIconInner: {
    width: 22,
    height: 22,
    borderRadius: groupAvatarBorderRadius(22),
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bg,
  },
  groupName: { flex: 1, minWidth: 0, fontSize: 15, fontFamily: Fonts.regular, color: Colors.text },
  groupDetails: { gap: 2 },
  groupMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  adminBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    flexShrink: 0,
  },
  adminBadgeText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.textSub },
  groupLocationRow: { alignItems: 'flex-start' },
  groupLocationIcon: { marginTop: 1 },
  groupLocationText: { flex: 1, minWidth: 0 },
  groupMeta: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular, flexShrink: 1 },
  postCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
    padding: 14,
    gap: 6,
  },
  postTitle: { fontSize: 16, fontFamily: Fonts.bold, color: Colors.text },
  postGroupRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  postGroupName: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: Fonts.medium, color: Colors.textMuted },
  postSnippet: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSub, lineHeight: 20 },
  seeMore: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  seeMoreLabel: {
    color: Colors.textSub,
    fontFamily: Fonts.medium,
    fontSize: 14,
  },
}));
