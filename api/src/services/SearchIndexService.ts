import { PrismaClient } from '@prisma/client';
import { geocodeAddress, parseGeoPoint } from '../utils/geo';
import { flattenKeywordsJson, stripHtml, stripPostBody } from '../utils/searchText';

const prisma = new PrismaClient();

const FTS_SQL = `
CREATE VIRTUAL TABLE IF NOT EXISTS groups_fts USING fts5(
  entityId UNINDEXED,
  name,
  description,
  location,
  locationName,
  locationAddress,
  category,
  keywords,
  tokenize = 'unicode61'
);
CREATE VIRTUAL TABLE IF NOT EXISTS events_fts USING fts5(
  entityId UNINDEXED,
  name,
  description,
  location,
  locationName,
  locationAddress,
  keywords,
  tokenize = 'unicode61'
);
CREATE VIRTUAL TABLE IF NOT EXISTS polls_fts USING fts5(
  entityId UNINDEXED,
  title,
  description,
  options,
  tokenize = 'unicode61'
);
CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  entityId UNINDEXED,
  title,
  body,
  tokenize = 'unicode61'
);
`;

export async function ensureSearchIndex(): Promise<void> {
  for (const stmt of FTS_SQL.split(';').map((s) => s.trim()).filter(Boolean)) {
    await prisma.$executeRawUnsafe(stmt);
  }
  await rebuildSearchIndex();
}

export async function rebuildSearchIndex(): Promise<void> {
  await prisma.$executeRawUnsafe('DELETE FROM groups_fts');
  await prisma.$executeRawUnsafe('DELETE FROM events_fts');
  await prisma.$executeRawUnsafe('DELETE FROM polls_fts');
  await prisma.$executeRawUnsafe('DELETE FROM posts_fts');

  const groups = await prisma.group.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      desc: true,
      location: true,
      locationName: true,
      locationAddress: true,
      category: true,
      keywordsJson: true,
    },
  });
  for (const g of groups) {
    await upsertGroupFts(g);
  }

  const events = await prisma.event.findMany({
    where: { group: { deletedAt: null } },
    select: {
      id: true,
      name: true,
      description: true,
      location: true,
      locationName: true,
      locationAddress: true,
      keywordsJson: true,
    },
  });
  for (const e of events) {
    await upsertEventFts(e);
  }

  const polls = await prisma.poll.findMany({
    where: { group: { deletedAt: null } },
    select: {
      id: true,
      title: true,
      description: true,
      options: { select: { textHtml: true } },
    },
  });
  for (const p of polls) {
    await upsertPollFts(p);
  }

  const posts = await prisma.groupPost.findMany({
    where: { activityKey: null, group: { deletedAt: null } },
    select: { id: true, title: true, body: true },
  });
  for (const p of posts) {
    await upsertPostFts(p);
  }
}

export async function upsertGroupFts(group: {
  id: string;
  name: string;
  desc: string;
  location?: string | null;
  locationName?: string | null;
  locationAddress?: string | null;
  category?: string | null;
  keywordsJson?: string | null;
  deletedAt?: Date | null;
}): Promise<void> {
  await prisma.$executeRaw`DELETE FROM groups_fts WHERE entityId = ${group.id}`;
  if (group.deletedAt) return;
  await prisma.$executeRaw`
    INSERT INTO groups_fts (entityId, name, description, location, locationName, locationAddress, category, keywords)
    VALUES (
      ${group.id},
      ${group.name ?? ''},
      ${group.desc ?? ''},
      ${group.location ?? ''},
      ${group.locationName ?? ''},
      ${group.locationAddress ?? ''},
      ${group.category ?? ''},
      ${flattenKeywordsJson(group.keywordsJson)}
    )
  `;
}

export async function deleteGroupFts(groupId: string): Promise<void> {
  await prisma.$executeRaw`DELETE FROM groups_fts WHERE entityId = ${groupId}`;
}

export async function upsertEventFts(event: {
  id: string;
  name: string;
  description?: string | null;
  location?: string | null;
  locationName?: string | null;
  locationAddress?: string | null;
  keywordsJson?: string | null;
}): Promise<void> {
  await prisma.$executeRaw`DELETE FROM events_fts WHERE entityId = ${event.id}`;
  await prisma.$executeRaw`
    INSERT INTO events_fts (entityId, name, description, location, locationName, locationAddress, keywords)
    VALUES (
      ${event.id},
      ${event.name ?? ''},
      ${event.description ?? ''},
      ${event.location ?? ''},
      ${event.locationName ?? ''},
      ${event.locationAddress ?? ''},
      ${flattenKeywordsJson(event.keywordsJson)}
    )
  `;
}

export async function deleteEventFts(eventId: string): Promise<void> {
  await prisma.$executeRaw`DELETE FROM events_fts WHERE entityId = ${eventId}`;
}

