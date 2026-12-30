import { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../hooks/api';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { PollsTopHeader } from './PollsTopHeader';
import { GroupsBreadcrumbTrail } from '../GroupsBreadcrumbTrail';
import { NotificationsPanelModal } from '../NotificationsPanelModal';
import { NotificationBellButton } from '../NotificationBellButton';
import { HomeSubtabBar } from '../HomeSubtabBar';
import { openHomeSearch, scopedGroupHref } from '../../utils/scopedNav';
import { HomeSearchButton, HomeTopHeaderBar } from '../HomeTopHeaderBar';
import { Ionicons } from '@expo/vector-icons';
import { usePollScopeBreadcrumbs } from './usePollScopeBreadcrumbs';
import { usePollScopeHeaderSlot } from './PollScopeNavContext';
import { createThemedStyles } from '../../constants/createThemedStyles';

type PollScopeChromeProps = {
  pollId: string | null;
  onBack?: () => void;
};

/**
 * Single top bar + breadcrumb strip for the entire Polls tab.
 * Stack screens below must not render their own headers.
 */
export function PollScopeChrome({ pollId, onBack }: PollScopeChromeProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { userId: currentUserId } = useCurrentUserContext();
  const onSelectGroup = useCallback(
    (groupId: string) => {
      router.push(scopedGroupHref(pathname, groupId) as never);
    },
    [pathname, router]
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
        {pollId ? (
          <PollsTopHeader
            showNotifs={showNotifs}
            onToggleNotifs={() => setShowNotifs((p) => !p)}
            unreadCount={unreadNotifCount}
            trailingActions={showDetailActions ? headerTrailing : undefined}
            headerTheme={showDetailActions ? headerTheme : undefined}
            title="Poll"
            onBack={onBack}
          />
        ) : (
          <HomeTopHeaderBar
            title="Polls"
            icon={<Ionicons name="bar-chart-outline" size={22} color={Colors.text} />}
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
        )}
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
