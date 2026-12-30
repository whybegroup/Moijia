import { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { EventsTopHeader, EventsViewToggle } from './EventsTopHeader';
import { GroupsTopHeader } from '../GroupsTopHeader';
import { PollsTopHeader } from '../pollsScope/PollsTopHeader';
import { PostsTopHeader } from '../PostsTopHeader';
import { HomeSearchButton, HomeTopHeaderBar } from '../HomeTopHeaderBar';
import { EventsCalendarGlyph } from '../TabScreenIcons';
import { NotificationBellButton } from '../NotificationBellButton';
import { GroupsBreadcrumbTrail } from '../GroupsBreadcrumbTrail';
import { NotificationsPanelModal } from '../NotificationsPanelModal';
import { CreateOrJoinButton } from '../CreateOrJoinButton';
import { HomeSubtabBar } from '../HomeSubtabBar';
import { openHomeSearch, scopedGroupHref } from '../../utils/scopedNav';
import { useEventScopeBreadcrumbs } from './useEventScopeBreadcrumbs';
import { useEventScopeHeaderSlot, useEventScopeNav } from './EventScopeNavContext';
import type { EventSubpage } from './useEventSubpage';
import { createThemedStyles } from '../../constants/createThemedStyles';

type EventScopeChromeProps = {
  subpage: EventSubpage;
  fromEventId?: string;
  onBack?: () => void;
};

/**
 * Single top bar + breadcrumb strip for the entire Events tab.
 * Stack screens below must not render their own headers.
 */
export function EventScopeChrome({ subpage, fromEventId, onBack }: EventScopeChromeProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { userId: currentUserId } = useCurrentUserContext();
  const { viewMode, setViewMode } = useEventScopeNav();
  const { headerTrailing, headerTheme } = useEventScopeHeaderSlot();
  const onSelectGroup = useCallback(
    (groupId: string) => {
      router.push(scopedGroupHref(pathname, groupId) as never);
    },
    [pathname, router]
  );
  const { segments } = useEventScopeBreadcrumbs(
    subpage,
    fromEventId,
    undefined,
    onSelectGroup
  );

  const { data: allGroupsForChrome = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);
  const eventEligibleGroupCount = useMemo(
    () =>
      allGroupsForChrome.filter(
        (g) => !g.deletedAt && (g.membershipStatus === 'member' || g.membershipStatus === 'admin')
      ).length,
    [allGroupsForChrome]
  );
  const pageKind =
    subpage.kind === 'all-events'
      ? 'events'
      : subpage.kind === 'event-detail' || subpage.kind === 'group-event-detail'
        ? 'event'
        : subpage.kind === 'group-poll-detail'
          ? 'poll'
          : subpage.kind === 'group-events'
            ? 'group-events'
            : subpage.kind === 'group-polls'
              ? 'group-polls'
              : subpage.kind === 'group-forum'
                ? 'group-posts'
                : 'group';
  const showDetailActions =
    pageKind === 'event' || pageKind === 'poll' || subpage.kind === 'group-overview';
  const createAction =
    subpage.kind === 'group-events'
      ? { mode: 'event' as const, groupId: subpage.groupId }
      : subpage.kind === 'group-polls'
        ? { mode: 'poll' as const, groupId: subpage.groupId }
        : null;
  const chromeTheme = showDetailActions ? headerTheme : null;
  const headerCreateAction = createAction ? (
    <CreateOrJoinButton
      userId={currentUserId ?? undefined}
      eventEligibleGroupCount={eventEligibleGroupCount}
      mode={createAction.mode}
      groupId={createAction.groupId}
      variant="header"
    />
  ) : undefined;

  return (
    <>
      <View
        collapsable={false}
        style={[
          styles.chrome,
          { paddingTop: insets.top },
          {
            backgroundColor: chromeTheme?.backgroundColor ?? Colors.bg,
          },
        ]}
      >
        {pageKind === 'group' ? (
          <GroupsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            trailingActions={showDetailActions ? headerTrailing : undefined}
            createAction={headerCreateAction}
            headerTheme={chromeTheme}
            title="Group"
            onBack={onBack}
          />
        ) : pageKind === 'poll' ? (
          <PollsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            trailingActions={showDetailActions ? headerTrailing : undefined}
            headerTheme={chromeTheme}
            title="Poll"
            onBack={onBack}
          />
        ) : pageKind === 'group-events' ? (
          <EventsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            createAction={headerCreateAction}
            headerTheme={chromeTheme}
            showViewToggle={false}
            title="Group Events"
            onBack={onBack}
          />
        ) : pageKind === 'group-polls' ? (
          <PollsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            createAction={headerCreateAction}
            headerTheme={chromeTheme}
            title="Group Polls"
            onBack={onBack}
          />
        ) : pageKind === 'group-posts' ? (
          <PostsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            headerTheme={chromeTheme}
            title="Group Posts"
            onBack={onBack}
          />
        ) : pageKind === 'events' ? (
          <HomeTopHeaderBar
            title="Events"
            icon={<EventsCalendarGlyph size={22} color={Colors.text} />}
            trailing={
              <>
                <EventsViewToggle viewMode={viewMode} onViewModeChange={setViewMode} />
                <HomeSearchButton onPress={() => openHomeSearch(router)} />
                <NotificationBellButton
                  showNotifs={showNotifs}
                  onPress={() => setShowNotifs((p) => !p)}
                  unreadCount={unreadNotifCount}
                />
              </>
            }
          />
        ) : (
          <EventsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            trailingActions={showDetailActions ? headerTrailing : undefined}
            headerTheme={chromeTheme}
            showViewToggle={false}
            title="Event"
            onBack={onBack}
          />
        )}
        <HomeSubtabBar />
        {subpage.kind !== 'all-events' ? <GroupsBreadcrumbTrail segments={segments} /> : null}
      </View>
      <NotificationsPanelModal
        visible={showNotifs}
        onClose={() => setShowNotifs(false)}
        userId={currentUserId || ''}
        notifications={notifs}
        isLoading={notifsLoading}
        groups={allGroupsForChrome.map((g) => ({ id: g.id, name: g.name }))}
        groupColors={groupColors}
      />
    </>
  );
}

const styles = createThemedStyles(() => ({
  chrome: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: Colors.bg,
  },
}));
