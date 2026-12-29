import { GROUP_NAMES_SELECT, nameInGroup } from '../utils/groupDisplayNames';
import { PrismaClient } from '@prisma/client';
import { Notification, NotificationInput } from '../models';
import { notifTypeToPrefKey, parseNotifPrefsJson } from '../utils/notifPrefsCore';
import { userIsWatchingEvent } from '../utils/eventWatch';
import { PushNotificationService } from './PushNotificationService';
import {
  eventTimeUpdatedNotificationBody,
  newEventNotificationBody,
  timeSuggestionNotificationBody,
} from '../utils/formatNotificationEventWhen';
import { formatInstantInTimeZone } from '../utils/timeZone';

const prisma = new PrismaClient();
const pushNotificationService = new PushNotificationService();

export class NotificationService {
  /**
   * Get all notifications with optional user filtering.
   * A saved profile time zone wins. `timeZone` is the device zone, used until one is saved.
   */
  public async getAll(userId?: string, timeZone?: string): Promise<Notification[]> {
    const notifications = await prisma.notification.findMany({
      where: userId ? { userId } : undefined,
      orderBy: {
        ts: 'desc',
      },
    });
    const mapped = notifications.map((n) => this.mapNotification(n));
    const withInstants = await this.embedDowngradeInstants(mapped);
    const zone = await this.viewerTimeZone(userId, timeZone);
    const formatted = zone ? this.formatIsoInstants(withInstants, zone) : withInstants;
    return this.applyViewerTimeZoneToBodies(formatted, zone);
  }

  /**
   * Get notification by ID
   */
  public async getById(id: string): Promise<Notification | null> {
    const notification = await prisma.notification.findUnique({
      where: { id },
    });
    return notification ? this.mapNotification(notification) : null;
  }

  /**
   * Create a notification
   */
  public async create(input: NotificationInput): Promise<Notification> {
    const notification = await prisma.notification.create({
      data: {
        ...input,
        read: input.read ?? false,
        ts: input.ts ? new Date(input.ts) : new Date(),
        navigable: input.navigable ?? false,
      },
    });
    const mapped = this.mapNotification(notification);
    if (mapped.userId) {
      void pushNotificationService.sendForNotification(mapped).catch(() => undefined);
    }
    return mapped;
  }

  /**
   * Mark notification as read/unread
   */
  public async updateReadStatus(id: string, read: boolean): Promise<Notification> {
    const notification = await prisma.notification.update({
      where: { id },
      data: { read },
    });
    return this.mapNotification(notification);
  }

  /**
   * Get unread count for a user
   */
  public async getUnreadCount(userId: string): Promise<number> {
    return await prisma.notification.count({
      where: {
        userId,
        read: false,
      },
    });
  }

  /**
   * Mark all notifications as read for a user
   */
  public async markAllAsRead(userId: string): Promise<void> {
    await prisma.notification.updateMany({
      where: {
        userId,
        read: false,
      },
      data: {
        read: true,
      },
    });
  }

  /**
   * Delete a notification
   */
  public async delete(id: string): Promise<void> {
    await prisma.notification.delete({
      where: { id },
    });
  }

  /**
   * Create notification for a user
   */
  public async createForUser(
    userId: string,
    title: string,
    body: string,
    options?: {
      type?: string;
      icon?: string;
      groupId?: string;
      eventId?: string;
      pollId?: string;
      postId?: string;
      commentId?: string;
      dest?: 'group' | 'event' | 'poll';
    }
  ): Promise<Notification | null> {
    const ok = await this.shouldDeliverNotification(
      userId,
      options?.groupId,
      options?.type,
      options?.eventId
    );
    if (!ok) return null;
    return this.create({
      id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      userId,
      title,
      body,
      type: options?.type || 'general',
      icon: options?.icon || '🔔',
      groupId: options?.groupId,
      eventId: options?.eventId,
      pollId: options?.pollId,
      postId: options?.postId,
      commentId: options?.commentId,
      dest: options?.dest,
      navigable: !!(options?.groupId || options?.eventId || options?.pollId || options?.postId),
    });
  }

