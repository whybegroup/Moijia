import { groupDisplayName, groupDisplayNames } from '../utils/groupDisplayNames';
import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import type { GroupActivity, GroupActivityPage, GroupActivityType, GroupInfoField } from '../models';
import { httpError } from '../utils/httpError';

const prisma = new PrismaClient();

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
/** Clients route notifications for these post ids to the group page. */
export const ACTIVITY_THREAD_PREFIX = 'activity-';

const NEWEST_FIRST = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

type Entry = Omit<GroupActivity, 'actor' | 'targetUser'> & { actorId: string; targetUserId?: string };

export type MembershipActivityType = Extract<
  GroupActivityType,
  'owner_changed' | 'member_promoted' | 'member_demoted' | 'member_removed' | 'member_left'
>;
const MEMBERSHIP_TYPES: string[] = ['owner_changed', 'member_promoted', 'member_demoted', 'member_removed', 'member_left'];
/** Departures are listed without reactions or comments. */
export const NO_THREAD_TYPES: string[] = ['member_removed', 'member_left'];

function toActor(u: { id: string; name: string; displayName: string | null; avatarSeed: string | null; thumbnail: string | null }) {
  return { id: u.id, name: u.displayName?.trim() || u.name, avatarSeed: u.avatarSeed, thumbnail: u.thumbnail };
}

/** Best-effort: a failed log write must not fail the change it describes. */
async function record(data: {
  groupId: string;
  actorId: string;
  type: GroupActivityType;
  targetId?: string;
  detail?: string;
}): Promise<void> {
  try {
    await prisma.groupActivity.create({ data });
  } catch (err) {
    console.error('Failed to record group activity:', err);
  }
}

export async function recordGroupInfoUpdate(
  groupId: string,
  actorId: string,
  fields: GroupInfoField[],
  newName?: string,
  values?: Record<string, string>
): Promise<void> {
  if (fields.length === 0) return;
  await record({
    groupId,
    actorId,
    type: 'group_updated',
    detail: JSON.stringify({
      fields,
      name: fields.includes('name') ? newName : undefined,
      values: values && Object.keys(values).length ? values : undefined,
    }),
  });
}

export async function recordAnnouncementEdit(
  groupId: string,
  actorId: string,
  announcementId: string,
  body: string
): Promise<void> {
  await record({ groupId, actorId, type: 'announcement_updated', targetId: announcementId, detail: body });
}

export async function recordMembershipChange(
  groupId: string,
  actorId: string,
  type: MembershipActivityType,
  targetUserId?: string
): Promise<void> {
  await record({ groupId, actorId, type, targetId: targetUserId });
}

/** Maps a role transition to the activity describing it. */
export function roleChangeType(from: string, to: string): MembershipActivityType | null {
  if (from === to) return null;
  if (to === 'owner') return 'owner_changed';
  if (from === 'owner') return null;
  return to === 'admin' ? 'member_promoted' : 'member_demoted';
}

function fromLog(row: {
  id: string;
  actorId: string;
  type: string;
  targetId: string | null;
  detail: string | null;
  createdAt: Date;
}): Entry | null {
  const base = { id: `log:${row.id}`, actorId: row.actorId, createdAt: row.createdAt };
  if (row.type === 'group_updated') {
    let parsed: { fields?: GroupInfoField[]; name?: string; values?: Record<string, string> } = {};
    try {
      parsed = JSON.parse(row.detail ?? '{}');
    } catch {
      /* keep empty */
    }
    const rawFields = parsed.fields ?? [];
    const hiddenFields = new Set(['keywords', 'description']);
    const fields = rawFields.filter((field) => !hiddenFields.has(field as string));
    if (rawFields.length > 0 && fields.length === 0) return null;
    const values =
      parsed.values && typeof parsed.values === 'object' && !Array.isArray(parsed.values)
        ? Object.fromEntries(
            Object.entries(parsed.values).filter(
              (entry): entry is [string, string] => typeof entry[1] === 'string' && !hiddenFields.has(entry[0])
            )
          )
        : undefined;
    return {
      ...base,
      type: 'group_updated',
      fields,
      detail: parsed.name,
      ...(values && Object.keys(values).length ? { values } : {}),
    };
  }
  if (MEMBERSHIP_TYPES.includes(row.type)) {
    const target = row.targetId ?? undefined;
    return { ...base, type: row.type as GroupActivityType, targetId: target, targetUserId: target };
  }
  return {
    ...base,
    type: 'announcement_updated',
    targetId: row.targetId ?? undefined,
    detail: row.detail ?? undefined,
  };
}

