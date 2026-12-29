import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../../constants/theme';
import { SearchTopHeader } from '../../../components/SearchTopHeader';
import { NotificationBellButton } from '../../../components/NotificationBellButton';
import { NotificationsPanelModal } from '../../../components/NotificationsPanelModal';
import { createThemedStyles } from '../../../constants/createThemedStyles';
import { useTutorial } from '../../../contexts/TutorialContext';
import { useCurrentUserContext } from '../../../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../../hooks/api';
import { firstSearchParam } from '../../../utils/navigationReturn';
import {
  HOME_SUBTAB_HREF,
  homeSubtabFromSearchParam,
} from '../../../utils/homeSubtabs';

export default function SearchLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { visible: tutorialVisible } = useTutorial();
  const { userId: currentUserId } = useCurrentUserContext();
  const params = useLocalSearchParams<{ from?: string | string[] }>();
  const from = homeSubtabFromSearchParam(firstSearchParam(params.from)) ?? 'groups';
  const { data: allGroups = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);
  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);

  return (
    <View style={styles.root}>
      <View style={[styles.chrome, { paddingTop: insets.top }]}>
        <SearchTopHeader
          onBack={() => router.dismissTo(HOME_SUBTAB_HREF[from])}
          trailing={
            <NotificationBellButton
              showNotifs={showNotifs}
              onPress={() => setShowNotifs((p) => !p)}
              unreadCount={unreadNotifCount}
            />
          }
        />
      </View>
      <View style={styles.stack}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: tutorialVisible ? 'none' : 'slide_from_right',
            contentStyle: { flex: 1, backgroundColor: Colors.bg },
          }}
        />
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
    </View>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.bg },
  chrome: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: Colors.bg,
  },
  stack: { flex: 1, minHeight: 0 },
}));
