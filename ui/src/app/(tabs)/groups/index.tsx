import { useState, useCallback, useMemo, type ReactNode } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';
import { Colors, Fonts, Radius } from '../../../constants/theme';
import { getGroupColor, getDefaultGroupThemeFromName, groupAvatarBorderRadius } from '../../../utils/helpers';
import { useEvents, useAllGroupMemberColors, useOwnedGroupQuota, useSetKeptGroups, useFavoriteGroups } from '../../../hooks/api';
import { useCurrentUserContext } from '../../../contexts/CurrentUserContext';
import { GroupAvatar } from '../../../components/GroupAvatar';
import { useListGroups } from '../../../hooks/useListGroups';
import { usePullToRefresh } from '../../../hooks/usePullToRefresh';
import type { GroupScoped } from '@moijia/client';
import { DowngradeNotice } from '../../../components/DowngradeNotice';
import { ListAdCard } from '../../../components/ListAdCard';
import { useAdsEnabled } from '../../../hooks/useAdsEnabled';
import { formatPlanDate } from '../../../utils/groupPlanPeriod';
import { GROUP_TIERS, parseSizeTier, type GroupSizeTier } from '../../../utils/groupTiers';
import { groupAnnouncements } from '../../../utils/groupAnnouncements';
import { apiErrorMessage } from '../../../utils/apiErrors';
import { createThemedStyles } from '../../../constants/createThemedStyles';

type GroupCardProps = {
  group: GroupScoped;
  groupColors: Record<string, string>;
  events: Array<{ groupId: string; start: string }>;
  now: Date;
  upcomingWeekEnd: Date;
  currentUserId: string | null | undefined;
  onOpenGroup: (groupId: string) => void;
  isFavorite: boolean;
  onToggleFavorite: (groupId: string) => void;
  warningNote?: string;
  reductionNote?: string;
  /** When set, the card is a checkbox for keeping this group. */
  selection?: { checked: boolean; disabled: boolean; onToggle: () => void };
};

