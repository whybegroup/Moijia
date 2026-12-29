import { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { PollsTopHeader } from './PollsTopHeader';
import { GroupsBreadcrumbTrail } from '../GroupsBreadcrumbTrail';
import { NotificationsPanelModal } from '../NotificationsPanelModal';
import { HomeSubtabBar } from '../HomeSubtabBar';
import { usePollScopeBreadcrumbs } from './usePollScopeBreadcrumbs';
import { usePollScopeHeaderSlot } from './PollScopeNavContext';
import { createThemedStyles } from '../../constants/createThemedStyles';

type PollScopeChromeProps = {
  pollId: string | null;
};

/**
 * Single top bar + breadcrumb strip for the entire Polls tab.
 * Stack screens below must not render their own headers.
 */
export function PollScopeChrome({ pollId }: PollScopeChromeProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { userId: currentUserId } = useCurrentUserContext();
  const onSelectGroup = useCallback(
    (groupId: string) => {
      router.replace(`/(tabs)/groups/${groupId}` as never);
    },
    [router]
  );
  const { segments } = usePollScopeBreadcrumbs(pollId, onSelectGroup);

  const { data: allGroupsForChrome = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);
  const { headerTrailing, headerTheme } = usePollScopeHeaderSlot();
  const showDetailActions = !!pollId;

  return (
    <>
      <View
        collapsable={false}
        style={[
          styles.chrome,
          { paddingTop: insets.top },
          {
            backgroundColor:
              showDetailActions && headerTheme ? headerTheme.backgroundColor : Colors.bg,
          },
        ]}
      >
        <PollsTopHeader
          showNotifs={showNotifs}
          onToggleNotifs={() => setShowNotifs((p) => !p)}
          unreadCount={unreadNotifCount}
          trailingActions={showDetailActions ? headerTrailing : undefined}
          headerTheme={showDetailActions ? headerTheme : undefined}
          title={pollId ? 'Poll' : 'Polls'}
        />
        <HomeSubtabBar />
        {pollId ? <GroupsBreadcrumbTrail segments={segments} /> : null}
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
