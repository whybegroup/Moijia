import { useState, useMemo, useEffect, useRef, useCallback, type ComponentProps } from 'react';
import {
  View,
  Text,
  ScrollView,
  type ScrollViewInstance,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  Image,
} from 'react-native';
import { KeyboardSafeScrollView } from './KeyboardSafeScrollView';
import * as Clipboard from 'expo-clipboard';
import { usePathname, useLocalSearchParams, type Href } from 'expo-router';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { Colors, Fonts, Radius, Shadows } from '../constants/theme';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { getGroupColor, getDefaultGroupThemeFromName } from '../utils/helpers';
import { locationDisplayLines } from '../utils/locationSuggestions';
import { Btn, formSectionTitleStyle, Sheet } from './ui';
import { LocationActionsSheet } from './LocationActionsSheet';
import { showJoinGroupToast } from '../utils/joinGroupToast';
import { apiErrorMessage } from '../utils/apiErrors';
import {
  useGroup,
  useGroupUsers,
  useGroupMembers,
  useGroupMemberColor,
  usePendingRequests,
  useUpdateGroup,
  useRegenerateInviteCode,
  useLeaveGroup,
  useDeleteGroup,
  useEvents,
  useGroupHierarchy,
  useRelatedGroupHierarchy,
  useJoinGroup,
  useOwnedGroupQuota,
  useFavoriteGroups,
} from '../hooks/api';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../config/queryClient';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import {
  markGroupDeletedLocally,
  unmarkGroupDeletedLocally,
  useMissingGroupRedirect,
} from '../hooks/useMissingResourceAlert';
import { Ionicons } from '@expo/vector-icons';
import { GroupCoverHeader } from './GroupCoverHeader';
import { AvatarPickerModal } from './AvatarPickerModal';
import { deleteManagedUploadFireAndForget } from '../services/managedUploadDelete';
import { confirmDestructive } from '../utils/confirmDestructive';
import { ResolvableImage } from './ResolvableImage';
import Toast from 'react-native-toast-message';
import { ImageLightboxModal } from './ImageLightboxModal';
import { dropLightboxItem } from './ForumPostMarkdownBody';
import { GroupAnnouncements } from './GroupAnnouncements';
import { GroupDowngradeBanner } from './GroupDowngradeBanner';
import { GroupParentSection } from './GroupParentSection';
import { GroupActivitySection } from './GroupActivitySection';
import { groupAnnouncements } from '../utils/groupAnnouncements';
import { groupSubpageFromPathname } from './groupScope/useGroupSubpage';
import { groupsTabParentHref, navigateGroupsTabTo } from '../utils/tabBreadcrumbNav';
import { useGroupScopeNav } from './groupScope/GroupScopeNavContext';
import {
  parseFromEventId,
  buildGroupEventsUrl,
  buildGroupPollsUrl,
  buildGroupForumUrl,
  buildGroupMembersUrl,
  buildGroupSettingsUrl,
  buildGroupStorageUrl,
} from '../utils/breadcrumbUrl';
import { withReturnTo } from '../utils/navigationReturn';
import { groupInviteLink } from '../utils/inviteLink';
import { shareGroupInvite } from '../utils/shareContent';
import { formatStorageBytes } from '../utils/groupStorage';
import { ChromeHeaderTrailingRow, DetailActionIcon, RegisterChromeHeader } from './chromeHeaderSlot';
import { createThemedStyles } from '../constants/createThemedStyles';

/** Heuristic + newline check so long single-line copy still gets Read more. */
function descriptionExceedsTwoLines(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (s.split(/\r?\n/).length > 2) return true;
  if (s.length > 200) return true;
  return false;
}

export type GroupDetailViewProps = {
  groupId: string;
};

