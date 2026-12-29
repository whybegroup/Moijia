import { PrismaClient } from '@prisma/client';
import { groupStorage } from './GroupStorageService';
import { NotificationService } from './NotificationService';
import { MAIL_FOOTER, sendOwnerEmail, type ReceiptSection } from './EmailService';
import { httpError } from '../utils/httpError';
import { partitionKeptGroups, serializeGroupIdsJson } from '../utils/groupSelection';
import { purgeGroupCompletely } from './groupPurge';
import { recordPurchase } from './PurchaseHistoryService';
import { fetchProSnapshot } from './RevenueCatService';
import type { OwnedGroupQuota, SubscriptionCancelCheck } from '../models/Group';
import {
  FREE_OWNED_GROUP_LIMIT,
  GROUP_TIERS,
  formatStorageBytes,
  parseSizeTier,
  sizeTierRank,
  storageBytesToDb,
  storageCapForTier,
  type GroupSizeTier,
} from '../utils/groupStorageLimits';
import {
  PRO_DISPLAY_PRICE_LABEL,
  PRO_MONTHLY_PRICE_LABEL,
  PRO_PRODUCT_ID,
  downgradeGraceMs,
  ownedGroupCapacity,
  parseSubscriptionTier,
  planLabel,
  sizeForNewGroup,
  subscriptionRank,
  tierAllowsSize,
  type SubscriptionTier,
} from '../utils/subscriptionTiers';
import { formatInstantInTimeZone as formatMailDate } from '../utils/timeZone';

const prisma = new PrismaClient();
const notificationService = new NotificationService();

export interface ProSubscriptionSnapshot {
  proActive: boolean;
  proRenewing: boolean;
  expiresAt: Date | null;
  /** Start of the current provider period. */
  purchasedAt: Date | null;
  /**
   * False on a RENEWAL event. A repeat of a period already stored as cancelled
   * must not turn auto-renew back on. A later period still can.
   */
  resumeRenewal?: boolean;
}

function validDate(value: Date | null | undefined): Date | null {
  if (!value || Number.isNaN(value.getTime())) return null;
  return value;
}

/** True when the store moved this instant forward into a new billing period. */
function dateMoved(next: Date | null, prev: Date | null): boolean {
  if (!next || !prev) return false;
  return next.getTime() > prev.getTime() + 1000;
}

type OwnedGroupRow = { id: string; name: string; sizeTier: string; deletedAt: Date | null };

export type GroupUploadLimit =
  | { kind: 'default' }
  | { kind: 'closed'; message: string }
  | { kind: 'capped'; maxBytes: number; message: string };

function downgradeNotice(
  when: string,
  keep: OwnedGroupRow[],
  deleting: OwnedGroupRow[],
  hasAlreadyDeleted: boolean,
  planName = 'Pro'
): string {
  const ended = `${planName} has ended.`;
  if (deleting.length === 0 && !hasAlreadyDeleted) {
    return `${ended} Until ${when} you can download, delete files, or transfer a group. New uploads stop once a group is over 1 GB. On ${when} the groups you keep become Small (1 GB), and older files over that limit are removed.`;
  }
  if (deleting.length === 0) {
    const kept = keep.map((group) => group.name).join(', ');
    const size = kept
      ? `The groups you keep (${kept}) become Small (1 GB), and older files over that limit are removed. `
      : '';
    return `${ended} On ${when}, groups you already deleted are permanently removed and cannot be restored. ${size}`.trim();
  }
  const kept = keep.map((group) => group.name).join(', ') || 'none';
  const removed = deleting.map((group) => group.name).join(', ');
  const lines = [
    `${ended} On ${when}, you can keep up to two groups you own. Currently kept: ${kept}.`,
  ];
  if (removed) {
    lines.push(`These groups will be permanently deleted: ${removed}.`);
  }
  lines.push(
    `On the Groups tab, tap "Change which groups to keep" before then to pick different groups. Until ${when} you can download, delete files, or transfer a group. New uploads stop once a kept group is over 1 GB. On ${when} those groups become Small (1 GB), and older files over that limit are removed.`
  );
  if (hasAlreadyDeleted) {
    lines.push('Groups you already deleted are permanently removed on that date and cannot be restored.');
  }
  return lines.join(' ');
}

/** Plain note for the grace window. No receipt, price, or legal footer. */
function endedPlanMail(input: {
  planName: string;
  when: string;
  keep: OwnedGroupRow[];
  deleting: OwnedGroupRow[];
  hasAlreadyDeleted: boolean;
}): { subject: string; body: string } {
  const kept = input.keep.map((group) => group.name).join(', ') || 'None';
  const removed = input.deleting.map((group) => group.name).join(', ');
  const lines = [
    `Your Moijia ${input.planName} subscription has ended. The groups you own stay as they are until ${input.when}.`,
    '',
    `Groups you keep: ${kept}`,
  ];
  if (removed) lines.push(`Will be deleted on ${input.when}: ${removed}`);
  lines.push('');
  if (removed) {
    lines.push(
      `Before ${input.when}, open Groups and tap "Change which groups to keep" to choose up to two groups to keep.`
    );
  }
  lines.push(
    `You can download files, delete files, or transfer a group until ${input.when}. After that date the groups you keep hold 1 GB. Older files over that limit are removed, and new uploads stop once a group is over 1 GB.`
  );
  if (input.hasAlreadyDeleted) {
    lines.push(`Groups you already deleted are removed on ${input.when} and cannot be restored.`);
  }
  return {
    subject: `Your Moijia ${input.planName} subscription has ended`,
    body: lines.join('\n'),
  };
}

