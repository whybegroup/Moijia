import { useState, useMemo } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { NotificationsPanelModal } from './NotificationsPanelModal';
import { NotificationBellButton } from './NotificationBellButton';
import { HomeSubtabBar } from './HomeSubtabBar';
import { HomeSearchButton, HomeTopHeaderBar } from './HomeTopHeaderBar';
import { homeSearchHref } from '../utils/homeSubtabs';
import { createThemedStyles } from '../constants/createThemedStyles';

export function PostsChrome() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { userId: currentUserId } = useCurrentUserContext();

  const { data: allGroups = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);

  return (
    <>
      <View style={[styles.chrome, { paddingTop: insets.top }]}>
        <HomeTopHeaderBar
          title="Posts"
          icon={<Ionicons name="newspaper-outline" size={22} color={Colors.text} />}
          trailing={
            <>
              <HomeSearchButton onPress={() => router.push(homeSearchHref('posts'))} />
              <NotificationBellButton
                showNotifs={showNotifs}
                onPress={() => setShowNotifs(true)}
                unreadCount={unreadNotifCount}
              />
            </>
          }
        />
        <HomeSubtabBar />
      </View>
      <NotificationsPanelModal
        visible={showNotifs}
        onClose={() => setShowNotifs(false)}
        userId={currentUserId || ''}
        notifications={notifs}
        isLoading={notifsLoading}
        groups={allGroups.map((g) => ({ id: g.id, name: g.name }))}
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

