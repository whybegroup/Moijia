import { Fragment, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, type Href } from 'expo-router';
import type { GroupActivity, GroupAnnouncement } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useGroupActivity } from '../hooks/api';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { isNotFoundError } from '../utils/apiErrors';
import { buildGroupEventDetailUrl, buildGroupMembersUrl } from '../utils/breadcrumbUrl';
import { formatCreatedAtLabel, timeAgo } from '../utils/helpers';
import { groupForumHref } from '../utils/tabBreadcrumbNav';
import { scopedPollHref } from '../utils/scopedNav';
import { GroupActivityThread, type ActivityScroll } from './GroupActivityThread';
import { UserAvatar } from './UserAvatar';

type NavCtx = { isInEventsTab: boolean; fromEventId?: string; pathname?: string };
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
  const fields = visibleUpdateFields(item.fields);
  return (fields.length === 1 && FIELD_ICONS[fields[0]]) || ICONS[item.type] || 'ellipse-outline';
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function snippetValue(value: string): string {
  const raw = value.replace(/\s+/g, ' ').trim();
  return raw.length > 80 ? `${raw.slice(0, 79)}…` : raw;
}

const PREVIEW_MAX = 140;
const POST_ATTACHMENT_MARKER = '[[MOIJIA_POST_ATTACHMENTS]]';
const HIDDEN_UPDATE_FIELDS = new Set(['keywords', 'description']);

function visibleUpdateFields(fields: GroupActivity['fields']): string[] {
  return (fields ?? []).filter((f) => !HIDDEN_UPDATE_FIELDS.has(f as string));
}

function compactText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function previewText(value: string): string {
  const raw = compactText(value);
  return raw.length > PREVIEW_MAX ? `${raw.slice(0, PREVIEW_MAX - 1)}…` : raw;
}

function isLongerThanPreview(full: string, preview: string): boolean {
  const fullCompact = compactText(full);
  const previewCompact = compactText(preview.replace(/…$/, ''));
  return fullCompact.length > previewCompact.length || preview.trim().endsWith('…');
}

function postBodyText(body: string): string {
  const markerSep = `\n${POST_ATTACHMENT_MARKER}\n`;
  if (body.startsWith(`${POST_ATTACHMENT_MARKER}\n`)) return '';
  const idx = body.indexOf(markerSep);
  return (idx === -1 ? body : body.slice(0, idx)).trim();
}

function announcementFullText(item: GroupActivity, announcements: GroupAnnouncement[]): string {
  if (item.id.startsWith('announcement:')) {
    const entryId = item.id.slice('announcement:'.length);
    for (const thread of announcements) {
      const entry = thread.entries.find((e) => e.id === entryId);
      if (entry?.body) return entry.body;
    }
  }
  const thread = announcements.find((a) => a.id === item.targetId);
  if (thread) {
    const preview = compactText((item.detail ?? '').replace(/…$/, ''));
    const match = preview
      ? thread.entries.find((e) => compactText(e.body).startsWith(preview))
      : undefined;
    if (match?.body) return match.body;
    if (thread.entries[0]?.body) return thread.entries[0].body;
  }
  return item.detail ?? '';
}

function updatedFieldsLabel(labels: string[]): string {
  if (labels.length === 1 && labels[0] === 'parent group') return 'parent group';
  return `group ${joinList(labels)}`;
}

