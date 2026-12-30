import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { usePathname } from 'expo-router';
import { scopedGroupHref } from '../utils/scopedNav';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Colors } from '../constants/theme';
import { KeyboardSafeScrollView } from './KeyboardSafeScrollView';
import { useGroup } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { GroupDisplayNameSetting } from './GroupDisplayNameSetting';
import { GroupMemberThemeAndNotifications } from './GroupMemberThemeAndNotifications';
import { useMissingGroupRedirect } from '../hooks/useMissingResourceAlert';
import { createThemedStyles } from '../constants/createThemedStyles';

export type GroupSettingsViewProps = {
  groupId: string;
};

export function GroupSettingsView({ groupId }: GroupSettingsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { userId: currentUserId } = useCurrentUserContext();

  const { data: group, isError, error: groupError, refetch: refetchGroup } = useGroup(groupId, currentUserId ?? '');
  const { refreshControl } = usePullToRefresh(refetchGroup);

  useMissingGroupRedirect(groupId, isError, groupError, group?.membershipStatus, '/(tabs)/groups');

  useEffect(() => {
    if (group?.membershipStatus === 'pending') {
      router.replace(scopedGroupHref(pathname, groupId));
    }
  }, [group?.membershipStatus, groupId, pathname, router]);

  if (!group) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color={Colors.textSub} />
      </View>
    );
  }

  const canOpen =
    !!currentUserId &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin');

  if (!canOpen) {
    return null;
  }

  return (
    <View style={styles.page}>
      <KeyboardSafeScrollView style={styles.scroll} refreshControl={refreshControl}>
        <View style={styles.content}>
          {group.memberDisplayNames ? (
            <GroupDisplayNameSetting
              groupId={groupId}
              userId={currentUserId}
              customName={group.memberDisplayNames[currentUserId]}
            />
          ) : null}
          <GroupMemberThemeAndNotifications
            groupId={groupId}
            userId={currentUserId}
            groupName={group.name}
          />
        </View>
      </KeyboardSafeScrollView>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 },
}));