function GroupCard({
  group: g,
  groupColors,
  events,
  now,
  upcomingWeekEnd,
  currentUserId,
  onOpenGroup,
  isFavorite,
  onToggleFavorite,
  warningNote,
  reductionNote,
  selection,
}: GroupCardProps) {
  const userColorHex = groupColors[g.id] || getDefaultGroupThemeFromName(g.name);
  const p = getGroupColor(userColorHex);
  const announcements = groupAnnouncements(g);
  const announcementTrim = (announcements[0]?.entries[0]?.body ?? '').trim();
  const evCount = events.filter((e) => {
    const start = new Date(e.start);
    return e.groupId === g.id && start >= now && start <= upcomingWeekEnd;
  }).length;

  return (
    <View
      style={[
        styles.groupItemCard,
        !!warningNote && styles.groupItemCardWarning,
        !!reductionNote && styles.groupItemCardReduction,
        selection?.checked && styles.groupItemCardChecked,
      ]}
    >
      <View style={[styles.row, selection && styles.rowSelectable]}>
        <Pressable
          onPress={selection ? selection.onToggle : () => onOpenGroup(g.id)}
          disabled={selection?.disabled}
          style={styles.rowPress}
          accessibilityRole={selection ? 'checkbox' : 'button'}
          accessibilityLabel={selection ? `Keep ${g.name}` : g.name}
          accessibilityState={
            selection ? { checked: selection.checked, disabled: selection.disabled } : undefined
          }
          aria-checked={selection?.checked}
        >
          {selection ? (
            <View
              style={[
                styles.checkbox,
                selection.checked && styles.checkboxChecked,
                selection.disabled && !selection.checked && styles.checkboxDisabled,
              ]}
            >
              {selection.checked ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
            </View>
          ) : null}
          <View style={styles.rowBody}>
            <View style={[styles.groupIconOuter, { backgroundColor: p.cal }]}>
              <View style={styles.groupIconInner}>
                <GroupAvatar seed={g.avatarSeed} thumbnail={g.thumbnail} name={g.name} size={44} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.groupName}>{g.name}</Text>
              <View style={styles.groupMetaRow}>
                <Ionicons name="people-outline" size={13} color={Colors.textMuted} />
                <Text style={styles.groupMeta}>{g.memberCount} members</Text>
              </View>
              {evCount > 0 ? (
                <View style={styles.groupMetaRow}>
                  <Ionicons name="calendar-outline" size={13} color={Colors.textMuted} />
                  <Text style={styles.groupMeta}>{evCount} upcoming events</Text>
                </View>
              ) : null}
              {announcementTrim ? (
                <View style={styles.groupAnnouncementRow}>
                  <Ionicons name="megaphone-outline" size={14} color={Colors.announcement} style={{ flexShrink: 0 }} />
                  <Text style={styles.groupAnnouncementText} numberOfLines={1} ellipsizeMode="tail">
                    {announcementTrim}
                  </Text>
                  {announcements.length > 1 ? (
                    <Text style={styles.groupAnnouncementMore}>{`+${announcements.length - 1}`}</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {g.membershipStatus === 'pending' && (
                <View style={[styles.adminBadge, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
                  <Text style={[styles.adminBadgeText, { color: '#B45309' }]}>Pending</Text>
                </View>
              )}
              {g.ownerId === currentUserId && (
                <View style={[styles.adminBadge, { backgroundColor: '#FEF9C3', borderColor: '#EAB308' }]}>
                  <Text style={[styles.adminBadgeText, { color: '#854D0E' }]}>Owner</Text>
                </View>
              )}
              {g.membershipStatus === 'admin' && g.ownerId !== currentUserId && (
                <View style={styles.adminBadge}>
                  <Text style={styles.adminBadgeText}>Admin</Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>
        {selection ? null : (
          <Pressable
            onPress={() => onToggleFavorite(g.id)}
            hitSlop={6}
            style={styles.favoriteButton}
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? `Remove ${g.name} from favorites` : `Add ${g.name} to favorites`}
            accessibilityState={{ selected: isFavorite }}
          >
            <Ionicons
              name={isFavorite ? 'star' : 'star-outline'}
              size={20}
              color={isFavorite ? '#EAB308' : Colors.textMuted}
            />
          </Pressable>
        )}
      </View>
      {warningNote ? (
        <View style={styles.warningBanner} accessibilityRole="alert">
          <Ionicons name="warning" size={16} color={Colors.notGoing} />
          <Text style={styles.warningNote}>{warningNote}</Text>
        </View>
      ) : null}
      {reductionNote ? (
        <View style={[styles.warningBanner, styles.reductionBanner]} accessibilityRole="alert">
          <Ionicons name="warning" size={16} color={Colors.maybe} />
          <Text style={[styles.warningNote, styles.reductionNote]}>{reductionNote}</Text>
        </View>
      ) : null}
    </View>
  );
}

function deletionWarning(at: Date | string | null | undefined): string {
  const date = at ? formatPlanDate(at) : '';
  return date ? `Will be deleted on ${date}` : 'Will be deleted';
}

function reductionWarning(tier: GroupSizeTier, at: Date | string | null | undefined): string {
  const { label, gb } = GROUP_TIERS[tier];
  const date = at ? formatPlanDate(at) : '';
  return `Will be reduced to ${label} (${gb} GB)${date ? ` on ${date}` : ''}`;
}

function GroupSection({
  label,
  hint,
  spaced,
  children,
}: {
  label: string;
  hint?: string;
  spaced?: boolean;
  children: ReactNode;
}) {
  return (
    <View>
      <View style={[styles.sectionHeader, spaced && styles.sectionHeaderSpaced]}>
        <Text style={styles.sectionLabel}>{label}</Text>
        {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      </View>
      <View style={styles.sectionRows}>{children}</View>
    </View>
  );
}

export default function GroupsScreen() {
  const router = useRouter();
  const { userId: currentUserId } = useCurrentUserContext();
  const adsEnabled = useAdsEnabled();

  const { listGroups, refetch: refetchGroups } = useListGroups(currentUserId ?? '', false);
  const { data: quota, refetch: refetchQuota } = useOwnedGroupQuota(currentUserId ?? '');
  const setKeptGroups = useSetKeptGroups(currentUserId ?? '');
  const { favoriteGroupIds, toggleFavorite, refetch: refetchFavorites } = useFavoriteGroups(
    currentUserId ?? ''
  );
  const favoriteIds = useMemo(() => new Set(favoriteGroupIds), [favoriteGroupIds]);
  const { data: events = [], refetch: refetchEvents } = useEvents({
    userId: currentUserId ?? '',
    groupId: undefined,
  });
  const { data: groupColors = {}, refetch: refetchGroupColors } = useAllGroupMemberColors(
    currentUserId || ''
  );
  const { refreshControl } = usePullToRefresh([
    refetchGroups,
    refetchEvents,
    refetchGroupColors,
    refetchQuota,
    refetchFavorites,
  ]);

  const downgradePending = quota?.downgradePending === true;
  const keepCount = quota?.ownershipKeepCount ?? null;
  const choosingKeepers = quota?.choosingKeepers === true && keepCount != null;
  const downgradeWhen = quota?.plannedDowngradeAt ?? null;

  const myGroups = listGroups.filter((g) => g.ownerId === currentUserId);
  const favoriteGroups = listGroups.filter((g) => favoriteIds.has(g.id));
  const otherGroups = listGroups.filter((g) => !favoriteIds.has(g.id));
  const savedKeptIds =
    quota?.keptGroupIds ?? myGroups.filter((g) => !g.deletionScheduledAt).map((g) => g.id);

  /** Unsaved checkbox selection. Null when the picker is closed. */
  const [draft, setDraft] = useState<string[] | null>(null);
  const showKeeperPicker = choosingKeepers && draft != null;
  const keptIds = new Set(
    (showKeeperPicker ? draft : savedKeptIds).filter((id) => myGroups.some((g) => g.id === id))
  );
  const atLimit = keepCount != null && keptIds.size >= keepCount;

  const toggleKept = (id: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      return keepCount != null && prev.length < keepCount ? [...prev, id] : prev;
    });
  };

  const saveKept = () => {
    setKeptGroups.mutate([...keptIds], {
      onSuccess: () => setDraft(null),
      onError: (e) =>
        Toast.show({ type: 'error', text1: 'Could not save your selection', text2: apiErrorMessage(e) }),
    });
  };

  const now = new Date();
  const upcomingWeekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const openGroup = useCallback(
    (groupId: string) => {
      router.push(`/(tabs)/groups/${groupId}` as import('expo-router').Href);
    },
    [router]
  );

  const renderGroup = (g: GroupScoped) => {
    const owned = choosingKeepers && g.ownerId === currentUserId;
    const checked = keptIds.has(g.id);
    let warningNote: string | undefined;
    if (owned) {
      if (!checked) warningNote = deletionWarning(downgradeWhen ?? g.deletionScheduledAt);
    } else if (g.deletionScheduledAt) {
      warningNote = deletionWarning(g.deletionScheduledAt);
    }
    let reductionNote: string | undefined;
    if (!warningNote) {
      const current = GROUP_TIERS[parseSizeTier(g.sizeTier)].gb;
      const reduceAt =
        downgradePending && g.ownerId === currentUserId ? downgradeWhen : g.sizeReductionScheduledAt;
      if (g.pendingSizeTier && g.graceEndsAt) {
        const next = parseSizeTier(g.pendingSizeTier);
        if (GROUP_TIERS[next].gb < current) reductionNote = reductionWarning(next, g.graceEndsAt);
      } else if (reduceAt && GROUP_TIERS.small.gb < current) {
        reductionNote = reductionWarning('small', reduceAt);
      }
    }
    return (
      <GroupCard
        key={g.id}
        group={g}
        groupColors={groupColors}
        events={events}
        now={now}
        upcomingWeekEnd={upcomingWeekEnd}
        currentUserId={currentUserId}
        onOpenGroup={openGroup}
        isFavorite={favoriteIds.has(g.id)}
        onToggleFavorite={toggleFavorite}
        warningNote={warningNote}
        reductionNote={reductionNote}
        selection={
          showKeeperPicker
            ? {
                checked,
                disabled: setKeptGroups.isPending || (!checked && atLimit),
                onToggle: () => toggleKept(g.id),
              }
            : undefined
        }
      />
    );
  };

  return (
    <View style={styles.page}>
      {listGroups.length === 0 ? (
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.myEmpty}
          refreshControl={refreshControl}
        >
          <Ionicons name="people-outline" size={48} color={Colors.textMuted} style={styles.emptyGlyph} />
          <Text style={styles.emptyTitle}>No groups yet</Text>
          <Text style={styles.emptyDesc}>Create a group or join with an invite code.</Text>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}
          refreshControl={refreshControl}
        >
          {adsEnabled ? (
            <View style={styles.listAd}>
              <ListAdCard />
            </View>
          ) : null}
          {downgradePending ? (
            <DowngradeNotice
              choosing={choosingKeepers}
              when={downgradeWhen}
              graceStarted={quota?.graceStarted === true}
              editingKeepers={showKeeperPicker}
            />
          ) : null}
          {choosingKeepers ? (
            <Pressable
              onPress={showKeeperPicker ? saveKept : () => setDraft([...keptIds])}
              disabled={setKeptGroups.isPending}
              style={[styles.keeperButton, showKeeperPicker && styles.keeperButtonDone]}
              accessibilityRole="button"
            >
              <Text style={[styles.keeperButtonText, showKeeperPicker && styles.keeperButtonTextDone]}>
                {showKeeperPicker ? 'Done' : 'Change which groups to keep'}
              </Text>
            </Pressable>
          ) : null}
          {showKeeperPicker ? (
            <GroupSection
              label={`Keeping ${keptIds.size} of ${keepCount}`}
              hint={atLimit ? 'Uncheck a group to choose another.' : undefined}
            >
              {myGroups.map(renderGroup)}
            </GroupSection>
          ) : (
            <>
              {favoriteGroups.length > 0 ? (
                <GroupSection label={`Favorite Groups (${favoriteGroups.length})`}>
                  {favoriteGroups.map(renderGroup)}
                </GroupSection>
              ) : null}
              {otherGroups.length > 0 ? (
                <GroupSection
                  label={`All Groups (${otherGroups.length})`}
                  spaced={favoriteGroups.length > 0}
                >
                  {otherGroups.map(renderGroup)}
                </GroupSection>
              ) : null}
            </>
          )}
          <View style={styles.listBottomPad} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  page: { flex: 1, backgroundColor: Colors.bg },
  listContainer: { flex: 1 },
  listContent: { paddingHorizontal: 16, flexGrow: 1 },
  listAd: { marginTop: 8 },
  listBottomPad: { height: 100 },
  groupItemCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  groupItemCardChecked: { borderColor: Colors.going },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 },
  rowSelectable: { paddingRight: 14 },
  rowPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingLeft: 14,
  },
  favoriteButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: Radius.sm,
    borderWidth: 2,
    borderColor: Colors.textSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  checkboxDisabled: { opacity: 0.35 },
  groupIconOuter: {
    width: 46,
    height: 46,
    borderRadius: groupAvatarBorderRadius(44) + 1,
    padding: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  groupIconInner: {
    width: 44,
    height: 44,
    borderRadius: groupAvatarBorderRadius(44),
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bg,
  },
  groupName: { fontSize: 15, fontFamily: Fonts.regular, color: Colors.text, marginBottom: 2 },
  groupMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  groupMeta: { fontSize: 12, color: Colors.textMuted, fontFamily: Fonts.regular, flexShrink: 1 },
  groupAnnouncementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    minWidth: 0,
  },
  groupAnnouncementMore: {
    flexShrink: 0,
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.announcement,
    lineHeight: 18,
  },
  groupAnnouncementText: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: Colors.announcement,
    lineHeight: 18,
  },
  adminBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  adminBadgeText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.textSub },
  sectionRows: { gap: 2 },
  sectionHeader: {
    gap: 4,
    marginTop: 8,
    marginBottom: 8,
  },
  sectionHeaderSpaced: { marginTop: 18 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sectionHint: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textSub },
  groupItemCardWarning: { borderColor: Colors.dangerBorder },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: Colors.notGoingBg,
    borderTopWidth: 1,
    borderTopColor: Colors.dangerBorder,
  },
  warningNote: { flex: 1, fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.notGoing },
  groupItemCardReduction: { borderColor: Colors.maybeBorder },
  reductionBanner: { backgroundColor: Colors.maybeBg, borderTopColor: Colors.maybeBorder },
  reductionNote: { color: Colors.maybe },
  keeperButton: {
    marginTop: 6,
    marginBottom: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  keeperButtonDone: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  keeperButtonText: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text },
  keeperButtonTextDone: { color: Colors.accentFg },
  myEmpty: { alignItems: 'center', paddingTop: 24, paddingHorizontal: 24, paddingBottom: 8 },
  emptyGlyph: { marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontFamily: Fonts.bold, color: Colors.text, marginBottom: 6 },
  emptyDesc: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
}));
