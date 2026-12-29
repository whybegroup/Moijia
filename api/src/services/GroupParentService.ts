import { PrismaClient } from '@prisma/client';
import type {
  GroupBreadcrumbTrail,
  GroupHierarchy,
  GroupRelationSummary,
  MembershipStatus,
} from '../models';
import { httpError } from '../utils/httpError';
import { NotificationService } from './NotificationService';
import { recordGroupInfoUpdate } from './GroupActivityService';

const prisma = new PrismaClient();
const notificationService = new NotificationService();

function normalizeInviteCode(raw: string): string {
  let value = raw.trim();
  const joinMatch = value.match(/\/join\/([A-Za-z0-9]+)/i);
  if (joinMatch) value = joinMatch[1];
  return value.toUpperCase();
}

function membershipStatusOf(
  role: string | undefined,
  status: string | undefined
): MembershipStatus {
  if (!status) return 'none';
  if (status === 'pending') return 'pending';
  if (status !== 'active') return 'none';
  if (role === 'owner' || role === 'admin') return 'admin';
  return 'member';
}

async function requireActiveMember(groupId: string, userId: string) {
  const member = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { status: true, role: true },
  });
  if (!member || member.status !== 'active') {
    throw httpError(403, 'Must be an active member');
  }
  return member;
}

async function requireAdmin(groupId: string, userId: string, message: string) {
  const member = await requireActiveMember(groupId, userId);
  if (member.role !== 'admin' && member.role !== 'owner') {
    throw httpError(403, message);
  }
  return member;
}

async function groupAdmins(groupId: string): Promise<string[]> {
  const rows = await prisma.groupMember.findMany({
    where: { groupId, status: 'active', role: { in: ['owner', 'admin'] } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

async function toSummary(groupId: string, userId: string): Promise<GroupRelationSummary> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { id: true, name: true, thumbnail: true, avatarSeed: true, deletedAt: true },
  });
  if (!group || group.deletedAt) throw httpError(404, 'Group not found');
  const mine = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, status: true },
  });
  const memberCount = await prisma.groupMember.count({
    where: { groupId, status: 'active' },
  });
  return {
    groupId: group.id,
    name: group.name,
    thumbnail: group.thumbnail,
    avatarSeed: group.avatarSeed,
    membershipStatus: membershipStatusOf(mine?.role, mine?.status),
    memberCount,
  };
}

async function siblingSummaries(
  groupId: string,
  parentId: string | null,
  userId: string,
  visibility: 'all' | 'member' | 'public' = 'all'
): Promise<GroupRelationSummary[]> {
  const rows = parentId
    ? await prisma.group.findMany({
        where: { parentId, deletedAt: null },
        select: { id: true, isPublic: true },
        orderBy: { name: 'asc' },
      })
    : await prisma.group.findMany({
        where: {
          parentId: null,
          deletedAt: null,
          members: { some: { userId, status: 'active' } },
        },
        select: { id: true, isPublic: true },
        orderBy: { name: 'asc' },
      });
  const ids = rows.map((row) => row.id);
  if (!ids.includes(groupId)) ids.unshift(groupId);
  const summaries = await Promise.all(ids.map((id) => toSummary(id, userId)));
  if (visibility === 'member') {
    return summaries.filter((s) => s.groupId === groupId || s.membershipStatus !== 'none');
  }
  if (visibility === 'public') {
    const publicIds = new Set(rows.filter((row) => row.isPublic).map((row) => row.id));
    publicIds.add(groupId);
    return summaries.filter(
      (s) => s.groupId === groupId || s.membershipStatus !== 'none' || publicIds.has(s.groupId)
    );
  }
  return summaries;
}

async function wouldCreateCycle(childGroupId: string, parentGroupId: string): Promise<boolean> {
  let current: string | null = parentGroupId;
  const seen = new Set<string>();
  while (current) {
    if (current === childGroupId) return true;
    if (seen.has(current)) return true;
    seen.add(current);
    const row: { parentId: string | null } | null = await prisma.group.findUnique({
      where: { id: current },
      select: { parentId: true },
    });
    current = row?.parentId ?? null;
  }
  return false;
}

export async function resolveParentByInviteCode(inviteCode: string) {
  const code = normalizeInviteCode(inviteCode);
  if (!code) throw httpError(400, 'Invite code is required');
  const parent = await prisma.group.findUnique({
    where: { inviteCode: code },
    select: { id: true, name: true, deletedAt: true },
  });
  if (!parent || parent.deletedAt) throw httpError(404, 'Invalid invite code');
  return parent;
}

