/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupAnnouncementEntry } from './GroupAnnouncementEntry';
/**
 * An announcement thread.
 */
export type GroupAnnouncement = {
    id: string;
    /**
     * Fixed order assigned at creation. Higher values have higher priority.
     */
    position: number;
    createdAt: string;
    /**
     * Newest first. The first entry is the current text.
     */
    entries: Array<GroupAnnouncementEntry>;
};

