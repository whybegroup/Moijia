import {
  GroupsService,
  type GroupBreadcrumbTrail,
  type GroupHierarchy,
  type GroupRelationSummary,
  type GroupScoped,
  MembershipStatus,
} from '@moijia/client';

function isActiveMember(group: GroupScoped): boolean {
  return (
    !group.deletedAt &&
    (group.membershipStatus === 'member' || group.membershipStatus === 'admin')
  );
}

function summaryFromGroup(group: GroupScoped): GroupRelationSummary {
  return {
    groupId: group.id,
    name: group.name,
    thumbnail: group.thumbnail,
    avatarSeed: group.avatarSeed,
    membershipStatus: group.membershipStatus,
    memberCount: group.memberCount,
  };
}

async function loadHierarchy(groupId: string, userId: string): Promise<GroupHierarchy | null> {
  try {
    return await GroupsService.getGroupHierarchy(groupId, userId);
  } catch {
    return null;
  }
}

async function rootSiblings(userId: string, current: GroupRelationSummary): Promise<GroupRelationSummary[]> {
  const groups = (await GroupsService.getGroups(userId, false)).filter(isActiveMember);
  const roots = (
    await Promise.all(
      groups.map(async (group) => {
        const hierarchy = await loadHierarchy(group.id, userId);
        if (!hierarchy || hierarchy.parent) return null;
        return summaryFromGroup(group);
      })
    )
  ).filter((item): item is GroupRelationSummary => item != null);
  if (!roots.some((item) => item.groupId === current.groupId)) roots.unshift(current);
  return roots.sort((a, b) => a.name.localeCompare(b.name));
}

/** Build a root-first breadcrumb from the deployed hierarchy endpoints. */
export async function buildGroupBreadcrumbFromHierarchy(
  groupId: string,
  userId: string
): Promise<GroupBreadcrumbTrail> {
  const chain: {
    groupId: string;
    name: string;
    hierarchy: GroupHierarchy | null;
  }[] = [];
  let currentId: string | null = groupId;
  let pendingName: string | null = null;
  const seen = new Set<string>();

  while (currentId && !seen.has(currentId)) {
    seen.add(currentId);
    const hierarchy = await loadHierarchy(currentId, userId);
    let name = pendingName;
    if (!name) {
      const group = await GroupsService.getGroup(currentId, userId).catch(() => null);
      name = group?.name?.trim() || 'Group';
    }
    chain.push({ groupId: currentId, name, hierarchy });
    if (!hierarchy?.parent) break;
    pendingName = hierarchy.parent.name;
    currentId = hierarchy.parent.groupId;
  }

  if (chain.length === 0 || chain[0].groupId !== groupId) {
    throw new Error('Group not found');
  }

  chain.reverse();

  const path = await Promise.all(
    chain.map(async (node, index) => {
      const self: GroupRelationSummary = {
        groupId: node.groupId,
        name: node.name,
        membershipStatus: MembershipStatus.MEMBER,
        memberCount: 0,
      };
      let siblings: GroupRelationSummary[] = [];
      if (index === 0) {
        siblings = await rootSiblings(userId, self);
      } else {
        const parentChildren = chain[index - 1].hierarchy?.children ?? [];
        siblings = parentChildren.length > 0 ? parentChildren : [self];
      }
      if (!siblings.some((item) => item.groupId === node.groupId)) {
        siblings = [self, ...siblings];
      }
      return { groupId: node.groupId, name: node.name, siblings };
    })
  );

  return { path };
}
