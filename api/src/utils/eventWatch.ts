import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/** Default watch when the user has no explicit EventWatch row: host, going, or maybe. */
export function defaultEventWatch(
  createdBy: string,
  userId: string,
  rsvpStatus?: string | null
): boolean {
  return createdBy === userId || rsvpStatus === 'going' || rsvpStatus === 'maybe';
}

/** Effective eye-button state for this user on this event. */
export async function userIsWatchingEvent(userId: string, eventId: string): Promise<boolean> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      createdBy: true,
      rsvps: { where: { userId }, select: { status: true } },
    },
  });
  if (!event) return false;

  const row = await prisma.eventWatch.findUnique({
    where: { eventId_userId: { eventId, userId } },
    select: { watching: true },
  });
  if (row) return row.watching;
  return defaultEventWatch(event.createdBy, userId, event.rsvps[0]?.status);
}
