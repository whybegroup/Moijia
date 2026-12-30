import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { usePathname } from 'expo-router';
import { scopedGroupHref } from '../utils/scopedNav';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Colors } from '../constants/theme';
import { useGroup } from '../hooks/api';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { EventDetailScreen } from './EventDetailScreen';
import { useGroupScopeNav } from './groupScope/GroupScopeNavContext';
import { useMissingGroupRedirect } from '../hooks/useMissingResourceAlert';
import { createThemedStyles } from '../constants/createThemedStyles';

export type GroupEventDetailViewProps = {
  groupId: string;
  eventId: string;
  focusCommentId?: string;
};

export function GroupEventDetailView({
  groupId,
  eventId,
  focusCommentId,
}: GroupEventDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const groupsTabNav = useGroupScopeNav();
  const { userId: currentUserId } = useCurrentUserContext();

  const { data: group, isError, error: groupError } = useGroup(groupId, currentUserId ?? '');

  const canViewEvent = !!currentUserId && !!group;

  useMissingGroupRedirect(
    groupId,
    isError,
    groupError,
    group?.membershipStatus === 'none' ? undefined : group?.membershipStatus,
    '/(tabs)/groups'
  );

  useEffect(() => {
    if (group?.membershipStatus === 'pending') {
      router.replace(scopedGroupHref(pathname, groupId));
    }
  }, [group?.membershipStatus, groupId, pathname, router]);

  if (!group) {
    return null;
  }

  const body =
    !canViewEvent || !eventId ? null : (
      <EventDetailScreen
        variant="groups"
        eventId={eventId}
        routeGroupId={groupId}
        focusCommentId={focusCommentId}
        groupsTabNav={groupsTabNav}
      />
    );

  return <View style={styles.page}>{body}</View>;
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
}));