export class GroupBillingService {
  public sizeForNewGroup(tier: SubscriptionTier, requested: unknown): GroupSizeTier {
    return sizeForNewGroup(tier, requested);
  }

  public async ownedGroupCount(userId: string): Promise<number> {
    return prisma.groupMember.count({
      where: {
        userId,
        role: 'owner',
        status: 'active',
        group: { deletedAt: null },
      },
    });
  }

  /** Reports whether owned groups already fit the free plan. Cancelling is still allowed. */
  public async getSubscriptionCancelCheck(userId: string): Promise<SubscriptionCancelCheck> {
    const owned = await this.ownedGroups(userId);
    const cap = storageCapForTier('small');
    const overStorage: SubscriptionCancelCheck['overStorage'] = [];
    for (const group of owned) {
      const usedBytes = await groupStorage.getUsedStorageBytes(group.id);
      if (usedBytes > cap) {
        overStorage.push({ id: group.id, name: group.name, usedBytes });
      }
    }
    overStorage.sort((a, b) => b.usedBytes - a.usedBytes);
    return {
      allowed: owned.length <= FREE_OWNED_GROUP_LIMIT && overStorage.length === 0,
      ownedCount: owned.length,
      overStorage,
    };
  }

  public async getOwnedGroupQuota(userId: string): Promise<OwnedGroupQuota> {
    const [ownedGroupCount, user] = await Promise.all([
      this.ownedGroupCount(userId),
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          subscriptionTier: true,
          subscriptionExpiresAt: true,
          subscriptionStartedAt: true,
          subscriptionWillRenew: true,
          downgradeAt: true,
          subscriptionWarning: true,
        },
      }),
    ]);
    const subscriptionTier = parseSubscriptionTier(user?.subscriptionTier);
    const groupCapacity = ownedGroupCapacity(subscriptionTier);
    const canCreateGroup = groupCapacity == null || ownedGroupCount < groupCapacity;
    const subscriptionWillRenew = user?.subscriptionWillRenew ?? false;
    const downgradeAt = user?.downgradeAt ?? null;
    const graceStarted = !!downgradeAt;
    const downgradePending = this.subscriptionEnding({
      subscriptionTier,
      subscriptionWillRenew,
      subscriptionExpiresAt: user?.subscriptionExpiresAt ?? null,
      downgradeAt,
    });
    let choosingKeepers = false;
    let ownershipKeepCount: number | null = null;
    let keptGroupIds: string[] = [];
    if (downgradePending) {
      const { keep, remove } = await this.classifyOwnedGroups(userId);
      choosingKeepers = remove.some((group) => !group.deletedAt);
      ownershipKeepCount = choosingKeepers ? FREE_OWNED_GROUP_LIMIT : null;
      if (choosingKeepers) keptGroupIds = keep.map((group) => group.id);
    }
    const periodLabel =
      subscriptionTier === 'pro' && user?.subscriptionExpiresAt
        ? subscriptionWillRenew
          ? 'Renews'
          : 'Expires'
        : null;
    return {
      ownedGroupCount,
      subscriptionTier,
      planLabel: planLabel(subscriptionTier),
      priceLabel: subscriptionTier === 'pro' ? PRO_DISPLAY_PRICE_LABEL : null,
      proPriceLabel: PRO_DISPLAY_PRICE_LABEL,
      periodLabel,
      groupCapacity,
      canCreateGroup,
      createLimitMessage: canCreateGroup
        ? null
        : this.ownedGroupLimitMessage(subscriptionTier, groupCapacity ?? 0),
      canChooseGroupSize: subscriptionTier === 'enterprise',
      showUpgrade: subscriptionTier === 'free',
      showManage: subscriptionTier === 'pro',
      subscriptionExpiresAt: user?.subscriptionExpiresAt ?? null,
      subscriptionStartedAt: user?.subscriptionStartedAt ?? null,
      subscriptionWillRenew,
      downgradeAt,
      downgradePending,
      graceStarted,
      choosingKeepers,
      plannedDowngradeAt: this.effectiveDowngradeAt({
        subscriptionTier,
        subscriptionWillRenew,
        subscriptionStartedAt: user?.subscriptionStartedAt ?? null,
        subscriptionExpiresAt: user?.subscriptionExpiresAt ?? null,
        downgradeAt,
      }),
      ownershipKeepCount,
      keptGroupIds,
      subscriptionWarning: user?.subscriptionWarning?.trim() || null,
    };
  }

  /** Save which owned groups survive the pending downgrade. */
  public async setKeptGroups(userId: string, groupIds: string[]): Promise<OwnedGroupQuota> {
    const ids = [...new Set(groupIds)];
    if (ids.length > FREE_OWNED_GROUP_LIMIT) {
      throw httpError(400, `You can keep up to ${FREE_OWNED_GROUP_LIMIT} groups.`);
    }
    const quota = await this.getOwnedGroupQuota(userId);
    if (!quota.choosingKeepers) throw httpError(409, 'There are no groups to choose from right now.');
    if (quota.downgradeAt && new Date(quota.downgradeAt).getTime() <= Date.now()) {
      throw httpError(409, 'The time to choose groups has passed.');
    }
    const { active } = await this.classifyOwnedGroups(userId);
    const owned = new Set(active.map((group) => group.id));
    if (ids.some((id) => !owned.has(id))) throw httpError(400, 'You can only keep groups you own.');
    await prisma.user.update({
      where: { id: userId },
      data: { keptGroupsJson: serializeGroupIdsJson(ids) },
    });
    return this.getOwnedGroupQuota(userId);
  }

  /** Read the store and apply it. The client does not send entitlement math. */
  public async refreshSubscriptionFromStore(userId: string): Promise<OwnedGroupQuota> {
    const snapshot = await fetchProSnapshot(userId);
    if (!snapshot) return this.getOwnedGroupQuota(userId);
    return this.syncSubscription(userId, snapshot);
  }

  public async assertCanCreateOwnedGroup(userId: string): Promise<OwnedGroupQuota> {
    const quota = await this.getOwnedGroupQuota(userId);
    if (quota.canCreateGroup) return quota;
    throw httpError(403, quota.createLimitMessage ?? 'Group limit reached.', { code: 'owned_group_limit' });
  }

  private ownedGroupLimitMessage(tier: SubscriptionTier, cap: number): string {
    return tier === 'pro'
      ? `Pro includes up to ${cap} groups. Contact sales@moijia.com about Enterprise for more.`
      : `Free includes up to ${cap} groups. Upgrade to Pro in Profile > Subscription to create up to 10 groups.`;
  }

  private subscriptionEnding(user: {
    subscriptionTier: SubscriptionTier;
    subscriptionWillRenew: boolean;
    subscriptionExpiresAt: Date | null;
    downgradeAt: Date | null;
  }): boolean {
    if (user.downgradeAt) return true;
    if (user.subscriptionTier === 'enterprise' && user.subscriptionExpiresAt) return true;
    return user.subscriptionTier === 'pro' && user.subscriptionWillRenew === false;
  }

  private effectiveDowngradeAt(user: {
    subscriptionTier: SubscriptionTier;
    subscriptionWillRenew: boolean;
    subscriptionStartedAt: Date | null;
    subscriptionExpiresAt: Date | null;
    downgradeAt: Date | null;
  }): Date | null {
    if (!this.subscriptionEnding(user)) return null;
    if (user.downgradeAt) return user.downgradeAt;
    if (!user.subscriptionExpiresAt) return null;
    return new Date(
      user.subscriptionExpiresAt.getTime() +
        downgradeGraceMs(user.subscriptionStartedAt, user.subscriptionExpiresAt)
    );
  }

  public async assertCanReceiveGroup(input: {
    fromUserId: string;
    toUserId: string;
    groupSize: GroupSizeTier;
  }): Promise<void> {
    const [from, to, owned] = await Promise.all([
      prisma.user.findUnique({
        where: { id: input.fromUserId },
        select: { subscriptionTier: true },
      }),
      prisma.user.findUnique({
        where: { id: input.toUserId },
        select: { subscriptionTier: true },
      }),
      this.ownedGroupCount(input.toUserId),
    ]);
    if (!to) throw httpError(404, 'Member not found');
    const fromTier = parseSubscriptionTier(from?.subscriptionTier);
    const toTier = parseSubscriptionTier(to.subscriptionTier);
    if (subscriptionRank(toTier) < subscriptionRank(fromTier)) {
      throw httpError(
        403,
        'Transfer ownership to an admin on an equal or higher plan.'
      );
    }
    if (!tierAllowsSize(toTier, input.groupSize)) {
      throw httpError(
        403,
        `This admin's ${planLabel(toTier)} plan cannot own a ${GROUP_TIERS[input.groupSize].label} group.`
      );
    }
    const cap = ownedGroupCapacity(toTier);
    if (cap != null && owned >= cap) {
      throw httpError(403, 'That admin is already at their group limit.');
    }
  }

  /**
   * Store Pro onto the user. Enterprise is assigned outside the app and is left alone.
   * Dates come from the provider. After that period ends, groups stay for half of it.
   * Then up to two chosen owned groups are kept and become Small, and the rest are permanently deleted.
   */
  public async syncSubscription(userId: string, input: ProSubscriptionSnapshot): Promise<OwnedGroupQuota> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        subscriptionTier: true,
        subscriptionStartedAt: true,
        subscriptionExpiresAt: true,
        subscriptionProductId: true,
        subscriptionWillRenew: true,
      },
    });
    if (!user) throw httpError(404, 'User not found');

    const tier = parseSubscriptionTier(user.subscriptionTier);
    if (tier === 'enterprise') return this.getOwnedGroupQuota(userId);

    const purchasedAt = validDate(input.purchasedAt);
    const storeExpires = validDate(input.expiresAt);
    const storedStart = validDate(user.subscriptionStartedAt);
    const storedExpires = validDate(user.subscriptionExpiresAt);
    const startedAt = purchasedAt ?? storedStart;
    const expiresAt = storeExpires ?? storedExpires;
    const inPaidPeriod = input.proActive;

    if (inPaidPeriod) {
      const becomingPro = tier !== 'pro';
      const periodAdvanced =
        tier === 'pro' &&
        (dateMoved(purchasedAt, storedStart) || dateMoved(storeExpires, storedExpires));
      const samePeriod = !dateMoved(purchasedAt, storedStart) && !dateMoved(storeExpires, storedExpires);
      const keepCancelled =
        input.resumeRenewal === false &&
        tier === 'pro' &&
        user.subscriptionWillRenew === false &&
        samePeriod;
      const renewing = input.proRenewing && !keepCancelled;
      const resumedRenewal = tier === 'pro' && user.subscriptionWillRenew === false && renewing && !periodAdvanced;
      const cancelledRenewal = tier === 'pro' && user.subscriptionWillRenew === true && !renewing;
      const notice = becomingPro ? 'subscribe' : periodAdvanced && renewing ? 'renewed' : resumedRenewal ? 'resumed' : null;
      const proData = {
        subscriptionTier: 'pro',
        subscriptionStartedAt: startedAt,
        subscriptionExpiresAt: expiresAt,
        subscriptionProductId: PRO_PRODUCT_ID,
        subscriptionWillRenew: renewing,
        downgradeAt: null,
        ...(renewing ? { keptGroupsJson: null } : {}),
      };
      let claimed = true;
      if (notice === 'subscribe') {
        const result = await prisma.user.updateMany({
          where: { id: userId, NOT: { subscriptionTier: 'pro' } },
          data: proData,
        });
        claimed = result.count > 0;
      } else if (periodAdvanced && cancelledRenewal) {
        const result = await prisma.user.updateMany({
          where: dateMoved(storeExpires, storedExpires)
            ? { id: userId, subscriptionExpiresAt: storedExpires, subscriptionWillRenew: true }
            : { id: userId, subscriptionStartedAt: storedStart, subscriptionWillRenew: true },
          data: proData,
        });
        claimed = result.count > 0;
      } else if (notice === 'renewed') {
        const result = await prisma.user.updateMany({
          where: dateMoved(storeExpires, storedExpires)
            ? { id: userId, subscriptionExpiresAt: storedExpires }
            : { id: userId, subscriptionStartedAt: storedStart },
          data: proData,
        });
        claimed = result.count > 0;
      } else if (notice === 'resumed') {
        const result = await prisma.user.updateMany({
          where: { id: userId, subscriptionTier: 'pro', subscriptionWillRenew: false },
          data: proData,
        });
        claimed = result.count > 0;
      } else if (cancelledRenewal) {
        const result = await prisma.user.updateMany({
          where: { id: userId, subscriptionTier: 'pro', subscriptionWillRenew: true },
          data: proData,
        });
        claimed = result.count > 0;
      }
      if ((!notice && !cancelledRenewal) || !claimed) {
        await prisma.user.update({ where: { id: userId }, data: proData });
      }
      await this.clearOwnedGrace(userId);
      if (becomingPro) {
        await this.upgradeOwnedGroupsToMedium(userId);
      }
      if (notice && claimed) {
        const intro =
          notice === 'subscribe'
            ? 'Thanks for subscribing to Moijia Pro. Groups you own are Medium (10 GB), and you can create up to 10.'
            : notice === 'renewed'
              ? 'Your Moijia Pro subscription renewed. Groups you own stay Medium (10 GB), and you can create up to 10.'
              : 'Your Moijia Pro subscription is set to renew again. Groups you own stay Medium (10 GB), and you can create up to 10.';
        await this.confirmProSubscription({
          userId,
          intro,
          expiresAt,
          renewing,
          subject:
            notice === 'renewed'
              ? 'Your Moijia Pro subscription renewed'
              : notice === 'resumed'
                ? 'Your Moijia Pro subscription will renew'
                : undefined,
          historyDetail: notice === 'resumed' ? 'Set to renew again' : PRO_MONTHLY_PRICE_LABEL,
        });
      }
      if (cancelledRenewal && claimed) {
        const timeZone = await this.timeZoneFor(userId);
        const through = expiresAt ? formatMailDate(expiresAt, timeZone) : 'the end of this period';
        await this.confirmProSubscription({
          userId,
          kind: 'cancel',
          title: 'Pro cancelled',
          intro: `Your Moijia Pro subscription is cancelled. Pro stays active through ${through}.`,
          expiresAt,
          renewing: false,
          subject: 'Your Moijia Pro subscription is cancelled',
          historyDetail: `Access through ${through}`,
        });
      }
      await this.applyDueGracePeriods();
      return this.getOwnedGroupQuota(userId);
    }

    const wasPro = tier === 'pro' || user.subscriptionProductId === PRO_PRODUCT_ID;
    const endedPro = wasPro && tier === 'pro';
    const freeData = {
      subscriptionTier: 'free',
      subscriptionWillRenew: false,
      subscriptionStartedAt: startedAt,
      subscriptionExpiresAt: expiresAt ?? user.subscriptionExpiresAt,
      subscriptionProductId: wasPro ? PRO_PRODUCT_ID : null,
    };
    const ended = endedPro
      ? await prisma.user.updateMany({
          where: { id: userId, subscriptionTier: 'pro' },
          data: freeData,
        })
      : { count: 0 };
    if (ended.count === 0) {
      await prisma.user.update({ where: { id: userId }, data: freeData });
    }

    if (ended.count > 0) {
      const periodEnd = expiresAt ?? storedExpires ?? new Date();
      const downgradeAt = new Date(periodEnd.getTime() + downgradeGraceMs(startedAt, periodEnd));
      const downgrading = await this.scheduleDowngrade(userId, downgradeAt);
      if (!downgrading) {
        const owned = await this.ownedGroups(userId);
        const names = owned.map((group) => group.name);
        const groups = names.length
          ? `Groups you own: ${names.join(', ')}. They already fit the current limits, so none will be deleted or made smaller.`
          : 'You do not own any groups, so none will be deleted or made smaller.';
        await this.confirmProSubscription({
          userId,
          kind: 'cancel',
          title: 'Pro ended',
          intro:
            'Your Moijia Pro subscription has ended. You are on the Free plan. The groups you own already fit Free, so none will be deleted or reduced in size.',
          expiresAt: periodEnd,
          renewing: false,
          historyDetail: 'Switched to Free',
          plan: 'Free',
          price: '$0.00/mo',
          mail: {
            subject: 'Your Moijia Pro subscription has ended',
            body: `Your Moijia Pro subscription has ended. ${groups}`,
          },
        });
      } else {
        await recordPurchase({
          userId,
          kind: 'cancel',
          title: 'Pro ended',
          detail: `Free plan limits apply on ${formatMailDate(downgradeAt, await this.timeZoneFor(userId))}`,
          productId: PRO_PRODUCT_ID,
        });
      }
    }

    await this.applyDueGracePeriods();
    return this.getOwnedGroupQuota(userId);
  }

  public async upgradeOwnedGroupsToMedium(userId: string): Promise<void> {
    const owned = await this.ownedGroups(userId);
    let raised = 0;
    for (const group of owned) {
      const size = parseSizeTier(group.sizeTier);
      if (sizeTierRank(size) >= sizeTierRank('medium')) continue;
      const cap = storageCapForTier('medium');
      await prisma.group.update({
        where: { id: group.id },
        data: {
          sizeTier: 'medium',
          maxStorageBytes: storageBytesToDb(cap),
          pendingSizeTier: null,
          pendingSource: null,
          graceEndsAt: null,
          graceNotifiedAt: null,
          sizeProductId: null,
          sizeStartedAt: null,
        },
      });
      raised += 1;
    }
    if (raised === 0) return;
    await notificationService
      .createForUsers(
        [userId],
        'Groups updated',
        'Pro raised the groups you own to Medium (10 GB).',
        { type: 'group_storage', icon: 'cloud-circle-outline' }
      )
      .catch(() => undefined);
  }

  /** Enterprise owners pick small, medium, or large. The change applies immediately. */
  public async setOwnedGroupSize(input: {
    groupId: string;
    userId: string;
    sizeTier: GroupSizeTier;
  }): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { subscriptionTier: true },
    });
    if (parseSubscriptionTier(user?.subscriptionTier) !== 'enterprise') {
      throw httpError(403, 'Only an Enterprise plan can choose a group size.');
    }
    const group = await prisma.group.findUnique({
      where: { id: input.groupId },
      select: { id: true, name: true, deletedAt: true, sizeTier: true },
    });
    if (!group || group.deletedAt) throw httpError(404, 'Group not found');
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: input.groupId, userId: input.userId } },
      select: { role: true, status: true },
    });
    if (!member || member.status !== 'active' || member.role !== 'owner') {
      throw httpError(403, 'Must be the group owner to change the group size');
    }
    const next = parseSizeTier(input.sizeTier);
    const current = parseSizeTier(group.sizeTier);
    if (next === current) {
      await this.clearGrace(input.groupId);
      return;
    }
    const cap = storageCapForTier(next);
    if (sizeTierRank(next) < sizeTierRank(current)) {
      await groupStorage.purgeOldestUntilUnderCap(input.groupId, cap);
    }
    await prisma.group.update({
      where: { id: input.groupId },
      data: {
        sizeTier: next,
        maxStorageBytes: storageBytesToDb(cap),
        pendingSizeTier: null,
        pendingSource: null,
        graceEndsAt: null,
        graceNotifiedAt: null,
        sizeProductId: null,
        sizeStartedAt: null,
      },
    });
  }

  /** Enterprise plans with a developer-set end date become Free, then keep groups for half of that span. */
  public async expireEnterprisePlans(): Promise<void> {
    const due = await prisma.user.findMany({
      where: {
        subscriptionTier: 'enterprise',
        subscriptionExpiresAt: { lte: new Date() },
      },
      select: { id: true, timeZone: true, subscriptionStartedAt: true, subscriptionExpiresAt: true },
    });
    for (const user of due) {
      const periodEnd = user.subscriptionExpiresAt ?? new Date();
      const downgradeAt = new Date(
        periodEnd.getTime() + downgradeGraceMs(user.subscriptionStartedAt, periodEnd)
      );
      await prisma.user.update({
        where: { id: user.id },
        data: {
          subscriptionTier: 'free',
          subscriptionWillRenew: false,
          subscriptionProductId: null,
          subscriptionStartedAt: null,
        },
      });
      const scheduled = await this.scheduleDowngrade(user.id, downgradeAt, 'Enterprise');
      await recordPurchase({
        userId: user.id,
        kind: 'cancel',
        title: 'Enterprise ended',
        detail: scheduled
          ? `Free plan limits apply on ${formatMailDate(downgradeAt, user.timeZone)}`
          : 'Switched to Free',
        productId: null,
      });
    }
  }

  /** Free accounts over the free limits get half of their last period before groups are trimmed or deleted. */
  public async scheduleOutstandingFreeDowngrades(): Promise<void> {
    const groups = await prisma.group.findMany({
      where: {
        deletedAt: null,
        sizeTier: { not: 'small' },
        pendingSizeTier: null,
        members: {
          some: {
            role: 'owner',
            status: 'active',
            user: { subscriptionTier: 'free', downgradeAt: null },
          },
        },
      },
      select: {
        members: {
          where: { role: 'owner', status: 'active' },
          select: { userId: true },
        },
      },
    });
    const ownerIds = new Set(groups.flatMap((group) => group.members.map((member) => member.userId)));
    const memberships = await prisma.groupMember.findMany({
      where: {
        role: 'owner',
        status: 'active',
        group: { deletedAt: null },
        user: { subscriptionTier: 'free', downgradeAt: null },
      },
      select: { userId: true },
    });
    const ownedCounts = new Map<string, number>();
    for (const row of memberships) {
      ownedCounts.set(row.userId, (ownedCounts.get(row.userId) ?? 0) + 1);
    }
    for (const [userId, count] of ownedCounts) {
      if (count > FREE_OWNED_GROUP_LIMIT) ownerIds.add(userId);
    }
    if (ownerIds.size === 0) return;
    const users = await prisma.user.findMany({
      where: { id: { in: [...ownerIds] } },
      select: { id: true, subscriptionStartedAt: true, subscriptionExpiresAt: true },
    });
    for (const user of users) {
      const graceMs = downgradeGraceMs(user.subscriptionStartedAt, user.subscriptionExpiresAt);
      await this.scheduleDowngrade(user.id, new Date(Date.now() + graceMs));
    }
  }

  public async scheduleDowngrade(userId: string, downgradeAt: Date, planName = 'Pro'): Promise<boolean> {
    const { keep, remove, active } = await this.classifyOwnedGroups(userId);
    const shrinking = active.filter((group) => parseSizeTier(group.sizeTier) !== 'small');
    const deleting = remove.filter((group) => !group.deletedAt);
    if (shrinking.length === 0 && remove.length === 0) {
      await prisma.user.update({
        where: { id: userId },
        data: { downgradeAt: null, keptGroupsJson: null },
      });
      return false;
    }
    await prisma.user.update({
      where: { id: userId },
      data: { downgradeAt },
    });
    for (const group of shrinking) {
      await this.startGrace(group.id, 'small', downgradeAt);
    }
    const alreadyDeleted = remove.some((group) => group.deletedAt);
    const whenFor = (timeZone: string | null) => formatMailDate(downgradeAt, timeZone);
    await notificationService
      .createForUsersInTheirTimeZone(
        [userId],
        'Plan grace period',
        (timeZone) => downgradeNotice(whenFor(timeZone), keep, deleting, alreadyDeleted, planName),
        { type: 'group_storage', icon: 'warning-outline' }
      )
      .catch(() => undefined);
    for (const group of keep) {
      if (parseSizeTier(group.sizeTier) === 'small') continue;
      const members = await prisma.groupMember.findMany({
        where: { groupId: group.id, status: 'active', userId: { not: userId } },
        select: { userId: true },
      });
      const ids = members.map((member) => member.userId);
      if (ids.length === 0) continue;
      await notificationService
        .createForUsersInTheirTimeZone(
          ids,
          'Group storage will shrink',
          (timeZone) => {
            const when = whenFor(timeZone);
            return `${group.name} becomes Small (1 GB) on ${when}. New uploads stop once it is over 1 GB. Older files over that limit are removed on ${when}. Download anything you need before then.`;
          },
          { type: 'group_storage', icon: 'warning-outline', groupId: group.id, dest: 'group' }
        )
        .catch(() => undefined);
    }
    for (const group of deleting) {
      const members = await prisma.groupMember.findMany({
        where: { groupId: group.id, status: 'active', userId: { not: userId } },
        select: { userId: true },
      });
      const ids = members.map((member) => member.userId);
      if (ids.length === 0) continue;
      await notificationService
        .createForUsersInTheirTimeZone(
          ids,
          'Group will be deleted',
          (timeZone) =>
            `${group.name} will be permanently deleted on ${whenFor(timeZone)} unless its owner chooses to keep it before then.`,
          { type: 'group_storage', icon: 'warning-outline', groupId: group.id, dest: 'group' }
        )
        .catch(() => undefined);
    }
    const ownerZone = await this.timeZoneFor(userId);
    const when = formatMailDate(downgradeAt, ownerZone);
    const mail = endedPlanMail({
      planName,
      when,
      keep,
      deleting,
      hasAlreadyDeleted: alreadyDeleted,
    });
    await this.emailSubscription({
      ownerId: userId,
      intro: mail.body,
      plan: 'Free',
      price: '$0.00/mo',
      expiresAt: downgradeAt,
      renewing: false,
      subject: mail.subject,
      body: mail.body,
    });
    return true;
  }

  public async clearOwnedGrace(userId: string): Promise<void> {
    const owned = await this.ownedGroups(userId);
    await Promise.all(owned.map((group) => this.clearGrace(group.id)));
  }

  public async clearGrace(groupId: string): Promise<void> {
    await prisma.group.update({
      where: { id: groupId },
      data: {
        pendingSizeTier: null,
        pendingSource: null,
        graceEndsAt: null,
        graceNotifiedAt: null,
      },
    });
  }

  public async startGrace(groupId: string, pendingSizeTier: GroupSizeTier, graceEndsAt: Date): Promise<void> {
    const existing = await prisma.group.findUnique({
      where: { id: groupId },
      select: { sizeTier: true, pendingSizeTier: true, graceEndsAt: true },
    });
    if (!existing) return;
    if (parseSizeTier(existing.sizeTier) === pendingSizeTier) {
      await this.clearGrace(groupId);
      return;
    }
    await prisma.group.update({
      where: { id: groupId },
      data: {
        pendingSizeTier,
        pendingSource: 'billing',
        graceEndsAt: existing.graceEndsAt ?? graceEndsAt,
        graceNotifiedAt: existing.pendingSizeTier ? undefined : new Date(),
      },
    });
  }

  public async applyDueGracePeriods(): Promise<void> {
    const now = new Date();
    const dueUsers = await prisma.user.findMany({
      where: { downgradeAt: { lte: now } },
      select: { id: true },
    });
    for (const user of dueUsers) {
      try {
        await this.finishUserDowngrade(user.id);
      } catch (err) {
        console.error('[group-billing] downgrade failed', user.id, err);
      }
    }

    const due = await prisma.group.findMany({
      where: {
        deletedAt: null,
        pendingSizeTier: { not: null },
        graceEndsAt: { lte: new Date() },
      },
      select: { id: true, pendingSizeTier: true },
    });
    for (const group of due) {
      await this.finishGrace(group.id, parseSizeTier(group.pendingSizeTier));
    }
  }

  /**
   * While a downgrade is scheduled, kept groups cannot grow past 1 GB.
   * Groups that will be deleted accept no new uploads.
   */
  public async uploadLimitForGroup(groupId: string): Promise<GroupUploadLimit> {
    const owner = await prisma.groupMember.findFirst({
      where: { groupId, role: 'owner', status: 'active' },
      select: {
        userId: true,
        user: { select: { downgradeAt: true, subscriptionTier: true } },
      },
    });
    const downgradeAt = owner?.user.downgradeAt ?? null;
    if (!owner || !downgradeAt || parseSubscriptionTier(owner.user.subscriptionTier) !== 'free') {
      return { kind: 'default' };
    }
    const when = downgradeAt.toISOString();
    const { keep, remove } = await this.classifyOwnedGroups(owner.userId);
    if (remove.some((group) => group.id === groupId && !group.deletedAt)) {
      return {
        kind: 'closed',
        message: `This group will be deleted on ${when}. New uploads are closed. You can still download or delete files.`,
      };
    }
    if (keep.some((group) => group.id === groupId)) {
      return {
        kind: 'capped',
        maxBytes: storageCapForTier('small'),
        message: `This group is limited to 1 GB until ${when}. Delete files before uploading more. Older files over 1 GB are removed on that date.`,
      };
    }
    return { kind: 'default' };
  }

  /** Dates owned groups are deleted, or kept and reduced to Small, after a downgrade. */
  public async scheduledDowngradeByGroup(
    groupIds: string[]
  ): Promise<{ deletion: Map<string, Date>; reduction: Map<string, Date> }> {
    const result = { deletion: new Map<string, Date>(), reduction: new Map<string, Date>() };
    const unique = [...new Set(groupIds.filter(Boolean))];
    if (unique.length === 0) return result;
    const owners = await prisma.groupMember.findMany({
      where: { groupId: { in: unique }, role: 'owner', status: 'active' },
      select: { userId: true },
    });
    const userIds = [...new Set(owners.map((owner) => owner.userId))];
    if (userIds.length === 0) return result;
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        subscriptionTier: true,
        subscriptionWillRenew: true,
        subscriptionStartedAt: true,
        subscriptionExpiresAt: true,
        downgradeAt: true,
      },
    });
    for (const user of users) {
      const at = this.effectiveDowngradeAt({
        subscriptionTier: parseSubscriptionTier(user.subscriptionTier),
        subscriptionWillRenew: user.subscriptionWillRenew,
        subscriptionStartedAt: user.subscriptionStartedAt,
        subscriptionExpiresAt: user.subscriptionExpiresAt,
        downgradeAt: user.downgradeAt,
      });
      if (!at) continue;
      const { keep, remove } = await this.classifyOwnedGroups(user.id);
      for (const group of remove) {
        if (!group.deletedAt) result.deletion.set(group.id, at);
      }
      for (const group of keep) {
        if (parseSizeTier(group.sizeTier) !== 'small') result.reduction.set(group.id, at);
      }
    }
    return result;
  }

  private async finishUserDowngrade(userId: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { subscriptionTier: true, downgradeAt: true },
    });
    if (!user?.downgradeAt || user.downgradeAt.getTime() > Date.now()) return;
    if (parseSubscriptionTier(user.subscriptionTier) !== 'free') {
      await prisma.user.update({ where: { id: userId }, data: { downgradeAt: null, keptGroupsJson: null } });
      return;
    }

    const { keep, remove } = await this.classifyOwnedGroups(userId);
    const deletedNames: string[] = [];
    for (const group of remove) {
      const members = await prisma.groupMember.findMany({
        where: { groupId: group.id, status: 'active', userId: { not: userId } },
        select: { userId: true },
      });
      const removed = await purgeGroupCompletely(group.id);
      if (!removed) continue;
      deletedNames.push(group.name);
      const ids = members.map((member) => member.userId);
      if (ids.length === 0 || group.deletedAt) continue;
      await notificationService
        .createForUsers(
          ids,
          'Group deleted',
          `${group.name} was permanently deleted because the owner's plan ended.`,
          { type: 'group_storage', icon: 'warning-outline' }
        )
        .catch(() => undefined);
    }

    const smallCap = storageCapForTier('small');
    for (const group of keep) {
      const used = await groupStorage.getUsedStorageBytes(group.id);
      if (parseSizeTier(group.sizeTier) === 'small' && used <= smallCap) {
        await this.clearGrace(group.id);
        continue;
      }
      await this.finishGrace(group.id, 'small');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { downgradeAt: null, keptGroupsJson: null },
    });
    if (deletedNames.length === 0) return;
    await notificationService
      .createForUsers(
        [userId],
        'Groups deleted',
        `These groups were permanently deleted: ${deletedNames.join(', ')}.`,
        { type: 'group_storage', icon: 'warning-outline' }
      )
      .catch(() => undefined);
  }

  public async finishGrace(groupId: string, pending: GroupSizeTier): Promise<string | null> {
    const cap = storageCapForTier(pending);
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { name: true },
    });
    if (!group) return null;
    const owner = await prisma.groupMember.findFirst({
      where: { groupId, role: 'owner', status: 'active' },
      select: { userId: true },
    });
    await groupStorage.purgeOldestUntilUnderCap(groupId, cap);
    await prisma.group.update({
      where: { id: groupId },
      data: {
        sizeTier: pending,
        pendingSizeTier: null,
        pendingSource: null,
        graceEndsAt: null,
        graceNotifiedAt: null,
        sizeProductId: null,
        sizeStartedAt: null,
        maxStorageBytes: storageBytesToDb(cap),
      },
    });
    if (group) {
      await this.notifyOwnerAndAdmins(
        groupId,
        'Group size updated',
        `${group.name} is now a ${GROUP_TIERS[pending].label} group (${formatStorageBytes(cap)}).`
      );
    }
    return owner?.userId ?? null;
  }

  private async classifyOwnedGroups(userId: string): Promise<{
    keep: OwnedGroupRow[];
    remove: OwnedGroupRow[];
    active: OwnedGroupRow[];
  }> {
    const [rows, user] = await Promise.all([
      this.ownedGroupRows(userId),
      prisma.user.findUnique({
        where: { id: userId },
        select: { keptGroupsJson: true, groupOrderJson: true },
      }),
    ]);
    const active = rows.filter((group) => !group.deletedAt);
    const alreadyDeleted = rows.filter((group) => group.deletedAt);
    const { keep, remove } = partitionKeptGroups(
      active,
      user?.keptGroupsJson,
      user?.groupOrderJson,
      FREE_OWNED_GROUP_LIMIT
    );
    return { keep, remove: [...remove, ...alreadyDeleted], active };
  }

  private async ownedGroupRows(userId: string): Promise<OwnedGroupRow[]> {
    const rows = await prisma.groupMember.findMany({
      where: { userId, role: 'owner', status: 'active' },
      select: { group: { select: { id: true, name: true, sizeTier: true, deletedAt: true } } },
    });
    return rows.map((row) => row.group);
  }

  private async ownedGroups(userId: string): Promise<Array<{ id: string; name: string; sizeTier: string }>> {
    const rows = await prisma.groupMember.findMany({
      where: {
        userId,
        role: 'owner',
        status: 'active',
        group: { deletedAt: null },
      },
      select: { group: { select: { id: true, name: true, sizeTier: true } } },
    });
    return rows.map((row) => row.group);
  }

  private async confirmProSubscription(input: {
    userId: string;
    kind?: 'subscription' | 'cancel';
    title?: string;
    intro: string;
    expiresAt: Date | null;
    renewing: boolean;
    subject?: string;
    dateLabel?: string;
    historyDetail: string;
    plan?: string;
    price?: string;
    /** Plain email. Skips the receipt and the legal footer. */
    mail?: { subject: string; body: string };
  }): Promise<void> {
    const title = input.title ?? 'Pro subscription';
    await recordPurchase({
      userId: input.userId,
      kind: input.kind ?? 'subscription',
      title: input.kind === 'cancel' ? title : 'Pro',
      detail: input.historyDetail,
      productId: PRO_PRODUCT_ID,
    });
    await notificationService
      .createForUsers([input.userId], title, input.intro, {
        type: 'subscription',
        icon: 'diamond-outline',
      })
      .catch(() => undefined);
    await this.emailSubscription({
      ownerId: input.userId,
      intro: input.intro,
      plan: input.plan ?? 'Pro',
      price: input.price ?? PRO_MONTHLY_PRICE_LABEL,
      expiresAt: input.expiresAt,
      renewing: input.renewing,
      dateLabel: input.dateLabel,
      subject: input.mail?.subject ?? input.subject,
      body: input.mail?.body,
    });
  }

  private async emailSubscription(input: {
    ownerId: string;
    intro: string;
    plan: string;
    price: string;
    expiresAt: Date | null;
    renewing: boolean;
    subject?: string;
    dateLabel?: string;
    extraSections?: ReceiptSection[];
    note?: string;
    /** Plain text only. Skips the receipt, the image, and the legal footer. */
    body?: string;
  }): Promise<void> {
    const owner = await prisma.user.findUnique({
      where: { id: input.ownerId },
      select: { email: true, timeZone: true },
    });
    const to = owner?.email?.includes('@') ? owner.email : null;
    const subject = input.subject ?? 'Your Moijia subscription confirmation';
    if (input.body) {
      console.log(
        `[mail] subscription ${input.ownerId} to=${to ?? 'none'} plan=${input.plan} renewing=${input.renewing} through=${input.expiresAt?.toISOString() ?? 'none'} — ${subject}`
      );
      await sendOwnerEmail({ to, subject, text: input.body }).catch((err) => {
        console.warn('[mail] subscription update failed', err);
      });
      return;
    }
    const sections: ReceiptSection[] = [
      {
        heading: 'YOUR SUBSCRIPTION',
        rows: [
          { label: 'Plan', value: input.plan },
          { label: 'Price', value: input.price },
          {
            label: input.dateLabel ?? (input.renewing ? 'Renews' : 'Access through'),
            value: input.expiresAt ? formatMailDate(input.expiresAt, owner?.timeZone) : 'None',
          },
        ],
      },
      ...(input.extraSections ?? []),
    ];
    const text = [
      input.intro,
      '',
      ...sections.flatMap((section) => [
        section.heading,
        ...section.rows.map((row) => `${row.label}: ${row.value}`),
        '',
      ]),
      ...(input.note ? [input.note, ''] : []),
      MAIL_FOOTER.join('\n\n'),
    ].join('\n');
    console.log(
      `[mail] subscription ${input.ownerId} to=${to ?? 'none'} plan=${input.plan} price=${input.price} renewing=${input.renewing} through=${input.expiresAt?.toISOString() ?? 'none'} — ${subject}`
    );
    await sendOwnerEmail({
      to,
      subject,
      text,
      intro: input.intro,
      sections,
      note: input.note,
    }).catch((err) => {
      console.warn('[mail] subscription update failed', err);
    });
  }

  private async timeZoneFor(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { timeZone: true },
    });
    return user?.timeZone ?? null;
  }

  private async notifyOwnerAndAdmins(groupId: string, title: string, body: string): Promise<void> {
    const members = await prisma.groupMember.findMany({
      where: {
        groupId,
        status: 'active',
        role: { in: ['owner', 'admin'] },
      },
      select: { userId: true },
    });
    const ids = [...new Set(members.map((member) => member.userId))];
    if (ids.length === 0) return;
    await notificationService
      .createForUsers(ids, title, body, {
        type: 'group_storage',
        icon: 'cloud-circle-outline',
        groupId,
        dest: 'group',
      })
      .catch(() => undefined);
  }
}

export const groupBilling = new GroupBillingService();
