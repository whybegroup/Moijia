import { useState, useMemo } from 'react';
import { View, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Layout } from '../constants/theme';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { NotificationsPanelModal } from './NotificationsPanelModal';
import { NotificationBellButton } from './NotificationBellButton';
import { HomeSubtabBar } from './HomeSubtabBar';
import { createThemedStyles } from '../constants/createThemedStyles';

export function PostsChrome() {
  const insets = useSafeAreaInsets();
  const { userId: currentUserId } = useCurrentUserContext();

  const { data: allGroups = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);

  return (
    <>
      <View style={[styles.chrome, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <Ionicons name="newspaper-outline" size={22} color={Colors.text} />
            <Text style={styles.title} numberOfLines={1}>
              Posts
            </Text>
          </View>
          <View style={styles.headerActions}>
            <NotificationBellButton
              showNotifs={showNotifs}
              onPress={() => setShowNotifs(true)}
              unreadCount={unreadNotifCount}
            />
          </View>
        </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: Layout.tabHeaderMinHeight,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 18,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
}));
