import { useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { usePathname, useLocalSearchParams } from 'expo-router';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../constants/theme';
import {
  useGroup,
  useAllGroupMemberColors,
  useEvents,
} from '../hooks/api';
import { type EventDetailed } from '@moijia/client';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { ListView } from './ListView';
import { EventsListFiltersPanel } from './EventsListFiltersPanel';
import { useEventListFilterState } from '../hooks/useEventListFilterState';
import { filterEventsForList } from '../utils/eventListFilters';
import { withReturnTo } from '../utils/navigationReturn';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { parseFromEventId, buildGroupEventDetailUrl } from '../utils/breadcrumbUrl';
import { scopedGroupHref } from '../utils/scopedNav';
import { useMissingGroupRedirect } from '../hooks/useMissingResourceAlert';
import { createThemedStyles } from '../constants/createThemedStyles';

export type GroupEventsViewProps = {
  groupId: string;
};

export function GroupEventsView({ groupId }: GroupEventsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useLocalSearchParams<{ fromEventId?: string | string[] }>();
  const { userId: currentUserId } = useCurrentUserContext();
  const filterState = useEventListFilterState();
  
  // Detect if we're in Events tab context
  const isInEventsTab = pathname.includes('/events/group') || pathname.startsWith('/(tabs)/events') || pathname.startsWith('/events');
  
  // Get fromEventId to preserve across navigation
  const fromEventId = parseFromEventId(searchParams);

  const { data: group, isError, error: groupError, refetch: refetchGroup } = useGroup(groupId, currentUserId ?? '');
  const { data: groupColors = {}, refetch: refetchGroupColors } = useAllGroupMemberColors(
    currentUserId || ''
  );

  const fetchGroupEvents =
    !!currentUserId &&
    !!group &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin');

  const { data: groupEvents = [], isLoading: groupEventsLoading, refetch: refetchGroupEvents } =
    useEvents({
      userId: currentUserId ?? '',
      groupId,
      enabled: fetchGroupEvents,
    });
  const refreshData = useCallback(async () => {
    await Promise.all([refetchGroup(), refetchGroupColors(), refetchGroupEvents()]);
  }, [refetchGroup, refetchGroupColors, refetchGroupEvents]);
  const { refreshControl } = usePullToRefresh(refreshData);

  const filteredEvents = useMemo(() => {
    return filterEventsForList(groupEvents, filterState.filters, currentUserId ?? undefined);
  }, [groupEvents, filterState.filters, currentUserId]);

  const hasFilters = !!(
    filterState.filterRsvp.length ||
    filterState.filterNeeds ||
    filterState.startMode !== 'now' ||
    filterState.endMode !== 'allTime'
  );

  useMissingGroupRedirect(groupId, isError, groupError, group?.membershipStatus, '/(tabs)/groups');

  useEffect(() => {
    if (group?.membershipStatus === 'pending') {
      router.replace(scopedGroupHref(pathname, groupId));
    }
  }, [group?.membershipStatus, groupId, pathname, router]);

  if (!group) {
    return null;
  }

  if (!fetchGroupEvents) {
    return <View style={styles.page} />;
  }

  return (
    <View style={styles.page}>
      <EventsListFiltersPanel {...filterState} filtersActive={hasFilters}>
        {({ toggle, expanded }) => (
          <View style={styles.content}>
            {groupEventsLoading && filteredEvents.length === 0 ? (
              <>
                <View style={styles.listToolbarRow}>
                  <View style={styles.toolbarEnd}>{toggle}</View>
                </View>
                {expanded}
                <ScrollView
                  style={styles.list}
                  contentContainerStyle={styles.emptyWrap}
                  refreshControl={refreshControl}
                >
                  <ActivityIndicator color={Colors.textSub} />
                </ScrollView>
              </>
            ) : filteredEvents.length === 0 ? (
              <>
                <View style={styles.listToolbarRow}>
                  <View style={styles.toolbarEnd}>{toggle}</View>
                </View>
                {expanded}
                <ScrollView
                  style={styles.list}
                  contentContainerStyle={styles.emptyWrap}
                  refreshControl={refreshControl}
                >
                  <Ionicons name="calendar-outline" size={56} color={Colors.textMuted} style={styles.emptyGlyph} />
                  <Text style={styles.emptyTitle}>No events</Text>
                  <Text style={styles.emptyDesc}>
                    Create an event to get started or try adjusting your filters
                  </Text>
                </ScrollView>
              </>
            ) : (
              <ListView
                listContainerStyle={styles.list}
                events={filteredEvents}
                groups={[group]}
                groupColors={groupColors}
                refreshControl={refreshControl}
                toolbarEnd={toggle}
                belowToolbar={expanded}
                onSelect={(ev: EventDetailed) => {
                  router.push(buildGroupEventDetailUrl(groupId, ev.id, { isInEventsTab, fromEventId, pathname }));
                }}
                onSelectGroup={(gid) => {
                  router.push(withReturnTo(String(scopedGroupHref(pathname, gid)), pathname));
                }}
                showGroup={false}
              />
            )}
          </View>
        )}
      </EventsListFiltersPanel>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
  content: { flex: 1, paddingTop: 4, minHeight: 0 },
  list: { flex: 1 },
  listToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 6,
  },
  toolbarEnd: { marginLeft: 'auto' },
  emptyWrap: { flex: 1, paddingTop: 48, paddingHorizontal: 20, alignItems: 'center' },
  emptyGlyph: { marginBottom: 16 },
  emptyTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: Colors.text,
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
}));