/** One entry per event, with a recurring series collapsed into its earliest occurrence. */
async function eventEntries(groupId: string, take?: number): Promise<Entry[]> {
  const select = { id: true, name: true, createdBy: true, createdAt: true };
  const [single, series] = await Promise.all([
    prisma.event.findMany({
      where: { groupId, recurrenceSeriesId: null },
      select,
      orderBy: NEWEST_FIRST,
      take,
    }),
    prisma.event.groupBy({
      by: ['recurrenceSeriesId'],
      where: { groupId, recurrenceSeriesId: { not: null } },
      _min: { createdAt: true },
      orderBy: { _min: { createdAt: 'desc' } },
      take,
    }),
  ]);
  const seriesEntries = await Promise.all(
    series.map(async (s) => {
      const first = await prisma.event.findFirst({
        where: { groupId, recurrenceSeriesId: s.recurrenceSeriesId },
        select,
        orderBy: { start: 'asc' },
      });
      return first
        ? { ...first, key: `series:${s.recurrenceSeriesId}`, createdAt: s._min.createdAt ?? first.createdAt }
        : null;
    })
  );
  return [
    ...single.map((e) => ({ ...e, key: `event:${e.id}` })),
    ...seriesEntries.filter((e): e is NonNullable<typeof e> => !!e),
  ].map((e) => ({
    id: e.key,
    type: 'event_created' as const,
    actorId: e.createdBy,
    createdAt: e.createdAt,
    targetId: e.id,
    detail: e.name,
  }));
}

export async function getGroupActivity(
  groupId: string,
  userId: string,
  offset = 0,
  limit = DEFAULT_LIMIT
): Promise<GroupActivityPage> {
  const start = Math.max(0, Math.floor(offset));
  const size = Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
  const all = await loadEntries(groupId, userId, start + size + 1);
  const page = all.slice(start, start + size);

  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(page.flatMap((e) => (e.targetUserId ? [e.actorId, e.targetUserId] : [e.actorId])))] } },
    select: { id: true, name: true, displayName: true, avatarSeed: true, thumbnail: true },
  });
  const names = await groupDisplayNames(prisma, groupId);
  const usersById = new Map(users.map((u) => [u.id, { ...u, displayName: names.get(u.id) || u.displayName }]));

  return {
    items: page.map(({ actorId, targetUserId, ...entry }) => {
      const u = usersById.get(actorId);
      const target = targetUserId ? usersById.get(targetUserId) : undefined;
      return {
        ...entry,
        actor: u ? toActor(u) : null,
        ...(target ? { targetUser: toActor(target) } : {}),
      };
    }),
    nextOffset: all.length > start + size ? start + size : null,
  };
}

function threadTitle(entry: Entry, actorName: string, targetName: string): string {
  switch (entry.type) {
    case 'owner_changed':
      return `${targetName} became the group owner`;
    case 'member_promoted':
      return `${targetName} became an admin`;
    case 'member_demoted':
      return `${targetName} is now a member`;
    case 'group_created':
      return `${actorName} created the group`;
    case 'group_updated':
      return `${actorName} updated the group`;
    case 'member_joined':
      return `${actorName} joined the group`;
    case 'announcement_created':
    case 'announcement_updated': {
      const text = entry.detail ?? '';
      if (!text) return `${actorName}'s announcement`;
      return text.length > 60 ? `${text.slice(0, 59)}…` : text;
    }
    default:
      return entry.detail || 'Group activity';
  }
}

