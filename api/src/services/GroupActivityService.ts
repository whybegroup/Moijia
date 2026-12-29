import { PrismaClient } from '@prisma/client';
import type { GroupActivity, GroupActivityPage, GroupActivityType, GroupInfoField } from '../models';
import { httpError } from '../utils/httpError';

const prisma = new PrismaClient();

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const NEWEST_FIRST = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

type Entry = Omit<GroupActivity, 'actor'> & { actorId: string };

function snippet(text: string): string {
  const raw = text.replace(/\s+/g, ' ').trim();
  return raw.length > 140 ? `${raw.slice(0, 139)}…` : raw;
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
  newName?: string
): Promise<void> {
  if (fields.length === 0) return;
  await record({
    groupId,
    actorId,
    type: 'group_updated',
    detail: JSON.stringify({ fields, name: fields.includes('name') ? newName : undefined }),
  });
}

export async function recordAnnouncementEdit(
  groupId: string,
  actorId: string,
  announcementId: string,
  body: string
): Promise<void> {
  await record({ groupId, actorId, type: 'announcement_updated', targetId: announcementId, detail: snippet(body) });
}

function fromLog(row: {
  id: string;
  actorId: string;
  type: string;
  targetId: string | null;
  detail: string | null;
  createdAt: Date;
}): Entry {
  const base = { id: `log:${row.id}`, actorId: row.actorId, createdAt: row.createdAt };
  if (row.type === 'group_updated') {
    let parsed: { fields?: GroupInfoField[]; name?: string } = {};
    try {
      parsed = JSON.parse(row.detail ?? '{}');
    } catch {
      /* keep empty */
    }
    return { ...base, type: 'group_updated', fields: parsed.fields ?? [], detail: parsed.name };
  }
  return {
    ...base,
    type: 'announcement_updated',
    targetId: row.targetId ?? undefined,
    detail: row.detail ?? undefined,
  };
}

/** One entry per event, with a recurring series collapsed into its earliest occurrence. */
async function eventEntries(groupId: string, take: number): Promise<Entry[]> {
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
      return first ? { ...first, createdAt: s._min.createdAt ?? first.createdAt } : null;
    })
  );
  return [...single, ...seriesEntries.filter((e): e is NonNullable<typeof e> => !!e)].map((e) => ({
    id: `event:${e.id}`,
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
  const member = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { status: true, group: { select: { createdBy: true, createdAt: true } } },
  });
  if (!member || member.status !== 'active') throw httpError(403, 'Must be an active member');
  const { group } = member;

  const start = Math.max(0, Math.floor(offset));
  const size = Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
  const take = start + size + 1;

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
      where: { groupId },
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
        OR: [{ type: 'group_updated' }, { type: 'announcement_updated', targetId: { in: threadIds } }],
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
      detail: snippet(p.title || p.body),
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
      detail: snippet(a.body),
    })),
    ...logs.map(fromLog),
  ];

  all.sort((a, b) => {
    if (a.type === 'group_created') return 1;
    if (b.type === 'group_created') return -1;
    return b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
  });
  const page = all.slice(start, start + size);

  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(page.map((e) => e.actorId))] } },
    select: { id: true, name: true, displayName: true, avatarSeed: true, thumbnail: true },
  });
  const usersById = new Map(users.map((u) => [u.id, u]));

  return {
    items: page.map(({ actorId, ...entry }) => {
      const u = usersById.get(actorId);
      return {
        ...entry,
        actor: u
          ? { id: u.id, name: u.displayName?.trim() || u.name, avatarSeed: u.avatarSeed, thumbnail: u.thumbnail }
          : null,
      };
    }),
    nextOffset: all.length > start + size ? start + size : null,
  };
}
