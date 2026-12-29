import { PrismaClient } from '@prisma/client';
import type {
  EventDetailed,
  GroupPost,
  GroupScoped,
  Poll,
  SearchResponse,
  SearchType,
} from '../models';
import { haversineMeters, parseGeoPoint } from '../utils/geo';
import {
  ftsQuery,
  normalizeSearchText,
  snippet,
  stripHtml,
  stripPostBody,
} from '../utils/searchText';
import { GroupService } from './GroupService';
import { EventService } from './EventService';
import { PollService } from './PollService';
import { searchFtsIds } from './SearchIndexService';

const prisma = new PrismaClient();
const groupService = new GroupService();
const eventService = new EventService();
const pollService = new PollService();

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type Ranked<T> = T & {
  _rank: number;
  _distance: number | null;
  _exact: boolean;
  _prefix: boolean;
  _keyword: boolean;
  _category: boolean;
};

function keywordsFromJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => normalizeSearchText(item))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function clampLimit(limit?: number): number {
  if (limit == null || !Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

function page<T>(items: T[], offset: number, limit: number): { items: T[]; nextOffset: number | null } {
  const start = Math.max(0, offset);
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? start + limit : null;
  return { items: slice, nextOffset: next };
}

function compareRanked<
  T extends {
    _exact: boolean;
    _prefix: boolean;
    _keyword: boolean;
    _category: boolean;
    _distance: number | null;
    _rank: number;
  },
>(a: T, b: T, useDistance: boolean): number {
  if (a._exact !== b._exact) return a._exact ? -1 : 1;
  if (useDistance) {
    const aHas = a._distance != null;
    const bHas = b._distance != null;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas && a._distance !== b._distance) return a._distance! - b._distance!;
  }
  if (a._prefix !== b._prefix) return a._prefix ? -1 : 1;
  if (a._keyword !== b._keyword) return a._keyword ? -1 : 1;
  if (a._category !== b._category) return a._category ? -1 : 1;
  if (a._rank !== b._rank) return a._rank - b._rank;
  return 0;
}

export class SearchService {
  public async search(params: {
    userId: string;
    q?: string;
    type: SearchType;
    lat?: number;
    lon?: number;
    limit?: number;
    offset?: number;
  }): Promise<SearchResponse> {
    const userId = params.userId.trim();
    if (!userId) throw Object.assign(new Error('userId is required'), { status: 400 });
    const type = params.type;
    if (type !== 'groups' && type !== 'events' && type !== 'polls' && type !== 'posts') {
      throw Object.assign(new Error('type must be groups, events, polls, or posts'), { status: 400 });
    }
    const q = (params.q ?? '').trim();
    const limit = clampLimit(params.limit);
    const offset = Math.max(0, Math.floor(params.offset ?? 0));
    const origin = parseGeoPoint(params.lat, params.lon);
    const browse = q.length === 0;

    if (!browse && q.length < 2) {
      return { type, nextOffset: null, [`${type}`]: [] } as SearchResponse;
    }
    if (browse && (type === 'polls' || type === 'posts')) {
      return type === 'polls'
        ? { type, polls: [], nextOffset: null }
        : { type, posts: [], nextOffset: null };
    }

    if (type === 'groups') {
      const items = await this.searchGroups(userId, q, origin, browse);
      const paged = page(items, offset, limit);
      return { type, groups: paged.items, nextOffset: paged.nextOffset };
    }
    if (type === 'events') {
      const items = await this.searchEvents(userId, q, origin, browse);
      const paged = page(items, offset, limit);
      return { type, events: paged.items, nextOffset: paged.nextOffset };
    }
    if (type === 'polls') {
      const items = await this.searchPolls(userId, q, browse);
      const paged = page(items, offset, limit);
      return { type, polls: paged.items, nextOffset: paged.nextOffset };
    }
    const items = await this.searchPosts(userId, q, browse);
    const paged = page(items, offset, limit);
    return { type, posts: paged.items, nextOffset: paged.nextOffset };
  }

  private async memberGroupIds(userId: string, statuses: string[]): Promise<string[]> {
    const rows = await prisma.groupMember.findMany({
      where: { userId, status: { in: statuses } },
      select: { groupId: true },
    });
    return rows.map((r) => r.groupId);
  }

  private async searchGroups(
    userId: string,
    q: string,
    origin: { latitude: number; longitude: number } | null,
    browse: boolean
  ) {
    const memberIds = await this.memberGroupIds(userId, ['active', 'pending']);
    const match = browse ? null : ftsQuery(q);
    const fts = match ? await searchFtsIds('groups_fts', match) : [];
    const rankById = new Map(fts.map((r) => [r.id, r.rank]));
    const ids = browse ? undefined : fts.map((r) => r.id);
    if (!browse && (!ids || ids.length === 0)) return [];

    const groups = await prisma.group.findMany({
      where: {
        deletedAt: null,
        ...(ids ? { id: { in: ids } } : {}),
        ...(browse
          ? { isPublic: true }
          : { OR: [{ isPublic: true }, { id: { in: memberIds } }] }),
      },
      include: {
        members: { include: { user: true } },
        coverPhotos: { orderBy: { id: 'asc' } },
        announcements: {
          orderBy: { position: 'desc' },
          select: {
            id: true,
            position: true,
            createdAt: true,
            entries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
          },
        },
      },
    });

    const qn = normalizeSearchText(q);
    const ranked: Array<Ranked<GroupScoped & { snippet?: string; distanceMeters?: number }>> = [];
    for (const group of groups) {
      const scoped = await groupService.getByIdForUser(group.id, userId);
      if (!scoped) continue;
      if (!scoped.isPublic && scoped.membershipStatus === 'none') continue;
      const point = parseGeoPoint(group.latitude, group.longitude);
      const distance = origin && point ? haversineMeters(origin, point) : null;
      const name = normalizeSearchText(group.name);
      const keywords = keywordsFromJson(group.keywordsJson);
      ranked.push({
        ...scoped,
        snippet: snippet(group.desc || group.location || group.category),
        ...(distance != null ? { distanceMeters: Math.round(distance) } : {}),
        _rank: rankById.get(group.id) ?? 0,
        _distance: distance,
        _exact: !browse && name === qn,
        _prefix: !browse && name.startsWith(qn),
        _keyword: !browse && keywords.includes(qn),
        _category: !browse && normalizeSearchText(group.category) === qn,
      });
    }

    ranked.sort((a, b) => {
      const base = compareRanked(a, b, !!origin);
      if (base !== 0) return base;
      const aMember = a.membershipStatus === 'member' || a.membershipStatus === 'admin' ? 1 : 0;
      const bMember = b.membershipStatus === 'member' || b.membershipStatus === 'admin' ? 1 : 0;
      if (aMember !== bMember) return bMember - aMember;
      const aCount = Math.log((a.memberCount ?? 0) + 1);
      const bCount = Math.log((b.memberCount ?? 0) + 1);
      if (aCount !== bCount) return bCount - aCount;
      return new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime();
    });

    const hits = ranked.map(({ _rank, _distance, _exact, _prefix, ...hit }) => hit);
    if (hits.length === 0) return hits;

    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const upcoming = await prisma.event.findMany({
      where: {
        groupId: { in: hits.map((h) => h.id) },
        start: { gte: now, lte: weekEnd },
      },
      select: { groupId: true, isPublic: true },
    });
    const memberGroupIds = new Set(
      hits
        .filter((h) => h.membershipStatus === 'member' || h.membershipStatus === 'admin')
        .map((h) => h.id)
    );
    const counts = new Map<string, number>();
    for (const event of upcoming) {
      if (!memberGroupIds.has(event.groupId) && !event.isPublic) continue;
      counts.set(event.groupId, (counts.get(event.groupId) ?? 0) + 1);
    }
    return hits.map((hit) => ({
      ...hit,
      upcomingEventCount: counts.get(hit.id) ?? 0,
    }));
  }

  private async searchEvents(
    userId: string,
    q: string,
    origin: { latitude: number; longitude: number } | null,
    browse: boolean
  ) {
    const memberIds = await this.memberGroupIds(userId, ['active']);
    const match = browse ? null : ftsQuery(q);
    const fts = match ? await searchFtsIds('events_fts', match) : [];
    const rankById = new Map(fts.map((r) => [r.id, r.rank]));
    const ids = browse ? undefined : fts.map((r) => r.id);
    if (!browse && (!ids || ids.length === 0)) return [];

    const now = new Date();
    const events = await prisma.event.findMany({
      where: {
        group: { deletedAt: null },
        ...(ids ? { id: { in: ids } } : { isPublic: true, end: { gte: now } }),
        ...(browse
          ? {}
          : { OR: [{ isPublic: true }, { groupId: { in: memberIds } }, { createdBy: userId }] }),
      },
      include: {
        coverPhotos: { orderBy: { id: 'asc' } },
        attachments: { orderBy: { id: 'asc' } },
        rsvps: true,
        comments: { include: { photos: true, reactions: true }, orderBy: { createdAt: 'asc' } },
        timeSuggestions: { orderBy: { createdAt: 'desc' } },
        tasks: { orderBy: { createdAt: 'asc' } },
      },
    });

    const qn = normalizeSearchText(q);
    const ranked: Array<Ranked<EventDetailed & { snippet?: string; distanceMeters?: number }>> = [];
    for (const event of events) {
      let detailed: EventDetailed | null = null;
      try {
        detailed = await eventService.getById(event.id, userId);
      } catch {
        continue;
      }
      if (!detailed) continue;
      const point = parseGeoPoint(event.latitude, event.longitude);
      const distance = origin && point ? haversineMeters(origin, point) : null;
      const name = normalizeSearchText(event.name);
      const keywords = keywordsFromJson(event.keywordsJson);
      ranked.push({
        ...detailed,
        snippet: snippet(event.description || event.location),
        ...(distance != null ? { distanceMeters: Math.round(distance) } : {}),
        _rank: rankById.get(event.id) ?? 0,
        _distance: distance,
        _exact: !browse && name === qn,
        _prefix: !browse && name.startsWith(qn),
        _keyword: !browse && keywords.includes(qn),
        _category: false,
      });
    }

    ranked.sort((a, b) => {
      const base = compareRanked(a, b, !!origin);
      if (base !== 0) return base;
      const aUp = new Date(a.end).getTime() >= Date.now() ? 1 : 0;
      const bUp = new Date(b.end).getTime() >= Date.now() ? 1 : 0;
      if (aUp !== bUp) return bUp - aUp;
      return new Date(a.start).getTime() - new Date(b.start).getTime();
    });

    return ranked.map(({ _rank, _distance, _exact, _prefix, ...hit }) => hit);
  }

  private async searchPolls(userId: string, q: string, browse: boolean) {
    const memberIds = await this.memberGroupIds(userId, ['active']);
    if (memberIds.length === 0) return [];
    const match = browse ? null : ftsQuery(q);
    const fts = match ? await searchFtsIds('polls_fts', match) : [];
    const rankById = new Map(fts.map((r) => [r.id, r.rank]));
    const ids = browse ? undefined : fts.map((r) => r.id);
    if (!browse && (!ids || ids.length === 0)) return [];

    const polls = await prisma.poll.findMany({
      where: {
        groupId: { in: memberIds },
        group: { deletedAt: null },
        ...(ids ? { id: { in: ids } } : {}),
      },
    });

    const qn = normalizeSearchText(q);
    const ranked: Array<Ranked<Poll & { snippet?: string }>> = [];
    for (const poll of polls) {
      let mapped: Poll | null = null;
      try {
        mapped = await pollService.getById(poll.id, userId);
      } catch {
        continue;
      }
      if (!mapped) continue;
      const title = normalizeSearchText(poll.title);
      ranked.push({
        ...mapped,
        snippet: snippet(poll.description || stripHtml(mapped.options?.[0]?.textHtml)),
        _rank: rankById.get(poll.id) ?? 0,
        _distance: null,
        _exact: !browse && title === qn,
        _prefix: !browse && title.startsWith(qn),
        _keyword: false,
        _category: false,
      });
    }

    ranked.sort((a, b) => {
      const base = compareRanked(a, b, false);
      if (base !== 0) return base;
      const aOpen = a.closedAt ? 0 : 1;
      const bOpen = b.closedAt ? 0 : 1;
      if (aOpen !== bOpen) return bOpen - aOpen;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return ranked.map(({ _rank, _distance, _exact, _prefix, ...hit }) => hit);
  }

  private async searchPosts(userId: string, q: string, browse: boolean) {
    const memberIds = await this.memberGroupIds(userId, ['active']);
    if (memberIds.length === 0) return [];
    const match = browse ? null : ftsQuery(q);
    const fts = match ? await searchFtsIds('posts_fts', match) : [];
    const rankById = new Map(fts.map((r) => [r.id, r.rank]));
    const ids = browse ? undefined : fts.map((r) => r.id);
    if (!browse && (!ids || ids.length === 0)) return [];

    const posts = await prisma.groupPost.findMany({
      where: {
        activityKey: null,
        groupId: { in: memberIds },
        group: { deletedAt: null },
        ...(ids ? { id: { in: ids } } : {}),
      },
      include: {
        group: { select: { name: true } },
        reactions: { select: { emoji: true, userId: true } },
        comments: {
          include: { reactions: { select: { emoji: true, userId: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const qn = normalizeSearchText(q);
    const ranked: Array<Ranked<GroupPost & { snippet?: string; groupName?: string }>> = posts.map((post) => {
      const title = normalizeSearchText(post.title);
      return {
        id: post.id,
        groupId: post.groupId,
        userId: post.userId,
        title: post.title,
        body: post.body,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
        reactions: [],
        comments: [],
        snippet: snippet(stripPostBody(post.body)),
        groupName: post.group.name,
        _rank: rankById.get(post.id) ?? 0,
        _distance: null,
        _exact: !browse && title === qn,
        _prefix: !browse && title.startsWith(qn),
        _keyword: false,
        _category: false,
      };
    });

    ranked.sort((a, b) => {
      const base = compareRanked(a, b, false);
      if (base !== 0) return base;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return ranked.map(({ _rank, _distance, _exact, _prefix, ...hit }) => hit);
  }
}