/** Returns the id of the post holding this activity's reactions and comments, creating it if needed. */
export async function ensureActivityThreadId(groupId: string, userId: string, activityId: string): Promise<string> {
  const member = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { status: true },
  });
  if (!member || member.status !== 'active') throw httpError(403, 'Must be an active member');

  const existing = await prisma.groupPost.findFirst({
    where: activityId.startsWith('post:')
      ? { groupId, id: activityId.slice('post:'.length), activityKey: null }
      : { groupId, activityKey: activityId },
    select: { id: true },
  });
  if (existing) return existing.id;

  const entry = (await loadEntries(groupId, userId)).find((e) => e.id === activityId);
  if (!entry) throw httpError(404, 'Activity not found');
  if (NO_THREAD_TYPES.includes(entry.type)) throw httpError(400, 'This activity does not accept reactions or comments');
  const actor = await prisma.user.findUnique({
    where: { id: entry.actorId },
    select: { id: true, name: true, displayName: true },
  });
  const target = entry.targetUserId
    ? await prisma.user.findUnique({ where: { id: entry.targetUserId }, select: { name: true, displayName: true } })
    : null;
  try {
    const created = await prisma.groupPost.create({
      data: {
        id: `${ACTIVITY_THREAD_PREFIX}${randomUUID()}`,
        groupId,
        userId: actor?.id ?? userId,
        title: threadTitle(
          entry,
          actor ? await groupDisplayName(prisma, groupId, actor.id, actor.displayName?.trim() || actor.name) : 'Someone',
          target && entry.targetUserId
            ? await groupDisplayName(prisma, groupId, entry.targetUserId, target.displayName?.trim() || target.name)
            : 'Someone'
        ),
        body: '',
        activityKey: activityId,
      },
      select: { id: true },
    });
    return created.id;
  } catch (err) {
    const raced = await prisma.groupPost.findFirst({ where: { groupId, activityKey: activityId }, select: { id: true } });
    if (raced) return raced.id;
    throw err;
  }
}

async function loadEntries(groupId: string, userId: string, take?: number): Promise<Entry[]> {
  const member = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { status: true, group: { select: { createdBy: true, createdAt: true } } },
  });
  if (!member || member.status !== 'active') throw httpError(403, 'Must be an active member');
  const { group } = member;


  const threads = await prisma.groupAnnouncement.findMany({
    where: { groupId },
    select: { id: true, entries: { select: { id: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 1 } },
  });
  const threadIds = threads.map((t) => t.id);
  const firstEntryIds = new Set(threads.map((t) => t.entries[0]?.id));

  const [events, polls, posts, members, announcements, logs] = await Promise.all([
    eventEntries(groupId, take),
    prisma.poll.findMany({
      where: { groupId },
      select: { id: true, title: true, createdBy: true, createdAt: true },
      orderBy: NEWEST_FIRST,
      take,
    }),
    prisma.groupPost.findMany({
      where: { groupId, activityKey: null },
      select: { id: true, title: true, body: true, userId: true, createdAt: true },
      orderBy: NEWEST_FIRST,
      take,
    }),
    prisma.groupMember.findMany({
      where: { groupId, status: 'active', userId: { not: group.createdBy } },
      select: { id: true, userId: true, createdAt: true },
      orderBy: NEWEST_FIRST,
      take,
    }),
    prisma.groupAnnouncementEntry.findMany({
      where: { announcementId: { in: threadIds } },
      select: { id: true, announcementId: true, body: true, createdBy: true, createdAt: true },
      orderBy: NEWEST_FIRST,
      take,
    }),
    prisma.groupActivity.findMany({
      where: {
        groupId,
        OR: [{ type: { in: ['group_updated', ...MEMBERSHIP_TYPES] } }, { type: 'announcement_updated', targetId: { in: threadIds } }],
      },
      orderBy: NEWEST_FIRST,
      take,
    }),
  ]);

  const all: Entry[] = [
    { id: `group:${groupId}`, type: 'group_created', actorId: group.createdBy, createdAt: group.createdAt },
    ...events,
    ...polls.map((p): Entry => ({
      id: `poll:${p.id}`,
      type: 'poll_created',
      actorId: p.createdBy,
      createdAt: p.createdAt,
      targetId: p.id,
      detail: p.title,
    })),
    ...posts.map((p): Entry => ({
      id: `post:${p.id}`,
      type: 'post_created',
      actorId: p.userId,
      createdAt: p.createdAt,
      targetId: p.id,
      detail: (p.title || p.body).replace(/\s+/g, ' ').trim(),
    })),
    ...members.map((m): Entry => ({
      id: `member:${m.id}`,
      type: 'member_joined',
      actorId: m.userId,
      createdAt: m.createdAt,
    })),
    ...announcements.map((a): Entry => ({
      id: `announcement:${a.id}`,
      type: firstEntryIds.has(a.id) ? 'announcement_created' : 'announcement_updated',
      actorId: a.createdBy,
      createdAt: a.createdAt,
      targetId: a.announcementId,
      detail: a.body,
    })),
    ...logs.map(fromLog).filter((entry): entry is Entry => !!entry),
  ];

  all.sort((a, b) => {
    if (a.type === 'group_created') return 1;
    if (b.type === 'group_created') return -1;
    return b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
  });
  return all;
}
