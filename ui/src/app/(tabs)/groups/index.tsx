import {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { Gesture, type PanGesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';
import { runOnJS } from 'react-native-reanimated';
import {
  NestedReorderableList,
  ScrollViewContainer,
  reorderItems,
  useIsActive,
  useReorderableDrag,
  type ReorderableListRenderItem,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { Colors, Fonts, Radius, Shadows } from '../../../constants/theme';
import { getGroupColor, getDefaultGroupThemeFromName, groupAvatarBorderRadius } from '../../../utils/helpers';
import { useEvents, useAllGroupMemberColors, useOwnedGroupQuota, useUpdateGroupOrder, useFavoriteGroups } from '../../../hooks/api';
import { useCurrentUserContext } from '../../../contexts/CurrentUserContext';
import { GroupAvatar } from '../../../components/GroupAvatar';
import { useListGroups } from '../../../hooks/useListGroups';
import { usePullToRefresh } from '../../../hooks/usePullToRefresh';
import type { GroupScoped } from '@moijia/client';
import { DowngradeNotice } from '../../../components/DowngradeNotice';
import { ListAdCard } from '../../../components/ListAdCard';
import { useAdsEnabled } from '../../../hooks/useAdsEnabled';
import { formatPlanDate } from '../../../utils/groupPlanPeriod';
import { createThemedStyles } from '../../../constants/createThemedStyles';

type ActiveGroupRowProps = {
  group: GroupScoped;
  groupColors: Record<string, string>;
  events: Array<{ groupId: string; start: string }>;
  now: Date;
  upcomingWeekEnd: Date;
  currentUserId: string | undefined;
  onOpenGroup: (groupId: string) => void;
  isFavorite: boolean;
  onToggleFavorite: (groupId: string) => void;
  warningNote?: string;
};

function GroupCard({
  group: g,
  groupColors,
  events,
  now,
  upcomingWeekEnd,
  currentUserId,
  onOpenGroup,
  isFavorite,
  onToggleFavorite,
  onLongPress,
  isActive = false,
  showHandle,
  warningNote,
}: ActiveGroupRowProps & {
  onLongPress?: () => void;
  isActive?: boolean;
  showHandle: boolean;
}) {
  const userColorHex = groupColors[g.id] || getDefaultGroupThemeFromName(g.name);
  const p = getGroupColor(userColorHex);
  const announcementTrim = (g.announcement ?? '').trim();
  const evCount = events.filter((e) => {
    const start = new Date(e.start);
    return e.groupId === g.id && start >= now && start <= upcomingWeekEnd;
  }).length;

  return (
    <View style={[styles.groupItemCard, isActive && styles.groupItemCardDragging, isActive && Shadows.sm]}>
      <View style={styles.row}>
        <Pressable
          onPress={isActive ? undefined : () => onOpenGroup(g.id)}
          onLongPress={isActive ? undefined : onLongPress}
          delayLongPress={120}
          style={styles.rowPress}
          accessibilityRole="button"
          accessibilityLabel={g.name}
          accessibilityHint={showHandle ? 'Hold and drag to reorder' : undefined}
        >
          {showHandle ? (
            <View style={styles.dragHandle} pointerEvents="none">
              <Ionicons name="reorder-three" size={22} color={Colors.textMuted} />
            </View>
          ) : (
            <View style={styles.dragHandleSpacer} />
          )}
          <View style={styles.rowBody}>
            <View style={[styles.groupIconOuter, { backgroundColor: p.cal }]}>
              <View style={styles.groupIconInner}>
                <GroupAvatar seed={g.avatarSeed} thumbnail={g.thumbnail} name={g.name} size={44} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.groupName}>{g.name}</Text>
              <Text style={styles.groupMeta}>
                {g.memberCount} members
                {evCount > 0 ? ` · ${evCount} upcoming events` : ''}
              </Text>
              {announcementTrim ? (
                <View style={styles.groupAnnouncementRow}>
                  <Ionicons name="megaphone-outline" size={14} color={Colors.maybe} style={{ flexShrink: 0 }} />
                  <Text style={styles.groupAnnouncementText} numberOfLines={1} ellipsizeMode="tail">
                    {announcementTrim}
                  </Text>
                </View>
              ) : null}
              {warningNote ? <Text style={styles.warningNote}>{warningNote}</Text> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {g.membershipStatus === 'pending' && (
                <View style={[styles.adminBadge, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
                  <Text style={[styles.adminBadgeText, { color: '#B45309' }]}>Pending</Text>
                </View>
              )}
              {g.ownerId === currentUserId && (
                <View style={[styles.adminBadge, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
                  <Text style={[styles.adminBadgeText, { color: '#854D0E' }]}>Owner</Text>
                </View>
              )}
              {g.membershipStatus === 'admin' && g.ownerId !== currentUserId && (
                <View style={styles.adminBadge}>
                  <Text style={styles.adminBadgeText}>Admin</Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>
        <Pressable
          onPress={isActive ? undefined : () => onToggleFavorite(g.id)}
          hitSlop={6}
          style={styles.favoriteButton}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? `Remove ${g.name} from favorites` : `Add ${g.name} to favorites`}
          accessibilityState={{ selected: isFavorite }}
        >
          <Ionicons
            name={isFavorite ? 'star' : 'star-outline'}
            size={20}
            color={isFavorite ? '#EAB308' : Colors.textMuted}
          />
        </Pressable>
      </View>
    </View>
  );
}

function deletionWarning(group: GroupScoped): string | undefined {
  if (!group.deletionScheduledAt) return undefined;
  const date = formatPlanDate(group.deletionScheduledAt);
  return date ? `Will be deleted ${date}` : 'Will be deleted';
}

function ActiveGroupRow(props: ActiveGroupRowProps) {
  const drag = useReorderableDrag();
  const isActive = useIsActive();
  return <GroupCard {...props} onLongPress={drag} isActive={isActive} showHandle />;
}

function GroupItemGap() {
  return <View style={styles.groupItemGap} />;
}

function SectionHeader({
  title,
  count,
  spaced,
  tone,
}: {
  title: string;
  count: string;
  spaced?: boolean;
  tone?: 'keep' | 'delete';
}) {
  return (
    <View style={[styles.sectionHeader, spaced && styles.sectionHeaderSpaced]}>
      <Text
        style={[
          styles.sectionLabel,
          tone === 'keep' && styles.sectionLabelKeep,
          tone === 'delete' && styles.sectionLabelDelete,
        ]}
      >
        {title} ({count})
      </Text>
    </View>
  );
}

function GroupSectionList({
  title,
  count,
  empty,
  spaced,
  tone,
  hideHeader,
  pinnedSplit,
  data,
  panGesture,
  renderItem,
  onReorder,
  onDragStart,
  onDragEnd,
  dragLocked,
}: {
  title: string;
  count: string;
  empty: string;
  spaced?: boolean;
  tone?: 'keep' | 'delete';
  hideHeader?: boolean;
  /** Header drawn between items. It stays put while rows are dragged. */
  pinnedSplit?: { at: number; title: string; count: string; tone?: 'keep' | 'delete' };
  data: GroupScoped[];
  panGesture: PanGesture;
  renderItem: ReorderableListRenderItem<GroupScoped>;
  onReorder: (event: ReorderableListReorderEvent) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  dragLocked: boolean;
}) {
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  const [splitHeight, setSplitHeight] = useState(0);
  const [splitTop, setSplitTop] = useState<number | null>(null);
  const wrapperRef = useRef<View>(null);
  const spacerRef = useRef<View>(null);
  const dragLockedRef = useRef(dragLocked);
  dragLockedRef.current = dragLocked;
  const header = useMemo(
    () => (hideHeader ? null : <SectionHeader title={title} count={count} spaced={spaced} tone={tone} />),
    [hideHeader, title, count, spaced, tone]
  );
  const emptyNode = useMemo(() => <Text style={styles.sectionEmpty}>{empty}</Text>, [empty]);
  const measureSplit = useCallback(() => {
    const spacer = spacerRef.current;
    const wrapper = wrapperRef.current;
    if (!spacer || !wrapper || dragLockedRef.current) return;
    const apply = (y: number) => {
      setSplitTop((prev) => (prev != null && Math.abs(prev - y) < 1 ? prev : y));
    };
    spacer.measureLayout(
      wrapper,
      (_x, y) => apply(y),
      () => {
        spacer.measureInWindow((_sx, sy) => {
          wrapper.measureInWindow((_wx, wy) => apply(sy - wy));
        });
      }
    );
  }, []);
  useEffect(() => {
    if (dragLocked || !pinnedSplit) return;
    const id = requestAnimationFrame(measureSplit);
    return () => cancelAnimationFrame(id);
  }, [dragLocked, measureSplit, pinnedSplit, splitHeight, data]);
  const renderItemWithSplit = useCallback<ReorderableListRenderItem<GroupScoped>>(
    (info) => {
      const row = renderItem(info);
      if (!pinnedSplit || info.index !== pinnedSplit.at) return row;
      return (
        <View>
          <View
            ref={spacerRef}
            collapsable={false}
            style={{ height: splitHeight }}
            onLayout={measureSplit}
          />
          {row}
        </View>
      );
    },
    [measureSplit, pinnedSplit, renderItem, splitHeight]
  );

  return (
    <View ref={wrapperRef} collapsable={false} style={styles.splitWrap}>
      {pinnedSplit ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.splitMeasure}
          onLayout={(e) => {
            const height = e.nativeEvent.layout.height;
            setSplitHeight((prev) => (Math.abs(prev - height) < 1 ? prev : height));
          }}
        >
          <SectionHeader
            title={pinnedSplit.title}
            count={pinnedSplit.count}
            tone={pinnedSplit.tone}
            spaced
          />
        </View>
      ) : null}
      <NestedReorderableList
        data={data}
        keyExtractor={(g) => g.id}
        renderItem={pinnedSplit ? renderItemWithSplit : renderItem}
        onReorder={onReorder}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        shouldUpdateActiveItem
        panGesture={panGesture}
        cellAnimations={{ opacity: 1, transform: [] }}
        scrollEnabled={false}
        ListHeaderComponent={hideHeader ? undefined : header}
        ListEmptyComponent={data.length === 0 ? emptyNode : null}
        ItemSeparatorComponent={GroupItemGap}
        initialNumToRender={Math.max(data.length, 1)}
        onContentSizeChange={(_width, height) => {
          if (dragLocked || height < 1) return;
          setContentHeight((prev) => (prev != null && Math.abs(prev - height) < 1 ? prev : height));
        }}
        style={contentHeight != null ? { height: contentHeight, flexGrow: 0 } : { flexGrow: 0 }}
      />
      {pinnedSplit && splitTop != null ? (
        <View pointerEvents="none" style={[styles.splitHeader, { top: splitTop }]}>
          <SectionHeader
            title={pinnedSplit.title}
            count={pinnedSplit.count}
            tone={pinnedSplit.tone}
            spaced
          />
        </View>
      ) : null}
    </View>
  );
}

export default function GroupsScreen() {
  const router = useRouter();
  const { userId: currentUserId } = useCurrentUserContext();
  const adsEnabled = useAdsEnabled();
  const [isDragging, setIsDragging] = useState(false);

  const { listGroups, refetch: refetchGroups } = useListGroups(currentUserId ?? '', false);
  const { data: quota, refetch: refetchQuota } = useOwnedGroupQuota(currentUserId ?? '');
  const updateGroupOrder = useUpdateGroupOrder(currentUserId ?? '');
  const myPanGesture = useMemo(() => Gesture.Pan().activateAfterLongPress(520), []);
  const otherPanGesture = useMemo(() => Gesture.Pan().activateAfterLongPress(520), []);
  const favoritePanGesture = useMemo(() => Gesture.Pan().activateAfterLongPress(520), []);
  const { favoriteGroupIds, toggleFavorite, refetch: refetchFavorites } = useFavoriteGroups(
    currentUserId ?? ''
  );
  const favoriteIds = useMemo(() => new Set(favoriteGroupIds), [favoriteGroupIds]);
  const { data: events = [], refetch: refetchEvents } = useEvents({
    userId: currentUserId ?? '',
    groupId: undefined,
  });
  const { data: groupColors = {}, refetch: refetchGroupColors } = useAllGroupMemberColors(
    currentUserId || ''
  );
  const { refreshControl } = usePullToRefresh(
    [refetchGroups, refetchEvents, refetchGroupColors, refetchQuota, refetchFavorites],
    { enabled: !isDragging }
  );

  const activeGroups = useMemo(() => listGroups.filter((g) => !g.deletedAt), [listGroups]);
  const [orderedActiveGroups, setOrderedActiveGroups] = useState<GroupScoped[]>([]);

  useEffect(() => {
    if (isDragging) return;
    setOrderedActiveGroups(activeGroups);
  }, [activeGroups, isDragging]);

  const handleDragStart = useCallback(() => {
    'worklet';
    runOnJS(setIsDragging)(true);
  }, []);

  const handleDragEnd = useCallback(() => {
    'worklet';
    runOnJS(setIsDragging)(false);
  }, []);

  const downgradePending = quota?.downgradePending === true;
  const keepCount = quota?.ownershipKeepCount ?? null;
  const choosingKeepers = quota?.choosingKeepers === true && keepCount != null;
  const downgradeWhen = quota?.plannedDowngradeAt ?? null;

  // While choosing which owned groups to keep, they all stay in the Kept / Will be deleted split.
  const { myGroups, favoriteGroups, otherGroups } = useMemo(() => {
    const mine: GroupScoped[] = [];
    const favorites: GroupScoped[] = [];
    const rest: GroupScoped[] = [];
    for (const g of orderedActiveGroups) {
      if (choosingKeepers && g.ownerId === currentUserId) mine.push(g);
      else if (favoriteIds.has(g.id)) favorites.push(g);
      else rest.push(g);
    }
    return { myGroups: mine, favoriteGroups: favorites, otherGroups: rest };
  }, [orderedActiveGroups, choosingKeepers, currentUserId, favoriteIds]);
  const keptGroups = choosingKeepers ? myGroups.slice(0, keepCount) : [];
  const removedGroups = choosingKeepers ? myGroups.slice(keepCount) : [];

  /** Reorders one section within the slots it already holds in the overall order. */
  const handleReorder = useCallback(
    (section: GroupScoped[], { from, to }: ReorderableListReorderEvent) => {
      if (from === to || section.length < 2) return;
      const reordered = reorderItems(section, from, to);
      const sectionIds = new Set(section.map((g) => g.id));
      let index = 0;
      const data = orderedActiveGroups.map((g) => (sectionIds.has(g.id) ? reordered[index++] : g));
      setOrderedActiveGroups(data);
      if (currentUserId && data.length >= 2) {
        updateGroupOrder.mutate(data.map((g) => g.id));
      }
    },
    [currentUserId, orderedActiveGroups, updateGroupOrder]
  );

  const now = new Date();
  const upcomingWeekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const openGroup = useCallback(
    (groupId: string) => {
      router.push(`/(tabs)/groups/${groupId}` as import('expo-router').Href);
    },
    [router]
  );

  const rowProps = {
    groupColors,
    events,
    now,
    upcomingWeekEnd,
    currentUserId,
    onOpenGroup: openGroup,
  };

  const renderActiveGroupRow = useCallback<ReorderableListRenderItem<GroupScoped>>(
    ({ item: g }) => (
      <ActiveGroupRow
        group={g}
        {...rowProps}
        isFavorite={favoriteIds.has(g.id)}
        onToggleFavorite={toggleFavorite}
        warningNote={g.ownerId === currentUserId ? undefined : deletionWarning(g)}
      />
    ),
    [rowProps, favoriteIds, toggleFavorite, currentUserId]
  );

  return (
    <View style={styles.page}>
      {listGroups.length === 0 ? (
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.myEmpty}
          refreshControl={refreshControl}
        >
          <Ionicons name="people-outline" size={48} color={Colors.textMuted} style={styles.emptyGlyph} />
          <Text style={styles.emptyTitle}>No groups yet</Text>
          <Text style={styles.emptyDesc}>Create a group or join with an invite code.</Text>
        </ScrollView>
      ) : (
        <ScrollViewContainer
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}
          refreshControl={refreshControl}
        >
          {adsEnabled ? (
            <View style={styles.listAd}>
              <ListAdCard />
            </View>
          ) : null}
          {downgradePending ? (
            <DowngradeNotice
              choosing={choosingKeepers}
              when={downgradeWhen}
              graceStarted={quota?.graceStarted === true}
            />
          ) : null}
          {choosingKeepers ? (
            <GroupSectionList
              title="Kept"
              count={String(keptGroups.length)}
              tone="keep"
              empty="The top two groups you own stay here."
              pinnedSplit={{
                at: keepCount,
                title: 'Will be deleted',
                count: String(removedGroups.length),
                tone: 'delete',
              }}
              data={myGroups}
              panGesture={myPanGesture}
              renderItem={renderActiveGroupRow}
              onReorder={(event) => handleReorder(myGroups, event)}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              dragLocked={isDragging}
            />
          ) : null}
          {favoriteGroups.length > 0 ? (
            <GroupSectionList
              title="Favorite Groups"
              count={String(favoriteGroups.length)}
              empty=""
              spaced={choosingKeepers}
              data={favoriteGroups}
              panGesture={favoritePanGesture}
              renderItem={renderActiveGroupRow}
              onReorder={(event) => handleReorder(favoriteGroups, event)}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              dragLocked={isDragging}
            />
          ) : null}
          {otherGroups.length > 0 ? (
            <GroupSectionList
              title="All Groups"
              count={String(otherGroups.length)}
              empty=""
              spaced={choosingKeepers || favoriteGroups.length > 0}
              data={otherGroups}
              panGesture={otherPanGesture}
              renderItem={renderActiveGroupRow}
              onReorder={(event) => handleReorder(otherGroups, event)}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              dragLocked={isDragging}
            />
          ) : null}
          <View style={styles.listBottomPad} />
        </ScrollViewContainer>
      )}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
  listContainer: { flex: 1 },
  listContent: { paddingHorizontal: 16, flexGrow: 1 },
  listAd: { marginTop: 8 },
  listBottomPad: { height: 100 },
  groupItemCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  groupItemCardDragging: {
    borderColor: Colors.textMuted,
  },
  groupItemGap: { height: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 },
  rowPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingLeft: 8,
  },
  favoriteButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  dragHandle: { paddingHorizontal: 6, justifyContent: 'center', alignItems: 'center' },
  dragHandleSpacer: { width: 34 },
  groupIconOuter: {
    width: 46,
    height: 46,
    borderRadius: groupAvatarBorderRadius(44) + 1,
    padding: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  groupIconInner: {
    width: 44,
    height: 44,
    borderRadius: groupAvatarBorderRadius(44),
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bg,
  },
  groupName: { fontSize: 15, fontFamily: Fonts.regular, color: Colors.text, marginBottom: 2 },
  groupMeta: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular },
  groupAnnouncementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    minWidth: 0,
  },
  groupAnnouncementText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: Colors.maybe,
    lineHeight: 18,
  },
  adminBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  adminBadgeText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.textSub },
  splitWrap: { position: 'relative' },
  splitMeasure: { position: 'absolute', opacity: 0, zIndex: -1, left: 0, right: 0 },
  splitHeader: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 5,
    backgroundColor: Colors.bg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  sectionHeaderSpaced: { marginTop: 18 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sectionLabelKeep: { color: Colors.going },
  sectionLabelDelete: { color: Colors.notGoing },
  warningNote: { marginTop: 4, fontSize: 12, fontFamily: Fonts.medium, color: Colors.notGoing },
  sectionEmpty: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    marginBottom: 8,
  },
  myEmpty: { alignItems: 'center', paddingTop: 24, paddingHorizontal: 24, paddingBottom: 8 },
  emptyGlyph: { marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.text, marginBottom: 6 },
  emptyDesc: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
}));
