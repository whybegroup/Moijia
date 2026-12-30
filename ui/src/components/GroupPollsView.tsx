import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { scopedGroupHref } from '../utils/scopedNav';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Colors } from '../constants/theme';
import { useGroup } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { PollsListScreen } from './PollsListScreen';
import { useMissingGroupRedirect } from '../hooks/useMissingResourceAlert';
import { createThemedStyles } from '../constants/createThemedStyles';

export type GroupPollsViewProps = {
  groupId: string;
};

export function GroupPollsView({ groupId }: GroupPollsViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { userId: currentUserId } = useCurrentUserContext();

  const { data: group, isError, error: groupError } = useGroup(groupId, currentUserId ?? '');

  const fetchPollsForGroup =
    !!currentUserId &&
    !!group &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin');

  useMissingGroupRedirect(groupId, isError, groupError, group?.membershipStatus, '/(tabs)/groups');

  useEffect(() => {
    if (group?.membershipStatus === 'pending') {
      router.replace(scopedGroupHref(pathname, groupId));
    }
  }, [group?.membershipStatus, groupId, pathname, router]);

  if (!group) {
    return null;
  }

  const body = !fetchPollsForGroup ? null : <PollsListScreen lockedGroupId={groupId} embedded />;

  return <View style={styles.page}>{body}</View>;
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
}));