function updateClause(field: string, values?: Record<string, string> | null): string {
  const stored = values && Object.prototype.hasOwnProperty.call(values, field) ? values[field] : undefined;
  if (stored === undefined) {
    const label = FIELD_LABELS[field];
    if (field === 'cover_photo' || field === 'avatar') return label ? `updated the ${label}` : '';
    if (field === 'parent_group') return 'updated parent group';
    return label ? `updated group ${label}` : '';
  }
  const value = snippetValue(stored);
  switch (field) {
    case 'visibility':
      return value ? `changed visibility to ${value}` : 'updated group visibility';
    case 'category':
      return value ? `changed category to ${value}` : 'removed the category';
    case 'location':
      return value ? `changed location to ${value}` : 'removed the location';
    case 'parent_group':
      return value ? `set the parent group to ${value}` : 'removed the parent group';
    case 'join_approval':
      return value ? `changed join approval to ${value}` : 'updated group join approval setting';
    case 'size':
      return value ? `changed size to ${value}` : 'updated group size';
    case 'description':
      return value ? `changed description to ${value}` : 'removed the description';
    case 'cover_photo':
      return 'updated the cover photo';
    case 'avatar':
      return 'updated the avatar';
    default:
      return FIELD_LABELS[field] ? `updated group ${FIELD_LABELS[field]}` : '';
  }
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
  expandedBody,
  children,
}: {
  item: GroupActivity;
  parts: Part[];
  onPressUser?: () => void;
  expandedBody?: ReactNode;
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
      {expandedBody}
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
  announcements = [],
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
  announcements?: GroupAnnouncement[];
}) {
  const router = useRouter();
  const isFocused = useIsFocused();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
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
        const fields = visibleUpdateFields(rawFields);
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

  const toggleExpanded = (id: string) => setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const expandableFor = (item: GroupActivity): { preview: string; title?: string; body: string } | null => {
    const type = item.type as string;
    if (type === 'post_created') {
      if (!item.thread) return null;
      const title = item.thread.title?.trim() || '';
      const body = postBodyText(item.thread.body ?? '');
      const previewSource = title || body;
      if (!previewSource) return null;
      const preview = previewText(previewSource);
      const titleTruncated = isLongerThanPreview(previewSource, preview);
      const hasHiddenBody = !!body && compactText(body) !== compactText(title || previewSource);
      if (!titleTruncated && !hasHiddenBody) return null;
      return { preview, title: title || undefined, body: body || title };
    }
    if (type === 'announcement_created' || type === 'announcement_updated') {
      const full = announcementFullText(item, announcements);
      if (!full.trim()) return null;
      const preview = previewText(full);
      if (!isLongerThanPreview(full, preview) && !full.includes('\n')) return null;
      return { preview, body: full };
    }
    return null;
  };

  const partsFor = (item: GroupActivity): Part[] => {
    const id = item.targetId ?? '';
    const detail = item.detail ?? '';
    const groupLink = { text: 'the group', onPress: onShowGroup };
    const target = { text: item.targetUser?.name || 'a former member', onPress: memberLink(item.targetUser?.id) };
    const expandable = expandableFor(item);
    const expanded = !!expandedIds[item.id];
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
        return ['created poll ', { text: detail || 'Untitled', onPress: go(scopedPollHref(navCtx.pathname ?? '/groups', id, groupId)) }];
      case 'post_created':
        if (expandable) {
          return [
            'posted ',
            {
              text: expanded ? expandable.title || expandable.preview : expandable.preview || 'a post',
              onPress: () => toggleExpanded(item.id),
            },
          ];
        }
        return ['posted ', { text: detail || 'a post', onPress: go(groupForumHref(groupId, { postId: id }, navCtx.pathname)) }];
      case 'announcement_created':
        if (expandable) {
          return [
            'announced ',
            {
              text: expanded ? expandable.body : expandable.preview || 'an announcement',
              onPress: () => toggleExpanded(item.id),
            },
          ];
        }
        return ['announced ', { text: detail || 'an announcement', onPress: () => onShowAnnouncement(id) }];
      case 'announcement_updated':
        if (expandable) {
          return [
            'updated announcement ',
            {
              text: expanded ? expandable.body : expandable.preview || 'Announcement',
              onPress: () => toggleExpanded(item.id),
            },
          ];
        }
        return ['updated announcement ', { text: detail || 'Announcement', onPress: () => onShowAnnouncement(id) }];
      case 'group_updated': {
        const fields = visibleUpdateFields(item.fields);
        const values = item.values;
        const labels = fields.map((f) => FIELD_LABELS[f]).filter(Boolean);
        if (!values || Object.keys(values).length === 0) {
          if (labels.length === 1 && labels[0] === 'name' && detail) {
            return ['renamed the group to ', { text: detail, onPress: onShowGroup }];
          }
          const others = detail ? labels.filter((f) => f !== 'name') : labels;
          if (detail) {
            return ['renamed the group to ', { text: detail, onPress: onShowGroup }, ` and updated its ${joinList(others)}`];
          }
          return ['updated ', { text: others.length ? updatedFieldsLabel(others) : 'group info', onPress: onShowGroup }];
        }
        const others = fields.filter((f) => (f as string) !== 'name');
        const clauses = others.map((f) => updateClause(f, values)).filter(Boolean);
        if (fields.some((f) => (f as string) === 'name') && detail) {
          if (clauses.length === 0) {
            return ['renamed the group to ', { text: detail, onPress: onShowGroup }];
          }
          return ['renamed the group to ', { text: detail, onPress: onShowGroup }, ` and ${joinList(clauses)}`];
        }
        if (clauses.length) return [joinList(clauses)];
        return ['updated ', { text: 'group info', onPress: onShowGroup }];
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
            const expandable = expandableFor(item);
            const expanded = !!expandedIds[item.id] && !!expandable;
            const showPostBody =
              expanded && (item.type as string) === 'post_created' && !!expandable?.body && expandable.body !== expandable.title;
            return (
              <ActivityRow
                key={item.id}
                item={item}
                parts={partsFor(item)}
                onPressUser={memberLink(item.actor?.id)}
                expandedBody={
                  showPostBody ? (
                    <Text style={styles.expandedBody} onPress={() => toggleExpanded(item.id)}>
                      {expandable.body}
                    </Text>
                  ) : null
                }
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
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  icon: { width: 18, lineHeight: LINE_HEIGHT, textAlign: 'center' },
  line: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  avatar: { marginTop: (LINE_HEIGHT - AVATAR_SIZE) / 2 },
  text: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontSize: 13,
    lineHeight: LINE_HEIGHT,
    fontFamily: Fonts.regular,
    color: Colors.textSub,
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere', wordBreak: 'break-word' } as const) : null),
  },
  link: {
    fontFamily: Fonts.semiBold,
    color: Colors.text,
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere', wordBreak: 'break-word' } as const) : null),
  },
  time: { color: Colors.textMuted },
  expandedBody: {
    marginTop: 8,
    marginLeft: 28,
    fontSize: 13,
    lineHeight: LINE_HEIGHT,
    fontFamily: Fonts.regular,
    color: Colors.textSub,
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere', wordBreak: 'break-word' } as const) : null),
  },
  moreBtn: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  more: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.textSub },
}));
