import { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { GroupsTopHeader } from '../GroupsTopHeader';
import { EventsTopHeader } from '../eventsScope/EventsTopHeader';
import { PollsTopHeader } from '../pollsScope/PollsTopHeader';
import { PostsTopHeader } from '../PostsTopHeader';
import { HomeSearchButton, HomeTopHeaderBar } from '../HomeTopHeaderBar';
import { GroupsPeopleGlyph } from '../TabScreenIcons';
import { NotificationBellButton } from '../NotificationBellButton';
import { GroupsBreadcrumbTrail } from '../GroupsBreadcrumbTrail';
import { NotificationsPanelModal } from '../NotificationsPanelModal';
import { CreateOrJoinButton } from '../CreateOrJoinButton';
import { HomeSubtabBar } from '../HomeSubtabBar';
import { openHomeSearch, scopedGroupHref } from '../../utils/scopedNav';
import { useGroupScopeHeaderSlot, useGroupScopeNav } from './GroupScopeNavContext';
import { useGroupSubpage } from './useGroupSubpage';
import { useGroupScopeBreadcrumbs } from './useGroupScopeBreadcrumbs';
import { getGroupColor, getDefaultGroupThemeFromName } from '../../utils/helpers';
import { createThemedStyles } from '../../constants/createThemedStyles';

type GroupScopeChromeProps = {
  /** When null, breadcrumbs show the All Groups list (no group scope). */
  groupId: string | null;
  onBack?: () => void;
};

/**
 * Single top bar + breadcrumb strip for the entire Groups tab.
 * Stack screens below must not render their own headers.
 */
export function GroupScopeChrome({ groupId, onBack }: GroupScopeChromeProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { userId: currentUserId } = useCurrentUserContext();
  const { optimisticSubpage } = useGroupScopeNav();
  const pathnameSubpage = useGroupSubpage(groupId ?? '');
  const subpage = groupId
    ? (optimisticSubpage ?? pathnameSubpage)
    : ({ kind: 'overview' as const });
  const onSwitchGroup = useCallback(
    (nextId: string) => {
      if (nextId === groupId) {
        if (subpage.kind !== 'overview') router.dismissTo(scopedGroupHref(pathname, nextId) as never);
        return;
      }
      router.push(scopedGroupHref(pathname, nextId) as never);
    },
    [groupId, pathname, router, subpage.kind]
  );

  const groupBreadcrumbs = useGroupScopeBreadcrumbs(groupId ?? '', onSwitchGroup, {
    enabled: !!groupId,
    pressCurrentGroup: subpage.kind !== 'overview',
  });

  const segments = groupId ? groupBreadcrumbs.segments : [];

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
  const { headerTrailing, headerTheme } = useGroupScopeHeaderSlot();
  const pageKind = !groupId
    ? 'groups'
    : subpage.kind === 'event'
      ? 'event'
      : subpage.kind === 'poll'
        ? 'poll'
        : subpage.kind === 'events'
          ? 'group-events'
          : subpage.kind === 'polls'
            ? 'group-polls'
            : subpage.kind === 'posts'
              ? 'group-posts'
              : 'group';
  const showDetailActions =
    pageKind === 'event' || pageKind === 'poll' || (pageKind === 'group' && subpage.kind === 'overview');
  const createAction =
    groupId && subpage.kind === 'events'
      ? { mode: 'event' as const, groupId }
      : groupId && subpage.kind === 'polls'
        ? { mode: 'poll' as const, groupId }
        : null;
  const groupHeaderTheme = useMemo(() => {
    if (!groupId) return null;
    const group = allGroupsForChrome.find((g) => g.id === groupId);
    const hex = groupColors[groupId] || getDefaultGroupThemeFromName(group?.name ?? 'Group');
    const p = getGroupColor(hex);
    return { backgroundColor: p.row, borderBottomColor: p.label };
  }, [groupId, groupColors, allGroupsForChrome]);
  const chromeTheme =
    pageKind === 'groups'
      ? null
      : pageKind === 'event' || pageKind === 'poll'
        ? headerTheme
        : groupHeaderTheme;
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
        {pageKind === 'event' ? (
          <EventsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            viewMode="list"
            onViewModeChange={() => undefined}
            trailingActions={showDetailActions ? headerTrailing : undefined}
            headerTheme={chromeTheme}
            showViewToggle={false}
            title="Event"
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
            viewMode="list"
            onViewModeChange={() => undefined}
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
        ) : pageKind === 'groups' ? (
          <HomeTopHeaderBar
            title="Groups"
            icon={<GroupsPeopleGlyph size={22} color={Colors.text} />}
            trailing={
              <>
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
        )}
        <HomeSubtabBar />
        {groupId ? <GroupsBreadcrumbTrail segments={segments} /> : null}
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
