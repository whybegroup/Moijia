import { Fragment, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, type Href } from 'expo-router';
import type { GroupActivity } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useGroupActivity } from '../hooks/api';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { isNotFoundError } from '../utils/apiErrors';
import { buildGroupEventDetailUrl, buildGroupMembersUrl } from '../utils/breadcrumbUrl';
import { formatCreatedAtLabel, timeAgo } from '../utils/helpers';
import { groupForumHref } from '../utils/tabBreadcrumbNav';
import { GroupActivityThread, type ActivityScroll } from './GroupActivityThread';
import { UserAvatar } from './UserAvatar';

type NavCtx = { isInEventsTab: boolean; fromEventId?: string };
type IconName = ComponentProps<typeof Ionicons>['name'];
type Part = string | { text: string; onPress?: () => void };

const LINE_HEIGHT = 20;
const AVATAR_SIZE = 14;

const FIELD_LABELS: Record<string, string> = {
  name: 'name',
  description: 'description',
  cover_photo: 'cover photo',
  avatar: 'avatar',
  join_approval: 'join approval setting',
  location: 'location',
  category: 'category',
  visibility: 'visibility',
  size: 'size',
  parent_group: 'parent group',
};

const ICONS: Record<string, IconName> = {
  group_created: 'sparkles-outline',
  group_updated: 'create-outline',
  event_created: 'calendar-outline',
  poll_created: 'bar-chart-outline',
  post_created: 'newspaper-outline',
  member_joined: 'person-add-outline',
  member_left: 'exit-outline',
  member_removed: 'person-remove-outline',
  member_promoted: 'shield-checkmark-outline',
  member_demoted: 'shield-outline',
  owner_changed: 'key-outline',
  announcement_created: 'megaphone-outline',
  announcement_updated: 'megaphone-outline',
};

const NO_THREAD_TYPES = ['member_left', 'member_removed'];

const FIELD_ICONS: Record<string, IconName> = {
  cover_photo: 'image-outline',
  avatar: 'happy-outline',
  join_approval: 'lock-closed-outline',
  location: 'location-outline',
  category: 'pricetag-outline',
  visibility: 'eye-outline',
  parent_group: 'git-network-outline',
};

