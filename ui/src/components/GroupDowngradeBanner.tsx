import { Text, View } from 'react-native';
import type { GroupScoped, OwnedGroupQuota } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { GROUP_TIERS, parseSizeTier } from '../utils/groupTiers';
import { formatPlanDate } from '../utils/groupPlanPeriod';
import { createThemedStyles } from '../constants/createThemedStyles';

function formatWhen(raw: Date | string | null | undefined): string | null {
  if (!raw) return null;
  const ends = new Date(raw);
  if (Number.isNaN(ends.getTime())) return null;
  return formatPlanDate(ends);
}

export function GroupDowngradeBanner({
  group,
  quota,
  userId,
  compact = false,
}: {
  group: GroupScoped;
  quota?: OwnedGroupQuota;
  userId: string | null | undefined;
  compact?: boolean;
}) {
  const { deletionScheduledAt } = group;
  const isOwner = !!userId && group.ownerId === userId;
  const inGrace = !!group.pendingSizeTier && !!group.graceEndsAt;
  // False while the plan is still active and the downgrade date is only planned.
  const uploadsClosed = isOwner ? quota?.graceStarted === true : inGrace;

  if (deletionScheduledAt) {
    const deletionWhen = formatWhen(deletionScheduledAt);
    const when = deletionWhen ? `on ${deletionWhen}` : 'soon';
    return (
      <View style={[styles.banner, styles.bannerDanger, compact && styles.bannerCompact]} accessibilityRole="alert">
        <Text style={[styles.title, styles.titleDanger]}>
          {deletionWhen ? `This group will be deleted on ${deletionWhen}` : 'This group will be deleted'}
        </Text>
        <Text style={styles.body}>
          {uploadsClosed
            ? `Unless its owner chooses to keep it, it is permanently deleted ${when}, including its files. New uploads are closed. You can still download or delete files until then.`
            : `Unless its owner chooses to keep it, it is permanently deleted ${when}, including its files. The plan keeps working until it ends. You can still download, delete files, or transfer the group.`}
        </Text>
      </View>
    );
  }

  const reduceAt = inGrace
    ? group.graceEndsAt
    : isOwner && quota?.downgradePending
      ? quota.plannedDowngradeAt
      : group.sizeReductionScheduledAt;
  const ends = formatWhen(reduceAt);
  if (!ends) return null;
  const spec = GROUP_TIERS[inGrace ? parseSizeTier(group.pendingSizeTier) : 'small'];
  if (spec.gb >= GROUP_TIERS[parseSizeTier(group.sizeTier)].gb) return null;

  return (
    <View style={[styles.banner, compact && styles.bannerCompact]} accessibilityRole="alert">
      <Text style={[styles.title, styles.titleWarning]}>
        {`This group will be reduced to ${spec.label} (${spec.gb} GB) on ${ends}`}
      </Text>
      <Text style={styles.body}>
        {inGrace
          ? `New uploads stop once this group is over ${spec.gb} GB. You can still download, delete files, or transfer it until ${ends}. Older files over that limit are removed on that date.`
          : `The plan keeps working until it ends. Older files over ${spec.gb} GB are removed on ${ends}. You can still download, delete files, or transfer the group before then.`}
      </Text>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  banner: {
    alignSelf: 'stretch',
    marginBottom: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: Colors.maybeBg,
    borderBottomWidth: 1,
    borderColor: Colors.maybeBorder,
  },
  bannerCompact: {
    marginBottom: 14,
    paddingHorizontal: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bannerDanger: {
    backgroundColor: Colors.notGoingBg,
    borderColor: Colors.dangerBorder,
  },
  title: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.text, marginBottom: 6 },
  titleDanger: { color: Colors.notGoing },
  titleWarning: { color: Colors.maybe },
  body: { fontSize: 13, lineHeight: 18, fontFamily: Fonts.regular, color: Colors.textSub },
}));