  /**
   * Same title for each user, with the body written in that user's saved time zone.
   */
  public async createForUsersInTheirTimeZone(
    userIds: string[],
    title: string,
    bodyForZone: (timeZone: string | null) => string,
    options?: {
      type?: string;
      icon?: string;
      groupId?: string;
      eventId?: string;
      pollId?: string;
      postId?: string;
      commentId?: string;
      dest?: 'group' | 'event' | 'poll';
    }
  ): Promise<Notification[]> {
    if (userIds.length === 0) return [];
    const rows = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, timeZone: true },
    });
    const zoneById = new Map(rows.map((row) => [row.id, row.timeZone?.trim() || null]));
    const groups = new Map<string, string[]>();
    for (const id of userIds) {
      const key = zoneById.get(id) ?? '';
      const list = groups.get(key) ?? [];
      list.push(id);
      groups.set(key, list);
    }
    const created: Notification[] = [];
    for (const [key, ids] of groups) {
      const batch = await this.createForUsers(ids, title, bodyForZone(key || null), options);
      created.push(...batch);
    }
    return created;
  }

  /**
   * Create notification for multiple users
   */
  public async createForUsers(
    userIds: string[],
    title: string,
    body: string,
    options?: {
      type?: string;
      icon?: string;
      groupId?: string;
      eventId?: string;
      pollId?: string;
      postId?: string;
      commentId?: string;
      dest?: 'group' | 'event' | 'poll';
    }
  ): Promise<Notification[]> {
    const notifications = await Promise.all(
      userIds.map((userId) => this.createForUser(userId, title, body, options))
    );
    return notifications.filter((n): n is Notification => n !== null);
  }

  /**
   * Global prefs AND (when groupId set) active member per-group prefs must allow this type.
   */
  private async shouldDeliverNotification(
    userId: string,
    groupId: string | undefined,
    notificationType: string | undefined,
    eventId?: string
  ): Promise<boolean> {
    const key = notifTypeToPrefKey(notificationType);
    if (key !== null) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { notifPrefsJson: true },
      });
      const globalPrefs = parseNotifPrefsJson(user?.notifPrefsJson);
      if (!globalPrefs[key]) return false;

      if (groupId) {
        const member = await prisma.groupMember.findUnique({
          where: {
            groupId_userId: { groupId, userId },
          },
          select: { status: true, notifPrefsJson: true },
        });
        const pendingAllowed = notificationType === 'group_request_note' && member?.status === 'pending';
        if (!member || (member.status !== 'active' && !pendingAllowed)) return false;

        const groupPrefs = parseNotifPrefsJson(member.notifPrefsJson);
        if (!groupPrefs[key]) return false;
      }
    }

    // New-event alerts still go to the group so people can find the event and follow it.
    if (eventId && notificationType !== 'event_created') {
      return userIsWatchingEvent(userId, eventId);
    }
    return true;
  }

  /**
   * Map Prisma notification to Notification model
   */
  private mapNotification(n: any): Notification {
    return {
      ...n,
      dest: n.dest as 'group' | 'event' | 'poll' | null,
    };
  }

  /**
   * Older downgrade notices stored a server-local date string. Swap that for the
   * UTC instant (`downgradeAt`) so the client can format it in the device zone.
   */
  private async embedDowngradeInstants(notifications: Notification[]): Promise<Notification[]> {
    const titles = new Set(['Plan grace period', 'Group storage will shrink', 'Group will be deleted']);
    const hasInstant = (body: string) =>
      /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z/.test(body);
    const targets = notifications.filter((n) => titles.has(n.title) && !hasInstant(n.body));
    if (targets.length === 0) return notifications;

    const ownerIds = [
      ...new Set(
        targets
          .filter((n) => n.title === 'Plan grace period' && n.userId)
          .map((n) => n.userId as string)
      ),
    ];
    const groupIds = [
      ...new Set(
        targets.filter((n) => n.title !== 'Plan grace period' && n.groupId).map((n) => n.groupId as string)
      ),
    ];
    const [users, owners] = await Promise.all([
      ownerIds.length
        ? prisma.user.findMany({
            where: { id: { in: ownerIds }, downgradeAt: { not: null } },
            select: { id: true, downgradeAt: true },
          })
        : Promise.resolve([]),
      groupIds.length
        ? prisma.groupMember.findMany({
            where: { groupId: { in: groupIds }, role: 'owner', status: 'active' },
            select: { groupId: true, user: { select: { downgradeAt: true } } },
          })
        : Promise.resolve([]),
    ]);
    const byUser = new Map(users.map((user) => [user.id, user.downgradeAt]));
    const byGroup = new Map(
      owners.filter((owner) => owner.user.downgradeAt).map((owner) => [owner.groupId, owner.user.downgradeAt])
    );

    return notifications.map((n) => {
      if (!titles.has(n.title) || hasInstant(n.body)) return n;
      const at =
        n.title === 'Plan grace period'
          ? n.userId
            ? byUser.get(n.userId)
            : null
          : n.groupId
            ? byGroup.get(n.groupId)
            : null;
      if (!at) return n;
      const body = n.body.replace(
        /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+(?:\d{1,2}:\d{2}[\s\u202f]*[AP]M(?:\s+\([^)]+\))?|\d{4})\b/g,
        at.toISOString()
      );
      return body === n.body ? n : { ...n, body };
    });
  }

  private async viewerTimeZone(userId?: string, deviceTimeZone?: string): Promise<string | undefined> {
    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { timeZone: true },
      });
      const stored = user?.timeZone?.trim();
      if (stored) return stored;
    }
    const device = deviceTimeZone?.trim();
    return device || undefined;
  }

  private formatIsoInstants(notifications: Notification[], timeZone: string): Notification[] {
    return notifications.map((notification) => {
      const body = notification.body.replace(
        /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z/g,
        (iso) => {
          const date = new Date(iso);
          return Number.isNaN(date.getTime()) ? iso : formatInstantInTimeZone(date, timeZone);
        }
      );
      return body === notification.body ? notification : { ...notification, body };
    });
  }

  private async applyViewerTimeZoneToBodies(
    notifications: Notification[],
    timeZone?: string
  ): Promise<Notification[]> {
    const tz = timeZone?.trim();
    if (!tz) return notifications;

    const eventIds = [
      ...new Set(notifications.map((n) => n.eventId).filter((id): id is string => !!id)),
    ];
    if (eventIds.length === 0) return notifications;

    const events = await prisma.event.findMany({
      where: { id: { in: eventIds } },
      select: { id: true, groupId: true, name: true, start: true, end: true, isAllDay: true },
    });
    const byId = new Map(events.map((e) => [e.id, e]));

    const suggestionNotifs = notifications.filter((n) => n.type === 'time_suggestion' && n.eventId);
    const suggestions = suggestionNotifs.length
      ? await prisma.eventTimeSuggestion.findMany({
          where: { eventId: { in: [...new Set(suggestionNotifs.map((n) => n.eventId as string))] } },
          select: { eventId: true, start: true, createdAt: true, suggestedBy: true },
        })
      : [];
    const suggesterIds = [...new Set(suggestions.map((s) => s.suggestedBy))];
    const suggesters = suggesterIds.length
      ? await prisma.user.findMany({
          where: { id: { in: suggesterIds } },
          select: { id: true, displayName: true, name: true, groupMemberships: GROUP_NAMES_SELECT },
        })
      : [];
    const suggesterById = new Map(suggesters.map((u) => [u.id, u]));

    return notifications.map((n) => {
      const ev = n.eventId ? byId.get(n.eventId) : undefined;
      if (!ev) return n;
      if (n.type === 'event_created') {
        return { ...n, body: newEventNotificationBody(ev.name, ev.start, tz, ev.isAllDay) };
      }
      if (n.type === 'event_time_changed') {
        return { ...n, body: eventTimeUpdatedNotificationBody(ev.name, ev.start, ev.end, tz, ev.isAllDay) };
      }
      if (n.type === 'time_suggestion') {
        const notifTs = new Date(n.ts).getTime();
        const match = suggestions
          .filter((s) => s.eventId === n.eventId)
          .sort(
            (a, b) =>
              Math.abs(a.createdAt.getTime() - notifTs) - Math.abs(b.createdAt.getTime() - notifTs)
          )[0];
        if (!match) return n;
        const suggester = suggesterById.get(match.suggestedBy);
        const who = (suggester && nameInGroup(suggester, ev.groupId)) || 'Someone';
        return { ...n, body: timeSuggestionNotificationBody(who, match.start, ev.name, tz) };
      }
      return n;
    });
  }
}