export class GroupParentService {
  public async getHierarchy(groupId: string, userId: string): Promise<GroupHierarchy> {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, parentId: true, deletedAt: true, isPublic: true },
    });
    if (!group || group.deletedAt) throw httpError(404, 'Group not found');

    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { status: true, role: true },
    });
    const isActive = member?.status === 'active';
    if (!isActive && !group.isPublic) throw httpError(403, 'Must be an active member');
    const isAdmin = isActive && (member?.role === 'admin' || member?.role === 'owner');

    const parent = group.parentId ? await toSummary(group.parentId, userId).catch(() => null) : null;

    const pendingParentRow = isActive
      ? await prisma.groupParentRequest.findFirst({
          where: { childGroupId: groupId, status: 'pending' },
          select: { parentGroupId: true },
        })
      : null;
    const pendingParent = pendingParentRow
      ? await toSummary(pendingParentRow.parentGroupId, userId).catch(() => null)
      : null;

    const childRows = await prisma.group.findMany({
      where: { parentId: groupId, deletedAt: null },
      select: { id: true, isPublic: true },
      orderBy: { name: 'asc' },
    });
    const visibleChildRows = isActive
      ? childRows
      : childRows.filter((row) => row.isPublic);
    const children = await Promise.all(visibleChildRows.map((row) => toSummary(row.id, userId)));

    let pendingChildren: GroupRelationSummary[] = [];
    if (isAdmin) {
      const pendingRows = await prisma.groupParentRequest.findMany({
        where: { parentGroupId: groupId, status: 'pending' },
        select: { childGroupId: true },
        orderBy: { createdAt: 'desc' },
      });
      pendingChildren = (
        await Promise.all(pendingRows.map((row) => toSummary(row.childGroupId, userId).catch(() => null)))
      ).filter((item): item is GroupRelationSummary => item != null);
    }

    return { parent, pendingParent, children, pendingChildren };
  }

  public async getBreadcrumb(groupId: string, userId: string): Promise<GroupBreadcrumbTrail> {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, deletedAt: true, isPublic: true },
    });
    if (!group || group.deletedAt) throw httpError(404, 'Group not found');
    const member = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { status: true },
    });
    const isPending = member?.status === 'pending';
    const isActive = member?.status === 'active';
    if (!isActive && !isPending && !group.isPublic) throw httpError(403, 'Must be an active member');
    const chain: { id: string; name: string; parentId: string | null }[] = [];
    let current: string | null = groupId;
    const seen = new Set<string>();
    while (current && !seen.has(current)) {
      seen.add(current);
      const row: { id: string; name: string; parentId: string | null; deletedAt: Date | null } | null =
        await prisma.group.findUnique({
          where: { id: current },
          select: { id: true, name: true, parentId: true, deletedAt: true },
        });
      if (!row || row.deletedAt) break;
      chain.push({ id: row.id, name: row.name, parentId: row.parentId });
      current = row.parentId;
    }
    if (chain.length === 0 || chain[0].id !== groupId) {
      throw httpError(404, 'Group not found');
    }
    chain.reverse();

    const path = await Promise.all(
      chain.map(async (node) => {
        const siblings = await siblingSummaries(
          node.id,
          node.parentId,
          userId,
          isPending ? 'member' : isActive ? 'all' : 'public'
        );
        return {
          groupId: node.id,
          name: node.name,
          siblings,
        };
      })
    );
    return { path };
  }

  public async request(childGroupId: string, userId: string, inviteCode: string): Promise<GroupHierarchy> {
    await requireAdmin(childGroupId, userId, 'Must be an admin to assign a parent group');
    const child = await prisma.group.findUnique({
      where: { id: childGroupId },
      select: { id: true, name: true, parentId: true, deletedAt: true },
    });
    if (!child || child.deletedAt) throw httpError(404, 'Group not found');

    const parent = await resolveParentByInviteCode(inviteCode);
    if (parent.id === childGroupId) throw httpError(400, 'A group cannot be its own parent');
    if (child.parentId === parent.id) throw httpError(409, 'This group already has that parent');
    if (await wouldCreateCycle(childGroupId, parent.id)) {
      throw httpError(400, 'That parent would create a cycle');
    }

    const existing = await prisma.groupParentRequest.findUnique({
      where: { childGroupId_parentGroupId: { childGroupId, parentGroupId: parent.id } },
    });
    if (existing?.status === 'pending') {
      throw httpError(409, 'A parent request is already pending');
    }

    await prisma.groupParentRequest.updateMany({
      where: { childGroupId, status: 'pending' },
      data: { status: 'rejected', decidedBy: userId },
    });

    if (existing) {
      await prisma.groupParentRequest.update({
        where: { id: existing.id },
        data: { status: 'pending', requestedBy: userId, decidedBy: null },
      });
    } else {
      await prisma.groupParentRequest.create({
        data: {
          childGroupId,
          parentGroupId: parent.id,
          requestedBy: userId,
          status: 'pending',
        },
      });
    }

    const admins = (await groupAdmins(parent.id)).filter((id) => id !== userId);
    await notificationService
      .createForUsers(
        admins,
        'Parent group request',
        `${child.name} asked to join ${parent.name} as a child group.`,
        {
          type: 'parent_group_request',
          icon: 'git-network-outline',
          groupId: parent.id,
          dest: 'group',
        }
      )
      .catch(() => undefined);

    return this.getHierarchy(childGroupId, userId);
  }

  public async decide(
    parentGroupId: string,
    childGroupId: string,
    userId: string,
    action: 'approve' | 'reject'
  ): Promise<void> {
    await requireAdmin(parentGroupId, userId, 'Must be an admin to manage parent requests');
    const row = await prisma.groupParentRequest.findUnique({
      where: { childGroupId_parentGroupId: { childGroupId, parentGroupId } },
    });
    if (!row || row.status !== 'pending') {
      throw httpError(404, 'Parent request not found');
    }

    if (action === 'reject') {
      await prisma.groupParentRequest.update({
        where: { id: row.id },
        data: { status: 'rejected', decidedBy: userId },
      });
      return;
    }

    const child = await prisma.group.findUnique({
      where: { id: childGroupId },
      select: { id: true, name: true, deletedAt: true },
    });
    const parent = await prisma.group.findUnique({
      where: { id: parentGroupId },
      select: { id: true, name: true, deletedAt: true },
    });
    if (!child || child.deletedAt || !parent || parent.deletedAt) {
      throw httpError(404, 'Group not found');
    }
    if (await wouldCreateCycle(childGroupId, parentGroupId)) {
      throw httpError(400, 'That parent would create a cycle');
    }

    await prisma.$transaction([
      prisma.group.update({
        where: { id: childGroupId },
        data: { parentId: parentGroupId },
      }),
      prisma.groupParentRequest.update({
        where: { id: row.id },
        data: { status: 'accepted', decidedBy: userId },
      }),
      prisma.groupParentRequest.updateMany({
        where: { childGroupId, status: 'pending', id: { not: row.id } },
        data: { status: 'rejected', decidedBy: userId },
      }),
    ]);

    await recordGroupInfoUpdate(childGroupId, row.requestedBy, ['parent_group'], undefined, {
      parent_group: parent.name,
    });

    const admins = (await groupAdmins(childGroupId)).filter((id) => id !== userId);
    await notificationService
      .createForUsers(
        admins,
        'Parent group accepted',
        `${parent.name} accepted ${child.name} as a child group.`,
        {
          type: 'parent_group_accepted',
          icon: 'git-network-outline',
          groupId: childGroupId,
          dest: 'group',
        }
      )
      .catch(() => undefined);
  }

  public async clearParent(childGroupId: string, userId: string): Promise<void> {
    await requireAdmin(childGroupId, userId, 'Must be an admin to change the parent group');
    await prisma.groupParentRequest.updateMany({
      where: { childGroupId, status: 'pending' },
      data: { status: 'rejected', decidedBy: userId },
    });
    const { count } = await prisma.group.updateMany({
      where: { id: childGroupId, parentId: { not: null } },
      data: { parentId: null },
    });
    if (count > 0) {
      await recordGroupInfoUpdate(childGroupId, userId, ['parent_group'], undefined, { parent_group: '' });
    }
  }

  public async removeChild(parentGroupId: string, childGroupId: string, userId: string): Promise<void> {
    await requireAdmin(parentGroupId, userId, 'Must be an admin to manage child groups');
    const child = await prisma.group.findUnique({
      where: { id: childGroupId },
      select: { parentId: true },
    });
    if (!child || child.parentId !== parentGroupId) {
      throw httpError(404, 'Child group not found');
    }
    await prisma.group.update({
      where: { id: childGroupId },
      data: { parentId: null },
    });
    await recordGroupInfoUpdate(childGroupId, userId, ['parent_group'], undefined, { parent_group: '' });
  }

  public async removeAllForGroup(groupId: string): Promise<void> {
    await prisma.group.updateMany({
      where: { parentId: groupId },
      data: { parentId: null },
    });
    await prisma.groupParentRequest.deleteMany({
      where: {
        OR: [{ childGroupId: groupId }, { parentGroupId: groupId }],
      },
    });
  }
}

export const groupParents = new GroupParentService();
