/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { EventFileAttachment } from './EventFileAttachment';
/**
 * Input for creating a new event
 */
export type EventInput = {
    id: string;
    groupId: string;
    createdBy: string;
    name: string;
    /**
     * Event description (multiline)
     */
    description?: string;
    coverPhotos?: Array<string>;
    attachments?: Array<EventFileAttachment>;
    start: string;
    end: string;
    isAllDay?: boolean;
    location?: string;
    /**
     * Defaults to false when omitted (free text). Set true when picking a Places suggestion.
     */
    locationLinkable?: boolean;
    locationName?: string | null;
    locationAddress?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    minAttendees?: number;
    maxAttendees?: number;
    enableWaitlist?: boolean;
    allowMaybe?: boolean;
    /**
     * Defaults to the group's visibility: public groups create public events,
     * private groups create private events. Private groups reject `true`.
     */
    isPublic?: boolean;
    /**
     * Up to 10 keywords associated with the event for search.
     */
    keywords?: Array<string> | null;
    /**
     * ISO instant; omit for no deadline on create.
     */
    rsvpDeadline?: string | null;
    recurrenceRule?: string | null;
    /**
     * IANA zone (`Intl…resolvedOptions().timeZone`) so WEEKLY materialization matches the device calendar.
     */
    viewerTimeZone?: string;
};