function iconFor(item: GroupActivity): IconName {
  const fields = item.fields ?? [];
  return (fields.length === 1 && FIELD_ICONS[fields[0]]) || ICONS[item.type] || 'ellipse-outline';
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function relativeTime(iso: string): string {
  const d = new Date(iso);
  if (Date.now() - d.getTime() < 7 * 24 * 60 * 60 * 1000) return timeAgo(d);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
}

function ActivityRow({
  item,
  parts,
  onPressUser,
  children,
}: {
  item: GroupActivity;
  parts: Part[];
  onPressUser?: () => void;
  children?: ReactNode;
}) {
  const [showFullTime, setShowFullTime] = useState(false);
  const name = item.actor?.name || 'Someone';
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Ionicons name={iconFor(item)} size={16} color={Colors.textMuted} style={styles.icon} />
        <View style={styles.line}>
          <Pressable
            onPress={onPressUser}
            disabled={!onPressUser}
            hitSlop={6}
            style={styles.avatar}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <UserAvatar
              seed={name}
              backgroundColor={[item.actor?.avatarSeed ?? '']}
              thumbnail={item.actor?.thumbnail}
              size={AVATAR_SIZE}
            />
          </Pressable>
          <Text style={styles.text}>
            <Text style={styles.link} onPress={onPressUser} accessibilityRole={onPressUser ? 'link' : undefined}>
              {name}
            </Text>{' '}
            {parts.map((part, i) =>
              typeof part === 'string' ? (
                <Fragment key={i}>{part}</Fragment>
              ) : (
                <Text
                  key={i}
                  style={styles.link}
                  onPress={part.onPress}
                  accessibilityRole={part.onPress ? 'link' : undefined}
                >
                  {part.text}
                </Text>
              )
            )}
            {' · '}
            <Text
              style={styles.time}
              onPress={() => setShowFullTime((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={showFullTime ? undefined : `${relativeTime(item.createdAt)}, show full time`}
            >
              {showFullTime ? formatCreatedAtLabel(item.createdAt) : relativeTime(item.createdAt)}
            </Text>
          </Text>
        </View>
      </View>
      {children}
    </View>
  );
}

export function GroupActivitySection({
  groupId,
  userId,
  memberIds,
  navCtx,
  canModerate,
  scroll,
  focusThreadId,
  focusCommentId,
  onShowGroup,
  onShowAnnouncement,
}: {
  groupId: string;
  userId: string;
  memberIds: string[];
  navCtx: NavCtx;
  canModerate: boolean;
  scroll: ActivityScroll;
  focusThreadId?: string;
  focusCommentId?: string;
  onShowGroup: () => void;
  onShowAnnouncement: (announcementId: string) => void;
}) {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { data, error, isLoading, isFetching, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useGroupActivity(groupId, userId);

  // Events and polls created elsewhere don't invalidate this query.
  useEffect(() => {
    if (isFocused) void refetch({ cancelRefetch: false });
  }, [isFocused, refetch]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    return (data?.pages ?? []).flatMap((p) => p.items).filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      if (item.type === 'group_updated') {
        const rawFields = item.fields ?? [];
        const fields = rawFields.filter((f) => (f as string) !== 'keywords');
        if (rawFields.length > 0 && fields.length === 0) return false;
      }
      return true;
    });
  }, [data]);

  const threadsEnabled = !!data?.pages[0]?.threadsEnabled;
  const focusMissing = !!focusThreadId && threadsEnabled && !items.some((i) => i.thread?.id === focusThreadId);
  useEffect(() => {
    if (focusMissing && hasNextPage && !isFetching && !error) void fetchNextPage();
  }, [focusMissing, hasNextPage, isFetching, error, fetchNextPage]);

  // Older API deployments don't have this endpoint.
  if (!data && isNotFoundError(error)) return null;

  const go = (href: Href) => () => router.push(href);
  const membersHref = buildGroupMembersUrl(groupId, navCtx);
  const sep = String(membersHref).includes('?') ? '&' : '?';
  const memberLink = (id?: string) =>
    id && memberIds.includes(id) ? go(`${membersHref}${sep}memberId=${encodeURIComponent(id)}` as Href) : undefined;

  const partsFor = (item: GroupActivity): Part[] => {
    const id = item.targetId ?? '';
    const detail = item.detail ?? '';
    const groupLink = { text: 'the group', onPress: onShowGroup };
    const target = { text: item.targetUser?.name || 'a former member', onPress: memberLink(item.targetUser?.id) };
    switch (item.type as string) {
      case 'group_created':
        return ['created ', groupLink];
      case 'member_joined':
        return ['joined ', { text: 'the group', onPress: go(membersHref) }];
      case 'member_left':
        return ['left ', { text: 'the group', onPress: go(membersHref) }];
      case 'member_removed':
        return ['removed ', target, ' from the group'];
      case 'owner_changed':
        return ['transferred ownership to ', target];
      case 'member_promoted':
        return ['made ', target, ' an admin'];
      case 'member_demoted':
        return id === item.actor?.id ? ['stepped down as admin'] : ['changed ', target, "'s role to member"];
      case 'event_created':
        return ['created event ', { text: detail || 'Untitled', onPress: go(buildGroupEventDetailUrl(groupId, id, navCtx)) }];
      case 'poll_created':
        return ['created poll ', { text: detail || 'Untitled', onPress: go(`/(tabs)/groups/${groupId}/polls/${id}` as Href) }];
      case 'post_created':
        return ['posted ', { text: detail || 'a post', onPress: go(groupForumHref(groupId, { postId: id })) }];
      case 'announcement_created':
        return ['announced ', { text: detail || 'an announcement', onPress: () => onShowAnnouncement(id) }];
      case 'announcement_updated':
        return ['updated announcement ', { text: detail || 'Announcement', onPress: () => onShowAnnouncement(id) }];
      case 'group_updated': {
        const fields = (item.fields ?? [])
          .filter((f) => (f as string) !== 'keywords')
          .map((f) => FIELD_LABELS[f])
          .filter(Boolean);
        if (fields.length === 1 && fields[0] === 'name' && detail) {
          return ['renamed the group to ', { text: detail, onPress: onShowGroup }];
        }
        const others = detail ? fields.filter((f) => f !== 'name') : fields;
        if (detail) {
          return ['renamed the group to ', { text: detail, onPress: onShowGroup }, ` and updated its ${joinList(others)}`];
        }
        return ['updated ', { text: others.length ? `group ${joinList(others)}` : 'group info', onPress: onShowGroup }];
      }
      default:
        return ['updated ', groupLink];
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">
        Group Activity
      </Text>
      {isLoading ? (
        <ActivityIndicator size="small" color={Colors.textMuted} style={styles.loading} />
      ) : !data ? (
        <Text style={styles.text} onPress={() => void refetch()} accessibilityRole="button">
          Couldn't load activity. Tap to retry.
        </Text>
      ) : items.length === 0 ? (
        <Text style={styles.text}>No activity yet</Text>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            return (
              <ActivityRow
                key={item.id}
                item={item}
                parts={partsFor(item)}
                onPressUser={memberLink(item.actor?.id)}
              >
                {threadsEnabled && !NO_THREAD_TYPES.includes(item.type) ? (
                  <GroupActivityThread
                    activity={item}
                    groupId={groupId}
                    userId={userId}
                    memberIds={memberIds}
                    canModerate={canModerate}
                    scroll={scroll}
                    focused={!!focusThreadId && item.thread?.id === focusThreadId}
                    focusCommentId={focusCommentId}
                  />
                ) : null}
              </ActivityRow>
            );
          })}
        </View>
      )}
      {hasNextPage ? (
        <TouchableOpacity
          style={styles.moreBtn}
          onPress={() => void fetchNextPage()}
          disabled={isFetchingNextPage}
          accessibilityRole="button"
        >
          {isFetchingNextPage ? (
            <ActivityIndicator size="small" color={Colors.textMuted} />
          ) : (
            <Text style={styles.more}>Show more</Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  section: { marginHorizontal: 20, marginTop: 20 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  loading: { alignSelf: 'flex-start' },
  list: { gap: 12 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    padding: 14,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  icon: { width: 18, lineHeight: LINE_HEIGHT, textAlign: 'center' },
  line: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  avatar: { marginTop: (LINE_HEIGHT - AVATAR_SIZE) / 2 },
  text: { flexShrink: 1, fontSize: 13, lineHeight: LINE_HEIGHT, fontFamily: Fonts.regular, color: Colors.textSub },
  link: { fontFamily: Fonts.semiBold, color: Colors.text },
  time: { color: Colors.textMuted },
  moreBtn: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  more: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.textSub },
}));