export async function upsertPollFts(poll: {
  id: string;
  title: string;
  description?: string | null;
  options?: Array<{ textHtml?: string | null }>;
}): Promise<void> {
  const options = (poll.options ?? []).map((o) => stripHtml(o.textHtml)).filter(Boolean).join(' ');
  await prisma.$executeRaw`DELETE FROM polls_fts WHERE entityId = ${poll.id}`;
  await prisma.$executeRaw`
    INSERT INTO polls_fts (entityId, title, description, options)
    VALUES (${poll.id}, ${poll.title ?? ''}, ${poll.description ?? ''}, ${options})
  `;
}

export async function deletePollFts(pollId: string): Promise<void> {
  await prisma.$executeRaw`DELETE FROM polls_fts WHERE entityId = ${pollId}`;
}

export async function upsertPostFts(post: {
  id: string;
  title: string;
  body: string;
  activityKey?: string | null;
}): Promise<void> {
  await prisma.$executeRaw`DELETE FROM posts_fts WHERE entityId = ${post.id}`;
  if (post.activityKey) return;
  await prisma.$executeRaw`
    INSERT INTO posts_fts (entityId, title, body)
    VALUES (${post.id}, ${post.title ?? ''}, ${stripPostBody(post.body)})
  `;
}

export async function deletePostFts(postId: string): Promise<void> {
  await prisma.$executeRaw`DELETE FROM posts_fts WHERE entityId = ${postId}`;
}

export async function syncGroupSearch(groupId: string): Promise<void> {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      name: true,
      desc: true,
      location: true,
      locationName: true,
      locationAddress: true,
      latitude: true,
      longitude: true,
      category: true,
      keywordsJson: true,
      deletedAt: true,
    },
  });
  if (!group) {
    await deleteGroupFts(groupId);
    return;
  }
  if (group.location && !parseGeoPoint(group.latitude, group.longitude)) {
    const point = await geocodeAddress(
      [group.locationName, group.locationAddress, group.location].filter(Boolean).join(', ')
    );
    if (point) {
      await prisma.group.update({
        where: { id: groupId },
        data: { latitude: point.latitude, longitude: point.longitude },
      });
    }
  }
  await upsertGroupFts(group);
}

export async function syncEventSearch(eventId: string): Promise<void> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      name: true,
      description: true,
      location: true,
      locationName: true,
      locationAddress: true,
      latitude: true,
      longitude: true,
      keywordsJson: true,
      group: { select: { deletedAt: true } },
    },
  });
  if (!event || event.group.deletedAt) {
    await deleteEventFts(eventId);
    return;
  }
  if (event.location && !parseGeoPoint(event.latitude, event.longitude)) {
    const point = await geocodeAddress(
      [event.locationName, event.locationAddress, event.location].filter(Boolean).join(', ')
    );
    if (point) {
      await prisma.event.update({
        where: { id: eventId },
        data: { latitude: point.latitude, longitude: point.longitude },
      });
    }
  }
  await upsertEventFts(event);
}

export async function syncPollSearch(pollId: string): Promise<void> {
  const poll = await prisma.poll.findUnique({
    where: { id: pollId },
    select: {
      id: true,
      title: true,
      description: true,
      options: { select: { textHtml: true } },
      group: { select: { deletedAt: true } },
    },
  });
  if (!poll || poll.group.deletedAt) {
    await deletePollFts(pollId);
    return;
  }
  await upsertPollFts(poll);
}

export async function backfillMissingCoords(): Promise<void> {
  const groups = await prisma.group.findMany({
    where: { deletedAt: null, location: { not: null }, OR: [{ latitude: null }, { longitude: null }] },
    select: { id: true },
  });
  for (const g of groups) {
    await syncGroupSearch(g.id);
  }
  const events = await prisma.event.findMany({
    where: { location: { not: null }, OR: [{ latitude: null }, { longitude: null }] },
    select: { id: true },
  });
  for (const e of events) {
    await syncEventSearch(e.id);
  }
}

const BM25_SQL: Record<'groups_fts' | 'events_fts' | 'polls_fts' | 'posts_fts', string> = {
  groups_fts: 'bm25(groups_fts, 0, 10.0, 1.0, 2.0, 2.0, 2.0, 4.0, 8.0)',
  events_fts: 'bm25(events_fts, 0, 10.0, 1.0, 2.0, 2.0, 2.0, 8.0)',
  polls_fts: 'bm25(polls_fts, 0, 10.0, 2.0, 1.0)',
  posts_fts: 'bm25(posts_fts, 0, 10.0, 2.0)',
};

export async function searchFtsIds(
  table: 'groups_fts' | 'events_fts' | 'polls_fts' | 'posts_fts',
  match: string
): Promise<Array<{ id: string; rank: number }>> {
  const rows = await prisma.$queryRawUnsafe<Array<{ entityId: string; rank: number }>>(
    `SELECT entityId, ${BM25_SQL[table]} AS rank FROM ${table} WHERE ${table} MATCH ? ORDER BY rank`,
    match
  );
  return rows.map((r) => ({ id: r.entityId, rank: Number(r.rank) }));
}
