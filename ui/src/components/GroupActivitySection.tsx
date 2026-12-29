import { useEffect, useMemo, type ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, type Href } from 'expo-router';
import type { GroupActivity } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useGroupActivity } from '../hooks/api';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { isNotFoundError } from '../utils/apiErrors';
import { buildGroupEventDetailUrl, buildGroupMembersUrl } from '../utils/breadcrumbUrl';
import { timeAgo } from '../utils/helpers';
import { groupForumHref } from '../utils/tabBreadcrumbNav';
import { UserAvatar } from './UserAvatar';

type NavCtx = { isInEventsTab: boolean; fromEventId?: string };
type IconName = ComponentProps<typeof Ionicons>['name'];

const FIELD_LABELS: Record<string, string> = {
  name: 'name',
  description: 'description',
  cover_photo: 'cover photo',
  avatar: 'avatar',
  join_approval: 'join approval setting',
  size: 'size',
  parent_group: 'parent group',
};

const ICONS: Record<string, IconName> = {
  group_created: 'sparkles',
  group_updated: 'pencil',
  event_created: 'calendar',
  poll_created: 'bar-chart',
  post_created: 'newspaper',
  member_joined: 'person-add',
  announcement_created: 'megaphone',
  announcement_updated: 'megaphone',
};

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function describe(item: GroupActivity): { action: string; detail?: string } {
  switch (item.type as string) {
    case 'group_created':
      return { action: 'created the group' };
    case 'event_created':
      return { action: 'created an event', detail: item.detail };
    case 'poll_created':
      return { action: 'created a poll', detail: item.detail };
    case 'post_created':
      return { action: 'shared a post', detail: item.detail };
    case 'member_joined':
      return { action: 'joined the group' };
    case 'announcement_created':
      return { action: 'posted an announcement', detail: item.detail };
    case 'announcement_updated':
      return { action: 'updated an announcement', detail: item.detail };
    case 'group_updated': {
      const fields = (item.fields ?? []).map((f) => FIELD_LABELS[f]).filter(Boolean);
      if (fields.length === 1 && fields[0] === 'name' && item.detail) {
        return { action: 'renamed the group', detail: item.detail };
      }
      return {
        action: fields.length ? `updated the group's ${joinList(fields)}` : 'updated the group info',
        detail: item.detail ? `New name: ${item.detail}` : undefined,
      };
    }
    default:
      return { action: 'updated the group', detail: item.detail };
  }
}

function hrefFor(item: GroupActivity, groupId: string, navCtx: NavCtx): Href | null {
  const id = item.targetId;
  switch (item.type as string) {
    case 'event_created':
      return id ? buildGroupEventDetailUrl(groupId, id, navCtx) : null;
    case 'poll_created':
      return id ? (`/(tabs)/groups/${groupId}/polls/${id}` as Href) : null;
    case 'post_created':
      return id ? groupForumHref(groupId, { postId: id }) : null;
    case 'member_joined':
      return buildGroupMembersUrl(groupId, navCtx);
    default:
      return null;
  }
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Date.now() - d.getTime() < 7 * 24 * 60 * 60 * 1000) return timeAgo(d);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function GroupActivitySection({
  groupId,
  userId,
  navCtx,
}: {
  groupId: string;
  userId: string;
  navCtx: NavCtx;
}) {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { data, error, isLoading, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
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
      return true;
    });
  }, [data]);

  // Older API deployments don't have this endpoint.
  if (!data && isNotFoundError(error)) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">
        Group Activity
      </Text>
      <View style={styles.card}>
        {isLoading ? (
          <View style={styles.state}>
            <ActivityIndicator size="small" color={Colors.textMuted} />
          </View>
        ) : !data ? (
          <TouchableOpacity style={styles.state} onPress={() => void refetch()} accessibilityRole="button">
            <Text style={styles.stateText}>Couldn't load activity. Tap to retry.</Text>
          </TouchableOpacity>
        ) : items.length === 0 ? (
          <View style={styles.state}>
            <Text style={styles.stateText}>No activity yet</Text>
          </View>
        ) : (
          items.map((item, i) => {
            const name = item.actor?.name || 'Someone';
            const { action, detail } = describe(item);
            const href = hrefFor(item, groupId, navCtx);
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.row, i > 0 && styles.rowBorder]}
                disabled={!href}
                onPress={() => href && router.push(href)}
                activeOpacity={0.7}
                accessibilityRole={href ? 'button' : undefined}
              >
                <View>
                  <UserAvatar
                    seed={name}
                    backgroundColor={[item.actor?.avatarSeed ?? '']}
                    thumbnail={item.actor?.thumbnail}
                    size={36}
                  />
                  <View style={styles.badge}>
                    <Ionicons name={ICONS[item.type] ?? 'ellipse'} size={10} color={Colors.accentFg} />
                  </View>
                </View>
                <View style={styles.body}>
                  <Text style={styles.text}>
                    <Text style={styles.actor}>{name}</Text> {action}
                  </Text>
                  {detail ? (
                    <Text style={styles.detail} numberOfLines={2}>
                      {detail}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.time}>{when(item.createdAt)}</Text>
              </TouchableOpacity>
            );
          })
        )}
        {hasNextPage ? (
          <TouchableOpacity
            style={[styles.state, styles.rowBorder]}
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
    </View>
  );
}

const styles = createThemedStyles(() => ({
  section: { marginHorizontal: 20, marginTop: 16 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.surface,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0, minHeight: 36, justifyContent: 'center' },
  text: { fontSize: 14, lineHeight: 20, fontFamily: Fonts.regular, color: Colors.textSub },
  actor: { fontFamily: Fonts.semiBold, color: Colors.text },
  detail: { fontSize: 14, lineHeight: 20, fontFamily: Fonts.medium, color: Colors.text, marginTop: 2 },
  time: { fontSize: 12, lineHeight: 20, fontFamily: Fonts.regular, color: Colors.textMuted },
  state: { paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  stateText: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textMuted },
  more: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.accent },
}));