export function GroupDetailView({ groupId }: GroupDetailViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const groupsTabNav = useGroupScopeNav();
  const searchParams = useLocalSearchParams<{
    fromEventId?: string | string[];
    postId?: string;
    commentId?: string;
  }>();

  // Detect if we're in Events tab context
  const isInEventsTab = pathname.includes('/(tabs)/events/group') || pathname.includes('/events/group');

  // Get fromEventId to preserve across navigation
  const fromEventId = parseFromEventId(searchParams);

  const navigateToParent = useCallback(() => {
    const subpage = groupSubpageFromPathname(pathname, groupId);
    const parent = groupsTabParentHref(groupId, subpage);
    if (parent) {
      navigateGroupsTabTo(router, parent, groupId, groupsTabNav);
    }
  }, [pathname, groupId, router, groupsTabNav]);

  const dismiss = navigateToParent;

  const goToAllGroups = useCallback(() => {
    navigateGroupsTabTo(router, '/(tabs)/groups' as Href, groupId, groupsTabNav);
  }, [router, groupId, groupsTabNav]);

  const { userId: currentUserId } = useCurrentUserContext();

  const { data: group, isError, error: groupError, refetch: refetchGroup } = useGroup(groupId, currentUserId ?? '');
  const { data: quota } = useOwnedGroupQuota(currentUserId ?? '');
  const { favoriteGroupIds, toggleFavorite } = useFavoriteGroups(currentUserId ?? '');
  const isFavorite = favoriteGroupIds.includes(groupId);
  const { data: memberColorData, refetch: refetchMemberColor } = useGroupMemberColor(
    groupId,
    currentUserId ?? ''
  );
  const { refetch: refetchUsers } = useGroupUsers(groupId);
  const { refetch: refetchGroupMembers } = useGroupMembers(
    groupId,
    currentUserId ?? '',
    {
    enabled:
      !!group && (group.membershipStatus === 'member' || group.membershipStatus === 'admin'),
    }
  );
  const { data: pendingRequestUsers = [], refetch: refetchPendingRequests } = usePendingRequests(
    groupId,
    currentUserId ?? '',
    {
      enabled: group?.membershipStatus === 'admin',
    }
  );
  const { refetch: refetchHierarchy } = useGroupHierarchy(groupId, currentUserId ?? '', {
    enabled:
      !!currentUserId &&
      (group?.membershipStatus === 'member' ||
        group?.membershipStatus === 'admin' ||
        (group?.membershipStatus === 'none' && !!group?.isPublic)),
  });
  const updateGroup = useUpdateGroup(groupId, currentUserId ?? '');
  const regenerateInviteCodeMutation = useRegenerateInviteCode(groupId, currentUserId ?? '');
  const leaveGroupMutation = useLeaveGroup();
  const joinGroupMutation = useJoinGroup();
  const hardDeleteMutation = useDeleteGroup(currentUserId ?? '');

  /** Events starting up to 14d ago (ongoing) through 7d ahead (upcoming). */
  const groupEventsFetchWindow = useMemo(() => {
    const now = new Date();
    const lookback = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return {
      startAfter: lookback.toISOString(),
      startBefore: weekEnd.toISOString(),
      weekEndMs: weekEnd.getTime(),
    };
  }, [groupId]);
  const fetchGroupWeekEvents =
    !!currentUserId &&
    !!group &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin');
  const { data: groupWeekEvents = [], refetch: refetchGroupEvents } = useEvents({
    userId: currentUserId ?? '',
    groupId,
    startAfter: groupEventsFetchWindow.startAfter,
    startBefore: groupEventsFetchWindow.startBefore,
    limit: 200,
    enabled: fetchGroupWeekEvents,
  });
  const [eventsSummaryNowTick, setEventsSummaryNowTick] = useState(0);
  const groupEventsSummary = useMemo(() => {
    const nowMs = Date.now();
    const { weekEndMs } = groupEventsFetchWindow;
    let inProgressCount = 0;
    let upcomingCount = 0;
    for (const ev of groupWeekEvents) {
      const s = new Date(ev.start).getTime();
      const e = new Date(ev.end).getTime();
      if (s <= nowMs && e > nowMs) {
        inProgressCount += 1;
      } else if (s > nowMs && s <= weekEndMs) {
        upcomingCount += 1;
      }
    }
    return { inProgressCount, upcomingCount };
  }, [groupWeekEvents, groupEventsFetchWindow, eventsSummaryNowTick]);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const activityScroll = useRef({
    scrollRef,
    scrollViewportYRef: { current: 0 },
    scrollOffsetYRef: { current: 0 },
  }).current;
  const announcementOffsets = useRef<Record<string, number>>({});
  const queryClient = useQueryClient();
  const { refreshControl } = usePullToRefresh([
    () => queryClient.invalidateQueries({ queryKey: queryKeys.groups.activity(groupId, currentUserId ?? '') }),
    refetchGroup,
    refetchUsers,
    refetchGroupMembers,
    refetchPendingRequests,
    refetchGroupEvents,
    refetchMemberColor,
    refetchHierarchy,
  ]);
    const groupEventsSummaryButtonLine = useMemo(() => {
    const { inProgressCount, upcomingCount } = groupEventsSummary;
    const parts: string[] = [];
    if (inProgressCount > 0) parts.push(`${inProgressCount} in progress`);
    if (upcomingCount > 0) parts.push(`${upcomingCount} upcoming events`);
    return parts.join(' · ');
  }, [groupEventsSummary.inProgressCount, groupEventsSummary.upcomingCount]);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [editingGroupProfile, setEditingGroupProfile] = useState(false);
  const [groupPhotoLightbox, setGroupPhotoLightbox] = useState<{ urls: string[]; index: number } | null>(null);

  useEffect(() => {
    if (!group) return;
    setDraftName(group.name);
    setDraftDesc(group.desc ?? '');
  }, [group?.id, group?.name, group?.desc]);

  const profileDirty = useMemo(() => {
    if (!group || group.membershipStatus !== 'admin' || !editingGroupProfile) return false;
    return (
      draftName.trim() !== group.name.trim() ||
      draftDesc.trim() !== (group.desc ?? '').trim()
    );
  }, [group, draftName, draftDesc, editingGroupProfile]);

  const confirmDiscardThen = useCallback((action: () => void) => {
    if (!profileDirty) {
      action();
      return;
    }
    const message = 'Discard your changes?';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) action();
      return;
    }
    Alert.alert('Discard changes?', message, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: action },
    ]);
  }, [profileDirty]);

  const isOutsider = group?.membershipStatus === 'none';
  const canViewPublicGroup = isOutsider && !!group?.isPublic;
  const relatedGroup = useRelatedGroupHierarchy(
    groupId,
    currentUserId ?? '',
    isOutsider && !canViewPublicGroup
  );
  const canPreviewGroup = isOutsider && relatedGroup.isRelated;
  const canViewAsOutsider = canViewPublicGroup || canPreviewGroup;
  useMissingGroupRedirect(
    groupId,
    isError,
    groupError,
    canViewAsOutsider || (isOutsider && !group?.isPublic && relatedGroup.isLoading)
      ? undefined
      : group?.membershipStatus,
    '/(tabs)/groups'
  );
  const [showLeave,   setShowLeave]   = useState(false);
  const [leaveSilently, setLeaveSilently] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const [locationActionsOpen, setLocationActionsOpen] = useState(false);
  const [inviteCodeCopied, setInviteCodeCopied] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [avatarSeedDraft, setAvatarSeedDraft] = useState('');
  const [avatarThumbnailDraft, setAvatarThumbnailDraft] = useState<string | null>(null);
  const thumbnailAtPickerOpenRef = useRef<string | null>(null);
  useEffect(() => {
    if (showAvatarPicker && group) {
      setAvatarSeedDraft(group.avatarSeed ?? '');
      setAvatarThumbnailDraft(group.thumbnail ?? null);
    }
  }, [showAvatarPicker, group?.avatarSeed, group?.thumbnail]);

  useEffect(() => {
    if (!fetchGroupWeekEvents) return;
    const interval = setInterval(() => setEventsSummaryNowTick((t) => t + 1), 60000);
    return () => clearInterval(interval);
  }, [fetchGroupWeekEvents]);

  useEffect(() => {
    setDescExpanded(false);
    setEditingGroupProfile(false);
  }, [groupId]);

  const resetProfileDrafts = useCallback(() => {
    if (!group) return;
    setDraftName(group.name);
    setDraftDesc(group.desc ?? '');
  }, [group]);

  const requestOverview = useCallback(() => {
    confirmDiscardThen(() => {
      resetProfileDrafts();
      setEditingGroupProfile(false);
      setDescExpanded(false);
      goToAllGroups();
    });
  }, [confirmDiscardThen, resetProfileDrafts, goToAllGroups]);

  const requestExitProfileEdit = useCallback(() => {
    confirmDiscardThen(() => {
      resetProfileDrafts();
      setEditingGroupProfile(false);
      setDescExpanded(false);
    });
  }, [confirmDiscardThen, resetProfileDrafts]);

  const isAdminForDesc = group?.membershipStatus === 'admin';
  const descNeedsReadMore = useMemo(() => {
    const src =
      editingGroupProfile && isAdminForDesc ? draftDesc : (group?.desc ?? '');
    return descriptionExceedsTwoLines(src);
  }, [editingGroupProfile, isAdminForDesc, draftDesc, group?.desc]);

  if (!group || (isOutsider && !canViewAsOutsider)) {
    return null;
  }

  const dismissAvatarPicker = () => {
    setShowAvatarPicker(false);
    setAvatarSeedDraft(group.avatarSeed ?? '');
    setAvatarThumbnailDraft(group.thumbnail ?? null);
  };

  const ownerId = group.ownerId ?? '';
  const admins = group.adminIds ?? [];
  const isOwner = ownerId === currentUserId;
  const isAdmin = group.membershipStatus === 'admin';
  const isPending = group.membershipStatus === 'pending';
  const canEditMain = isAdmin && !isPending;
  const canOpenGroupSettings =
    !isPending &&
    !!currentUserId &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin');
  const canEditAnnouncement = !isPending && (isAdmin || isOwner);
  const visiblePendingMembers = (isAdmin || isOwner) ? pendingRequestUsers : [];
  const membersCount = group.memberCount ?? (group.memberIds ?? []).length;
  const groupLocationLines = locationDisplayLines(group);
  const membersPreviewLabel = `${membersCount} member${membersCount === 1 ? '' : 's'}`;
  const pendingRequestsLabel =
    visiblePendingMembers.length > 0
      ? `${visiblePendingMembers.length} pending request${visiblePendingMembers.length === 1 ? '' : 's'}`
      : '';
  const joinGroup = async () => {
    if (!currentUserId || joinGroupMutation.isPending) return;
    try {
      const result = await joinGroupMutation.mutateAsync({ groupId, userId: currentUserId });
      showJoinGroupToast({ groupName: result.groupName || group.name, status: result.status, alreadyMember: result.alreadyMember });
      await refetchGroup();
    } catch (e) {
      const msg = apiErrorMessage(e, 'Could not join the group');
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Could not join', msg);
    }
  };

  const leaveGroup = async () => {
    if (!currentUserId) return;
    try {
      await leaveGroupMutation.mutateAsync({ groupId, userId: currentUserId, silent: leaveSilently && !isPending });
      dismiss();
    } catch (e: any) {
      const msg = e?.body?.error ?? e?.response?.data?.error ?? e?.message ?? 'Failed to leave group';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Error', msg);
    }
  };

  const doHardDelete = async () => {
    setShowDeleteConfirm(false);
    markGroupDeletedLocally(groupId);
    try {
      await hardDeleteMutation.mutateAsync(groupId);
      dismiss();
    } catch (e: any) {
      unmarkGroupDeletedLocally(groupId);
      const msg = e?.body?.error ?? e?.response?.data?.error ?? e?.message ?? 'Failed to delete';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Error', msg);
    }
  };

  const canSeeInviteCode = group.membershipStatus === 'member' || group.membershipStatus === 'admin';
  const inviteCode = canSeeInviteCode ? (group.inviteCode ?? '').trim() : '';
  const inviteLink = inviteCode ? groupInviteLink(inviteCode) : '';

  const copyInviteCode = async () => {
    await Clipboard.setStringAsync(inviteCode).catch(() => {});
    setInviteCodeCopied(true);
    Toast.show({ type: 'success', text1: 'Invite code copied' });
    setTimeout(() => setInviteCodeCopied(false), 2000);
  };

  const copyInviteLink = async () => {
    await Clipboard.setStringAsync(inviteLink).catch(() => {});
    Toast.show({ type: 'success', text1: 'Invite link copied' });
  };

  const shareInvite = async () => {
    if (!inviteCode) return;
    await shareGroupInvite(inviteCode, { name: group.name, description: group.desc });
  };

  const themeHex = memberColorData?.colorHex || getDefaultGroupThemeFromName(group.name);
  const palette = getGroupColor(themeHex);
  const navCtx = { isInEventsTab, fromEventId };
  const groupActions: {
    label: string;
    icon: ComponentProps<typeof Ionicons>['name'];
    accessibilityLabel: string;
    badge?: number;
    danger?: boolean;
    busy?: boolean;
    onPress: () => void;
  }[] = [];
  if (!isPending && inviteCode) {
    groupActions.push({
      label: 'Share',
      icon: 'share-outline',
      accessibilityLabel: 'Share group',
      onPress: () => setInviteSheetOpen(true),
    });
  }
  if (canEditMain) {
    groupActions.push({
      label: 'Edit',
      icon: 'create-outline',
      accessibilityLabel: 'Edit group',
      onPress: () =>
        router.push(withReturnTo(`/create-group?editId=${encodeURIComponent(groupId)}`, pathname)),
    });
  }
  if (fetchGroupWeekEvents) {
    groupActions.push(
      {
        label: 'Events',
        icon: 'calendar-outline',
        badge: groupEventsSummary.inProgressCount + groupEventsSummary.upcomingCount,
        accessibilityLabel: groupEventsSummaryButtonLine
          ? `Open events timeline, ${groupEventsSummaryButtonLine}`
          : 'Open events timeline',
        onPress: () => router.push(buildGroupEventsUrl(groupId, navCtx)),
      },
      {
        label: 'Polls',
        icon: 'bar-chart-outline',
        accessibilityLabel: 'Open group polls',
        onPress: () => router.push(buildGroupPollsUrl(groupId, navCtx)),
      },
      {
        label: 'Posts',
        icon: 'newspaper-outline',
        accessibilityLabel: 'Open group posts',
        onPress: () => router.push(buildGroupForumUrl(groupId, navCtx)),
      }
    );
    if (typeof group.usedStorageBytes === 'number') {
      groupActions.push({
        label: 'Media',
        icon: 'folder-outline',
        accessibilityLabel: `Open group media, ${formatStorageBytes(group.usedStorageBytes)} used`,
        onPress: () => router.push(buildGroupStorageUrl(groupId, navCtx)),
      });
    }
  }
  if (!isPending && !isOutsider) {
    groupActions.push(
      isOwner
        ? {
            label: 'Delete',
            icon: 'trash-outline',
            accessibilityLabel: 'Delete group',
            danger: true,
            busy: hardDeleteMutation.isPending,
            onPress: () => setShowDeleteConfirm(true),
          }
        : {
            label: 'Leave',
            icon: 'log-out-outline',
            accessibilityLabel: 'Leave group',
            danger: true,
            onPress: () => { setLeaveSilently(false); setShowLeave(true); },
          }
    );
  }
  const groupToolbar = (
    <>
      {canOpenGroupSettings ? (
        <DetailActionIcon
          placement="chrome"
          onPress={() =>
            router.push(buildGroupSettingsUrl(groupId, { isInEventsTab, fromEventId }))
          }
          accessibilityLabel="Group settings"
        >
          <Ionicons name="settings-outline" size={18} color={Colors.text} />
        </DetailActionIcon>
      ) : null}
    </>
  );

  const confirmRegenerateInviteCode = () => {
    const run = () => {
      regenerateInviteCodeMutation.mutate(undefined, {
        onError: (e: any) => {
          const msg = e?.body?.error ?? e?.message ?? 'Failed to generate a new code';
          if (Platform.OS === 'web') window.alert(msg);
          else Alert.alert('Error', msg);
        },
      });
    };
    const message =
      'The current invite code will stop working for new joins. Existing members are not affected.';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) run();
    } else {
      Alert.alert('Generate new invite code?', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Generate', onPress: run },
      ]);
    }
  };

  const saveProfileDrafts = async () => {
    const name = draftName.trim();
    if (!name) {
      if (Platform.OS === 'web') window.alert('Group name is required');
      else Alert.alert('Error', 'Group name is required');
      return;
    }
    try {
      await updateGroup.mutateAsync({
        name,
        desc: draftDesc.trim(),
        updatedBy: currentUserId ?? '',
      });
      setEditingGroupProfile(false);
      setDescExpanded(false);
      Toast.show({ type: 'success', text1: 'Changes saved' });
    } catch {
      if (Platform.OS === 'web') window.alert('Failed to save changes');
      else Alert.alert('Error', 'Failed to save changes');
    }
  };

  const canEditPhotos = isAdmin && !isPending;
  const coverPhotosForDisplay = group.coverPhotos ?? [];
  const coverUrl = coverPhotosForDisplay[0] ?? null;
  // Groups created with several photos keep the extras reachable here.
  const extraPhotos = coverPhotosForDisplay.slice(1);

  const removeCoverPhotoAt = (index: number) => {
    const removed = extraPhotos[index];
    if (!removed) return;
    confirmDestructive(
      'Delete photo?',
      'This photo will be removed from the group and deleted.',
      () => confirmRemoveGroupCoverPhoto(removed)
    );
  };

  const confirmRemoveGroupCoverPhoto = (url: string) => {
    if (!currentUserId || !canEditPhotos) return;
    void (async () => {
      const prev = coverPhotosForDisplay;
      const next = prev.filter((u) => u !== url);
      if (next.length === prev.length) return;
      setGroupPhotoLightbox((cur) => (cur ? dropLightboxItem(cur, url) : cur));
      try {
        await updateGroup.mutateAsync({
          coverPhotos: next,
          updatedBy: currentUserId,
        });
        deleteManagedUploadFireAndForget(currentUserId, url);
      } catch {
        if (Platform.OS === 'web') window.alert('Failed to remove photo');
        else Alert.alert('Error', 'Failed to remove photo');
      }
    })();
  };

  const groupPhotosBlock = extraPhotos.length > 0 ? (
    <View style={styles.groupPhotosSectionWrap}>
      <Text style={styles.sectionLabel}>PHOTOS · {extraPhotos.length}</Text>
      <View style={styles.card}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 4, paddingVertical: 10, paddingHorizontal: 16 }}
        >
          {extraPhotos.map((uri, i) => (
            <View key={`${uri}-${i}`} style={{ position: 'relative' }}>
              <TouchableOpacity
                onPress={() =>
                  setGroupPhotoLightbox({
                    urls: extraPhotos,
                    index: i,
                  })
                }
                activeOpacity={0.9}
              >
                <ResolvableImage
                  storedUrl={uri}
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: Radius.lg,
                    backgroundColor: Colors.bg,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: Colors.border,
                  }}
                  resizeMode="cover"
                />
              </TouchableOpacity>
              {canEditPhotos && (
                <TouchableOpacity
                  onPress={() => void removeCoverPhotoAt(i)}
                  style={styles.coverRemoveThumb}
                >
                  <Ionicons name="close" size={11} color={Colors.accentFg} />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  ) : null;

  const scrollAndOverlays = (
    <>
      <KeyboardSafeScrollView
        ref={scrollRef as any}
        style={styles.groupScrollView}
        contentContainerStyle={styles.groupScrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        onScroll={(e) => {
          activityScroll.scrollOffsetYRef.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
      >
        {!isPending && !isOutsider ? <GroupDowngradeBanner group={group} quota={quota} userId={currentUserId} /> : null}
        <View style={styles.groupInfo}>
          <GroupCoverHeader
            coverUrl={coverUrl}
            themeHex={themeHex}
            name={group.name}
            seed={group.avatarSeed}
            thumbnail={group.thumbnail}
            onPressCover={coverUrl ? () => setGroupPhotoLightbox({ urls: [coverUrl], index: 0 }) : undefined}
            onPressAvatar={
              canEditMain && editingGroupProfile
                ? () => {
                    thumbnailAtPickerOpenRef.current = group.thumbnail ?? null;
                    setShowAvatarPicker(true);
                  }
                : undefined
            }
          />
          <View style={styles.groupInfoBody}>
          {canEditMain && editingGroupProfile ? (
            <View style={styles.groupEditFieldBlock}>
              <Text style={formSectionTitleStyle}>Group name</Text>
              <View style={styles.groupEditInputShell}>
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Group name"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.groupTitleInputEdit}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
            </View>
          ) : (
            <View style={styles.groupTitleRow}>
              <Text
                style={[styles.groupTitleReadOnly, !group.name.trim() && styles.readOnlyPlaceholder]}
                numberOfLines={3}
              >
                {group.name.trim() ? group.name : 'No name'}
              </Text>
              {(canSeeInviteCode || isPending) && !group.deletedAt ? (
                <TouchableOpacity
                  onPress={() => toggleFavorite(groupId)}
                  style={styles.favoriteBtn}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                >
                  <Ionicons
                    name={isFavorite ? 'star' : 'star-outline'}
                    size={24}
                    color={isFavorite ? '#EAB308' : Colors.text}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          )}
          {!(canEditMain && editingGroupProfile) ? (
            <>
              <View style={styles.groupMetaRow}>
                {group.category?.trim() ? (
                  <View style={styles.groupMetaItem}>
                    <Ionicons name="pricetag-outline" size={15} color={Colors.textSub} />
                    <Text style={styles.membersPreviewCount} numberOfLines={1}>
                      {group.category.trim()}
                    </Text>
                  </View>
                ) : null}
                {!isPending &&
                (group.membershipStatus === 'member' || group.membershipStatus === 'admin') ? (
                  <TouchableOpacity
                    onPress={() =>
                      router.push(buildGroupMembersUrl(groupId, { isInEventsTab, fromEventId }))
                    }
                    style={styles.groupMetaItem}
                    activeOpacity={0.65}
                    accessibilityRole="button"
                    accessibilityLabel={membersPreviewLabel}
                  >
                    <Ionicons name="people-outline" size={16} color={Colors.textSub} />
                    <Text style={styles.membersPreviewCount}>{membersPreviewLabel}</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.groupMetaItem}>
                    <Ionicons name="people-outline" size={16} color={Colors.textSub} />
                    <Text style={styles.membersPreviewCount}>{membersPreviewLabel}</Text>
                  </View>
                )}
                <View style={styles.groupMetaItem}>
                  <Ionicons
                    name={group.isPublic ? 'globe-outline' : 'lock-closed-outline'}
                    size={15}
                    color={Colors.textSub}
                  />
                  <Text style={styles.membersPreviewCount}>
                    {group.isPublic ? 'Public' : 'Private'}
                  </Text>
                </View>
              </View>
              {groupLocationLines ? (
                <TouchableOpacity
                  style={styles.groupLocationRow}
                  onPress={() => setLocationActionsOpen(true)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel="Location actions"
                >
                  <Ionicons name="location-outline" size={16} color={Colors.textSub} />
                  <View style={styles.groupLocationTextWrap}>
                    <Text style={styles.groupLocationText} numberOfLines={1}>
                      {groupLocationLines.name}
                    </Text>
                    {groupLocationLines.address ? (
                      <Text style={styles.groupLocationAddress} numberOfLines={2}>
                        {groupLocationLines.address}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              ) : null}
              {pendingRequestsLabel ? (
                <TouchableOpacity
                  onPress={() =>
                    router.push(
                      buildGroupMembersUrl(groupId, { isInEventsTab, fromEventId, pendingOnly: true })
                    )
                  }
                  style={styles.pendingRequestsBox}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={pendingRequestsLabel}
                >
                  <Ionicons name="hourglass-outline" size={16} color={Colors.maybe} />
                  <Text style={styles.pendingRequestsText}>{pendingRequestsLabel}</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}
          {canEditMain && editingGroupProfile ? (
            <View style={[styles.groupEditFieldBlock, styles.groupDescEditFieldBlock]}>
              <Text style={formSectionTitleStyle}>Description</Text>
              <View style={[styles.groupEditInputShell, styles.groupEditDescShell]}>
                <TextInput
                  value={draftDesc}
                  onChangeText={setDraftDesc}
                  placeholder="Optional description for your group"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.groupDescInputEdit}
                  multiline
                  scrollEnabled
                  textAlignVertical="top"
                  underlineColorAndroid="transparent"
                />
              </View>
            </View>
          ) : (
            <View style={styles.groupDescField}>
              <View style={styles.groupDescBoxReadOnly}>
                <Text
                  style={[
                    styles.groupDescText,
                    !group.desc?.trim() && styles.readOnlyPlaceholder,
                  ]}
                  numberOfLines={descNeedsReadMore && !descExpanded ? 2 : undefined}
                >
                  {group.desc?.trim() ? group.desc : 'No description'}
                </Text>
                {descNeedsReadMore ? (
                  <TouchableOpacity
                    onPress={() => setDescExpanded((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={descExpanded ? 'Read less' : 'Read more'}
                  >
                    <Text style={styles.readMoreLink}>{descExpanded ? 'Read less' : 'Read more'}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          )}
          {groupActions.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={Platform.OS === 'web'}
              style={styles.groupActionsScroll}
              contentContainerStyle={styles.groupActionsRow}
            >
              {groupActions.map((action) => (
                <TouchableOpacity
                  key={action.label}
                  onPress={action.onPress}
                  disabled={action.busy}
                  style={styles.groupAction}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={action.accessibilityLabel}
                >
                  <View style={[styles.groupActionCircle, action.danger && styles.groupActionCircleDanger]}>
                    {action.busy ? (
                      <ActivityIndicator size="small" color={Colors.notGoing} />
                    ) : (
                      <Ionicons name={action.icon} size={24} color={action.danger ? Colors.notGoing : Colors.text} />
                    )}
                    {action.badge ? (
                      <View style={styles.groupActionBadge}>
                        <Text style={styles.groupActionBadgeText}>{action.badge > 99 ? '99+' : action.badge}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[styles.groupActionLabel, action.danger && { color: Colors.notGoing }]}
                    numberOfLines={1}
                  >
                    {action.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}
          {isOutsider ? (
            <View style={styles.joinBtnWrap}>
              <Btn
                full
                label={
                  joinGroupMutation.isPending
                    ? group.requireApprovalToJoin ? 'Requesting…' : 'Joining…'
                    : group.requireApprovalToJoin ? 'Request to join' : 'Join group'
                }
                disabled={joinGroupMutation.isPending || !currentUserId}
                onPress={() => void joinGroup()}
              />
            </View>
          ) : null}
        </View>
        </View>

        {!isOutsider ? (
          <GroupAnnouncements
            key={group.id}
            group={group}
            userId={currentUserId ?? ''}
            canEdit={canEditAnnouncement}
            onThreadLayout={(id, y) => {
              announcementOffsets.current[id] = y;
            }}
          />
        ) : null}

        {!isPending && currentUserId ? (
          <GroupParentSection
            groupId={groupId}
            userId={currentUserId}
            isAdmin={isAdmin}
            preview={isOutsider && !group.isPublic}
          />
        ) : null}

        {!isOutsider ? groupPhotosBlock : null}

        {fetchGroupWeekEvents && currentUserId ? (
          <GroupActivitySection
            key={`activity-${groupId}`}
            groupId={groupId}
            userId={currentUserId}
            memberIds={group.memberIds ?? []}
            navCtx={navCtx}
            canModerate={isOwner || isAdmin}
            scroll={activityScroll}
            focusThreadId={searchParams.postId?.startsWith('activity-') ? searchParams.postId : undefined}
            focusCommentId={searchParams.commentId || undefined}
            onShowGroup={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
            onShowAnnouncement={(id) =>
              scrollRef.current?.scrollTo({
                y: Math.max(0, (announcementOffsets.current[id] ?? 0) - 16),
                animated: true,
              })
            }
            announcements={group ? groupAnnouncements(group) : []}
          />
        ) : null}

        {isPending ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 }}>
            <View style={[styles.card, styles.cardPendingNotice, { padding: 24, alignItems: 'center' }]}>
              <Ionicons name="hourglass-outline" size={28} color="#92400E" style={{ marginBottom: 8 }} />
              <Text style={{ fontSize: 16, fontFamily: Fonts.semiBold, color: Colors.text, marginBottom: 8 }}>
                Request pending
              </Text>
              <Text style={{ fontSize: 14, color: Colors.textSub, textAlign: 'center', marginBottom: 16 }}>
                Your request to join {group.name} is pending approval. You'll see events and members once an admin approves.
              </Text>
              {group.requestNote ? (
                <View style={styles.requestNote}>
                  <Text style={styles.requestNoteLabel}>Note from an admin</Text>
                  <Text style={styles.requestNoteText} selectable>{group.requestNote}</Text>
                </View>
              ) : null}
              <TouchableOpacity onPress={() => { setLeaveSilently(false); setShowLeave(true); }}>
                <Text style={{ fontSize: 14, color: Colors.textSub, textDecorationLine: 'underline' }}>Cancel request</Text>
              </TouchableOpacity>
            </View>
            <View style={{ height: 16 }} />
            <Text style={styles.sectionLabel}>LEAVE</Text>
            <View style={[styles.card, styles.cardDanger]}>
              <TouchableOpacity onPress={() => { setLeaveSilently(false); setShowLeave(true); }} style={styles.memberRow} activeOpacity={0.8}>
                <Ionicons name="log-out-outline" size={22} color={Colors.textSub} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.leaveTitle}>Cancel Request</Text>
                  <Text style={styles.leaveDesc}>Withdraw your request to join this group</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
        <View style={{ height: 100 }} />
        )}
      </KeyboardSafeScrollView>

      <ImageLightboxModal
        groupId={groupId}
        visible={groupPhotoLightbox !== null}
        urls={groupPhotoLightbox?.urls ?? []}
        index={groupPhotoLightbox?.index ?? 0}
        onChangeIndex={(nextIndex) =>
          setGroupPhotoLightbox((prev) => (prev ? { ...prev, index: nextIndex } : prev))
        }
        onClose={() => setGroupPhotoLightbox(null)}
        onDelete={
          canEditPhotos && groupPhotoLightbox && !groupPhotoLightbox.urls.includes(coverUrl ?? '')
            ? confirmRemoveGroupCoverPhoto
            : undefined
        }
        subtitle={
          groupPhotoLightbox
            ? groupPhotoLightbox.urls.includes(coverUrl ?? '')
              ? 'Cover photo'
              : `Photos · ${groupPhotoLightbox.index + 1} of ${groupPhotoLightbox.urls.length}`
            : undefined
        }
      />

      <AvatarPickerModal
        variant="group"
        visible={showAvatarPicker}
        onRequestClose={dismissAvatarPicker}
        onAfterSave={() => setShowAvatarPicker(false)}
        seed={avatarSeedDraft}
        onSeedChange={setAvatarSeedDraft}
        thumbnail={avatarThumbnailDraft}
        onThumbnailChange={setAvatarThumbnailDraft}
        userId={currentUserId ?? ''}
        groupId={groupId}
        onSave={async (avatarSeed, thumbnail) => {
          try {
            await updateGroup.mutateAsync({
              avatarSeed: avatarSeed.trim() === 'auto' || avatarSeed.trim() === '' ? null : avatarSeed.trim(),
              thumbnail: thumbnail ?? null,
              updatedBy: currentUserId ?? '',
            });
            const prior = thumbnailAtPickerOpenRef.current?.trim() ?? '';
            const saved = (thumbnail ?? '').trim();
            if (prior && /^https?:\/\//i.test(prior) && prior !== saved && currentUserId) {
              deleteManagedUploadFireAndForget(currentUserId, prior);
            }
          } catch (e) {
            if (Platform.OS === 'web') window.alert('Failed to update avatar');
            else Alert.alert('Error', 'Failed to update avatar');
            throw e;
          }
        }}
        isSaving={updateGroup.isPending}
      />

      <LocationActionsSheet
        visible={locationActionsOpen}
        query={
          (group.location ?? '').trim() ||
          (groupLocationLines?.address
            ? `${groupLocationLines.name}, ${groupLocationLines.address}`
            : groupLocationLines?.name ?? '')
        }
        onClose={() => setLocationActionsOpen(false)}
      />

      <Sheet
        visible={inviteSheetOpen}
        onClose={() => setInviteSheetOpen(false)}
        variant="dark"
        dimBackdrop={false}
        dragToDismiss
      >
        <View style={styles.inviteSheetHeader}>
          <Image
            source={require('../../assets/favicon.png')}
            style={styles.inviteSheetLogo}
            accessibilityLabel="Moijia"
          />
          <Text style={styles.inviteSheetTitle}>Share {group.name}</Text>
        </View>
        <TouchableOpacity
          style={styles.invitePreviewCodeWrap}
          onPress={copyInviteCode}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Copy invite code"
        >
          <View style={{ width: 20 }} />
          <Text style={styles.invitePreviewCode}>{inviteCode}</Text>
          <Ionicons
            name={inviteCodeCopied ? 'checkmark' : 'copy-outline'}
            size={20}
            color={inviteCodeCopied ? Colors.going : '#d4d4d8'}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.inviteSheetRow}
          onPress={() => {
            setInviteSheetOpen(false);
            copyInviteLink();
          }}
        >
          <Ionicons name="link-outline" size={22} color="#d4d4d8" />
          <View style={{ flex: 1 }}>
            <Text style={styles.inviteSheetRowTitle}>Copy invite link</Text>
            <Text style={styles.inviteSheetRowDesc}>Opens the app and requests to join this group</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.inviteSheetRow, !(isAdmin || isOwner) && styles.inviteSheetRowLast]}
          onPress={() => {
            void shareInvite().finally(() => setInviteSheetOpen(false));
          }}
        >
          <Ionicons name="share-outline" size={22} color="#d4d4d8" />
          <View style={{ flex: 1 }}>
            <Text style={styles.inviteSheetRowTitle}>More share options</Text>
            <Text style={styles.inviteSheetRowDesc}>Share with another app on this device</Text>
          </View>
        </TouchableOpacity>
        {(isAdmin || isOwner) ? (
          <TouchableOpacity
            style={[styles.inviteSheetRow, styles.inviteSheetRowLast]}
            disabled={regenerateInviteCodeMutation.isPending || !currentUserId}
            onPress={() => {
              setInviteSheetOpen(false);
              confirmRegenerateInviteCode();
            }}
          >
            {regenerateInviteCodeMutation.isPending ? (
              <ActivityIndicator size="small" color="#d4d4d8" />
            ) : (
              <Ionicons name="refresh-outline" size={22} color="#d4d4d8" />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.inviteSheetRowTitle}>Regenerate code</Text>
              <Text style={styles.inviteSheetRowDesc}>Replace the current invite code</Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </Sheet>

      {/* Leave confirm */}
      {showLeave && (
        <Modal {...edgeToEdgeModalProps} visible transparent animationType="fade" onRequestClose={() => setShowLeave(false)}>
          <TouchableOpacity style={styles.menuOverlay} onPress={() => setShowLeave(false)} activeOpacity={1}>
            <View style={styles.confirmCard}>
              <Text style={styles.confirmTitle}>
                {isPending ? `Cancel request to join ${group.name}?` : `Leave ${group.name}?`}
              </Text>
              <Text style={styles.confirmBody}>
                {isPending
                  ? "You'll need an invite to request again."
                  : "You'll need an invite to rejoin."
                }
              </Text>
              {!isPending ? (
                <TouchableOpacity
                  style={styles.leaveSilentRow}
                  onPress={() => setLeaveSilently((v) => !v)}
                  activeOpacity={0.7}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: leaveSilently }}
                  aria-checked={leaveSilently}
                >
                  <Ionicons
                    name={leaveSilently ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={leaveSilently ? Colors.text : Colors.textSub}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.leaveSilentLabel}>Leave silently</Text>
                    <Text style={styles.leaveSilentHint}>This won't show up in Group Activity.</Text>
                  </View>
                </TouchableOpacity>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => setShowLeave(false)} style={[styles.confirmBtn, { borderColor: Colors.border, backgroundColor: Colors.surface }]}>
                  <Text style={{ fontFamily: Fonts.semiBold, color: Colors.text }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setShowLeave(false); leaveGroup(); }} style={[styles.confirmBtn, { backgroundColor: Colors.notGoing, borderColor: Colors.notGoing }]}>
                  <Text style={{ fontFamily: Fonts.bold, color: '#fff' }}>{isPending ? 'Cancel Request' : 'Leave'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* Delete confirm (owner) */}
      {showDeleteConfirm && (
        <Modal {...edgeToEdgeModalProps} visible transparent animationType="fade" onRequestClose={() => setShowDeleteConfirm(false)}>
          <TouchableOpacity style={styles.menuOverlay} onPress={() => setShowDeleteConfirm(false)} activeOpacity={1}>
            <View style={styles.confirmCard}>
              <Text style={styles.confirmTitle}>Delete {group.name}?</Text>
              <Text style={styles.confirmBody}>
                This will permanently remove the group. This cannot be undone.
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => setShowDeleteConfirm(false)} style={[styles.confirmBtn, { borderColor: Colors.border, backgroundColor: Colors.surface }]}>
                  <Text style={{ fontFamily: Fonts.semiBold, color: Colors.text }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={doHardDelete} style={[styles.confirmBtn, { backgroundColor: Colors.notGoing, borderColor: Colors.notGoing }]} disabled={hardDeleteMutation.isPending}>
                  <Text style={{ fontFamily: Fonts.bold, color: '#fff' }}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

    </>
  );

  return (
    <View style={styles.page}>
      <RegisterChromeHeader
        trailing={<ChromeHeaderTrailingRow>{groupToolbar}</ChromeHeaderTrailingRow>}
        theme={{ backgroundColor: palette.row, borderBottomColor: palette.label }}
      />
      {scrollAndOverlays}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  page:             { flex: 1, backgroundColor: Colors.bg },
  groupScrollView:  { flex: 1, backgroundColor: Colors.bg },
  groupScrollContent: { flexGrow: 1, backgroundColor: Colors.bg, paddingBottom: 8 },
  groupInfo:        { marginBottom: 4 },
  groupInfoBody:    { paddingHorizontal: 20, paddingTop: 14 },
  groupPhotosSectionWrap: { marginHorizontal: 20, marginTop: 12, marginBottom: 4 },
  requiredMark: { color: Colors.todayRed, fontFamily: Fonts.semiBold },
  groupEditFieldBlock: { marginBottom: 12 },
  groupDescEditFieldBlock: { marginTop: 10 },
  groupEditInputShell: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  groupEditDescShell: {
    minHeight: 132,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
  },
  groupTitleInputEdit: {
    width: '100%',
    minHeight: 40,
    paddingVertical: 0,
    paddingHorizontal: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 18,
    fontFamily: Fonts.semiBold,
    color: Colors.text,
    lineHeight: 24,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : null),
  },
  groupDescInputEdit: {
    width: '100%',
    minHeight: 108,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: Colors.text,
    lineHeight: 24,
    textAlignVertical: 'top',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : null),
  },
  groupTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 4 },
  groupTitleReadOnly: {
    flex: 1,
    fontSize: 26,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
    lineHeight: 32,
  },
  favoriteBtn: { width: 32, height: 32, marginRight: -4, alignItems: 'center', justifyContent: 'center' },
  readOnlyPlaceholder: {
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  groupActionsScroll: { flexGrow: 0, marginHorizontal: -20 },
  groupActionsRow: { gap: 14, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  groupAction: { minWidth: 60, alignItems: 'center', gap: 8 },
  groupActionCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupActionCircleDanger: { backgroundColor: Colors.notGoingBg },
  groupActionBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.bg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupActionBadgeText: { fontSize: 11, fontFamily: Fonts.bold, color: Colors.accentFg },
  groupActionLabel: { fontSize: 13, fontFamily: Fonts.medium, color: Colors.text },
  groupDescField: { marginTop: 4 },
  groupDescBoxReadOnly: {
    backgroundColor: 'transparent',
    paddingVertical: 4,
    paddingHorizontal: 0,
    marginTop: 4,
    marginBottom: 4,
  },
  readMoreLink: {
    marginTop: 6,
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: Colors.accent,
  },
  groupDescText:    { fontSize: 14, color: Colors.text, fontFamily: Fonts.regular, lineHeight: 22 },
  coverRemoveThumb: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.text,
    borderWidth: 2,
    borderColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    marginTop: 4,
  },
  inviteSheetLogo: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  inviteSheetTitle: {
    flex: 1,
    fontSize: 20,
    fontFamily: Fonts.regular,
    color: '#f5f5f7',
  },
  invitePreviewCodeWrap: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#3a3a3c',
    borderRadius: Radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 10,
  },
  invitePreviewCode: {
    flex: 1,
    fontSize: 22,
    fontFamily: Fonts.extraBold,
    color: '#f5f5f7',
    letterSpacing: 3,
    textAlign: 'center',
  },
  inviteSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  inviteSheetRowLast: { borderBottomWidth: 0 },
  inviteSheetRowTitle: { fontSize: 15, fontFamily: Fonts.medium, color: '#f5f5f7' },
  inviteSheetRowDesc: { fontSize: 12, fontFamily: Fonts.regular, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  card:             {
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
  },
  joinBtnWrap:      { marginTop: 16, alignSelf: 'stretch' },
  requestNote:      { alignSelf: 'stretch', backgroundColor: Colors.surface, borderRadius: Radius.lg, padding: 12, marginBottom: 16, gap: 4 },
  requestNoteLabel: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
  requestNoteText:  { fontSize: 14, lineHeight: 20, fontFamily: Fonts.regular, color: Colors.text },
  leaveSilentRow:   { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  leaveSilentLabel: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  leaveSilentHint:  { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSub, marginTop: 2 },
  cardPendingNotice:{ backgroundColor: Colors.maybeBg, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.maybeBorder },
  cardDanger:       { borderWidth: StyleSheet.hairlineWidth, borderColor: '#FECACA' },
  planSection:      { marginHorizontal: 20, marginTop: 12 },
  sectionLabel:     {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  sectionLabelSpaced: { marginTop: 24 },
  pendingCard:      { borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.maybeBorder, marginBottom: 16 },
  memberRow:        { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  rowBorder:        { borderBottomWidth: 1, borderBottomColor: Colors.border },
  memberName:       { fontSize: 14, fontFamily: Fonts.medium, color: Colors.text },
  memberNameMe:     { color: Colors.going },
  memberHandle:     { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular },
  youLabel:         { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular },
  memberRole:       { fontSize: 11, color: Colors.textMuted, fontFamily: Fonts.regular, marginTop: 1 },
  adminBadge:       { paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.full, backgroundColor: Colors.bg, borderWidth: 1, borderColor: Colors.border },
  adminBadgeText:   { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.textSub },
  approveBtn:       { paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.lg, backgroundColor: Colors.going },
  approveBtnText:   { fontSize: 12, fontFamily: Fonts.semiBold, color: '#fff' },
  declineBtn:       { paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border },
  declineBtnText:   { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
  leaveTitle:       { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.notGoing },
  leaveDesc:        { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular, marginTop: 1 },
  menuOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  menuCard:         { backgroundColor: Colors.surface, borderRadius: 16, width: 220, overflow: 'hidden', ...Shadows.lg },
  menuHeader:       { padding: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  menuHeaderText:   { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textMuted },
  menuItem:         { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, paddingHorizontal: 16 },
  menuItemText:     { fontSize: 14, color: Colors.text, fontFamily: Fonts.regular },
  confirmCard:      { backgroundColor: Colors.surface, borderRadius: 20, padding: 24, width: '100%', maxWidth: 320, ...Shadows.lg },
  confirmTitle:     { fontSize: 17, fontFamily: Fonts.extraBold, color: Colors.text, marginBottom: 8 },
  confirmBody:      { fontSize: 14, color: Colors.textSub, fontFamily: Fonts.regular, lineHeight: 22, marginBottom: 20 },
  confirmBtn:       { flex: 1, paddingVertical: 10, borderRadius: Radius.lg, borderWidth: 1, alignItems: 'center' },
  deleteWarnOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  deleteWarnCard: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    borderWidth: 2,
    borderColor: Colors.notGoing,
    ...Shadows.lg,
  },
  deleteWarnIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.notGoingBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  deleteWarnKicker: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: Colors.notGoing,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  deleteWarnTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
    marginBottom: 16,
  },
  deleteWarnCallout: {
    backgroundColor: Colors.notGoingBg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 16,
    marginBottom: 16,
    gap: 10,
  },
  deleteWarnCalloutTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: Fonts.extraBold,
    color: Colors.notGoing,
  },
  deleteWarnPoint: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.regular,
    color: Colors.text,
  },
  deleteWarnBody: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.regular,
    color: Colors.textSub,
    marginBottom: 20,
  },
  deleteWarnKeepBtn: {
    paddingVertical: 14,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    marginBottom: 10,
  },
  deleteWarnKeepText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: Colors.accentFg,
  },
  deleteWarnDeleteBtn: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: Radius.lg,
    backgroundColor: Colors.notGoing,
    alignItems: 'center',
  },
  deleteWarnDeleteText: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: Fonts.bold,
    color: '#fff',
    textAlign: 'center',
  },
  dangerIconWrap:   { width: 28, alignItems: 'center', justifyContent: 'center' },
  groupPhotoLightbox: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.93)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupPhotoLightboxHeader: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  groupPhotoLightboxName: { fontSize: 13, fontFamily: Fonts.semiBold, color: '#fff' },
  groupPhotoLightboxSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    fontFamily: Fonts.regular,
  },
  groupPhotoLightboxClose: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.lg,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  groupPhotoLightboxImg: { width: '100%', height: '70%' },
  groupPhotoLightboxNavBtn: {
    position: 'absolute',
    top: '42%',
    zIndex: 2,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupPhotoLightboxNavBtnDisabled: { opacity: 0.28 },
  groupPhotoLightboxNavPrev: { left: 10 },
  groupPhotoLightboxNavNext: { right: 10 },
  groupLocationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 4,
    marginBottom: 4,
  },
  groupLocationTextWrap: { flex: 1, minWidth: 0 },
  groupLocationText: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSub },
  groupLocationAddress: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textMuted, marginTop: 1 },
  groupMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  groupMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  membersPreviewCount: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.textSub },
  pendingRequestsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'stretch',
    marginTop: 8,
    marginBottom: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.lg,
    backgroundColor: Colors.maybeBg,
    borderWidth: 1,
    borderColor: Colors.maybeBorder,
  },
  pendingRequestsText: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.maybe },
  membersModalWrap: { flex: 1, backgroundColor: Colors.bg },
  membersModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
    flexShrink: 0,
    zIndex: 2,
  },
  membersModalTitle: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text, flexShrink: 1 },
  membersModalClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  membersModalScroll: { flex: 1 },
  membersModalCardWrap: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40 },
}));
