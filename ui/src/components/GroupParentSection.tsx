import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';
import type { GroupRelationSummary } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import {
  useClearParentGroup,
  useDecideChildGroupRequest,
  useGroupHierarchy,
  useRemoveChildGroup,
} from '../hooks/api';
import { GroupAvatar } from './GroupAvatar';
import { apiErrorMessage } from '../utils/apiErrors';
import Toast from 'react-native-toast-message';
import { createThemedStyles } from '../constants/createThemedStyles';

type Props = {
  groupId: string;
  userId: string;
  isAdmin: boolean;
};

function canOpenGroup(item: GroupRelationSummary): boolean {
  return item.membershipStatus === 'member' || item.membershipStatus === 'admin';
}

function memberLine(item: GroupRelationSummary): string {
  const n = item.memberCount;
  return n === 1 ? '1 member' : `${n} members`;
}

export function GroupParentSection({ groupId, userId, isAdmin }: Props) {
  const router = useRouter();
  const { data: hierarchy, isLoading } = useGroupHierarchy(groupId, userId);
  const decideChild = useDecideChildGroupRequest(groupId, userId);
  const clearParent = useClearParentGroup(groupId, userId);
  const removeChild = useRemoveChildGroup(groupId, userId);

  const parent = hierarchy?.parent ?? null;
  const pendingParent = hierarchy?.pendingParent ?? null;
  const children = hierarchy?.children ?? [];
  const pendingChildren = hierarchy?.pendingChildren ?? [];
  const showSection =
    isLoading ||
    !!parent ||
    !!pendingParent ||
    children.length > 0 ||
    pendingChildren.length > 0;

  if (!showSection) return null;

  const onDecide = (item: GroupRelationSummary, action: 'approve' | 'reject') => {
    decideChild.mutate(
      { childGroupId: item.groupId, action },
      {
        onError: (err) => {
          Toast.show({ type: 'error', text1: apiErrorMessage(err, 'Could not update request') });
        },
      }
    );
  };

  const onClearParent = () => {
    clearParent.mutate(undefined, {
      onError: (err) => {
        Toast.show({ type: 'error', text1: apiErrorMessage(err, 'Could not remove parent group') });
      },
    });
  };

  const onRemoveChild = (item: GroupRelationSummary) => {
    removeChild.mutate(item.groupId, {
      onError: (err) => {
        Toast.show({ type: 'error', text1: apiErrorMessage(err, 'Could not remove child group') });
      },
    });
  };

  return (
    <View style={styles.wrap}>
      {isLoading ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>PARENT GROUP</Text>
          <View style={styles.card}>
            <View style={styles.emptyRow}>
              <ActivityIndicator size="small" color={Colors.textMuted} />
            </View>
          </View>
        </View>
      ) : null}

      {!isLoading && (parent || pendingParent) ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>PARENT GROUP</Text>
          <View style={styles.card}>
            {parent ? (
              <RelationRow
                item={parent}
                meta={memberLine(parent)}
                last={!pendingParent}
                onOpen={
                  canOpenGroup(parent)
                    ? () => router.push(`/(tabs)/groups/${parent.groupId}` as Href)
                    : undefined
                }
                trailing={
                  isAdmin ? (
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={onClearParent}
                      disabled={clearParent.isPending}
                    >
                      <Text style={styles.declineBtnText}>Remove</Text>
                    </TouchableOpacity>
                  ) : null
                }
              />
            ) : null}
            {pendingParent ? (
              <RelationRow
                item={pendingParent}
                meta="Waiting for their approval"
                last
                trailing={
                  isAdmin ? (
                    <View style={styles.actions}>
                      <View style={styles.pendingBadge}>
                        <Text style={styles.pendingBadgeText}>Pending</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.declineBtn}
                        onPress={onClearParent}
                        disabled={clearParent.isPending}
                      >
                        <Text style={styles.declineBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.pendingBadge}>
                      <Text style={styles.pendingBadgeText}>Pending</Text>
                    </View>
                  )
                }
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {!isLoading && (children.length > 0 || pendingChildren.length > 0) ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>CHILD GROUPS</Text>
          <View style={styles.card}>
            {pendingChildren.map((item, index) => (
              <RelationRow
                key={`pending-${item.groupId}`}
                item={item}
                meta="Wants this group as parent"
                last={index === pendingChildren.length - 1 && children.length === 0}
                trailing={
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => onDecide(item, 'approve')}
                      disabled={decideChild.isPending}
                    >
                      <Text style={styles.approveBtnText}>Approve</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => onDecide(item, 'reject')}
                      disabled={decideChild.isPending}
                    >
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </TouchableOpacity>
                  </View>
                }
              />
            ))}
            {children.map((item, index) => (
              <RelationRow
                key={item.groupId}
                item={item}
                meta={memberLine(item)}
                last={index === children.length - 1}
                onOpen={
                  canOpenGroup(item)
                    ? () => router.push(`/(tabs)/groups/${item.groupId}` as Href)
                    : undefined
                }
                trailing={
                  isAdmin ? (
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => onRemoveChild(item)}
                      disabled={removeChild.isPending}
                    >
                      <Text style={styles.declineBtnText}>Remove</Text>
                    </TouchableOpacity>
                  ) : null
                }
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function RelationRow({
  item,
  meta,
  last,
  onOpen,
  trailing,
}: {
  item: GroupRelationSummary;
  meta: string;
  last: boolean;
  onOpen?: () => void;
  trailing?: ReactNode;
}) {
  const inner = (
    <>
      <GroupAvatar seed={item.avatarSeed ?? item.name} thumbnail={item.thumbnail} size={40} />
      <View style={styles.rowText}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>
    </>
  );
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      {onOpen ? (
        <TouchableOpacity
          style={styles.rowMain}
          onPress={onOpen}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.name}`}
        >
          {inner}
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </TouchableOpacity>
      ) : (
        <View style={styles.rowMain}>{inner}</View>
      )}
      {trailing}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  wrap: { gap: 0 },
  section: { marginHorizontal: 20, marginTop: 12 },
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
  emptyRow: { paddingHorizontal: 16, paddingVertical: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.text },
  meta: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pendingBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.maybeBg,
    borderWidth: 1,
    borderColor: Colors.maybeBorder,
  },
  pendingBadgeText: { fontSize: 11, fontFamily: Fonts.semiBold, color: Colors.maybe },
  approveBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.lg,
    backgroundColor: Colors.going,
  },
  approveBtnText: { fontSize: 12, fontFamily: Fonts.semiBold, color: '#fff' },
  declineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  declineBtnText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
}));
