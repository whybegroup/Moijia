/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupAnnouncement } from './GroupAnnouncement';
import type { MemberPlan } from './MemberPlan';
import type { MembershipStatus } from './MembershipStatus';
import type { Record_string_string_ } from './Record_string_string_';
export type SearchGroupHit = {
    id: string;
    name: string;
    desc: string;
    announcement?: string | null;
    /**
     * All announcement threads, highest priority first
     */
    announcements?: Array<GroupAnnouncement>;
    thumbnail?: string | null;
    coverPhotos: Array<string>;
    avatarSeed?: string | null;
    requireApprovalToJoin: boolean;
    /**
     * Optional location shown under the group name.
     */
    location?: string | null;
    /**
     * Place name when chosen from Places; null for free-text.
     */
    locationName?: string | null;
    /**
     * Full formatted address when chosen from Places; null for free-text.
     */
    locationAddress?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    /**
     * Optional category, either from the suggested list or entered by the group.
     */
    category?: string | null;
    /**
     * Up to 10 keywords associated with the group for search.
     */
    keywords?: Array<string>;
    /**
     * Public groups can be found and joined without an invite.
     */
    isPublic?: boolean;
    /**
     * Max bytes this group may store in S3. Default Small = 1 GiB.
     */
    maxStorageBytes: number;
    sizeTier: SearchGroupHit.sizeTier;
    pendingSizeTier?: SearchGroupHit.pendingSizeTier | null;
    /**
     * When the current paid size add-on started (billing day-of-month).
     */
    sizeStartedAt?: string | null;
    graceEndsAt?: string | null;
    /**
     * When the owner's downgrade will permanently delete this group.
     * Absent for groups that stay.
     */
    deletionScheduledAt?: string | null;
    /**
     * When the owner's downgrade will reduce this kept group to Small.
     */
    sizeReductionScheduledAt?: string | null;
    /**
     * Bytes used by this group's images and file attachments. Present on group detail.
     */
    usedStorageBytes?: number;
    memberCount: number;
    membershipStatus: MembershipStatus;
    /**
     * Present when member or admin
     */
    inviteCode?: string | null;
    ownerId?: string;
    /**
     * Present for the owner. Used to choose who can receive ownership.
     */
    memberPlans?: Array<MemberPlan>;
    adminIds?: Array<string>;
    memberIds?: Array<string>;
    /**
     * Group-specific display names by user id. Members not listed use their profile name.
     */
    memberDisplayNames?: Record_string_string_;
    /**
     * Present when admin only
     */
    pendingMemberIds?: Array<string>;
    /**
     * Note from an admin on the viewer's own pending request.
     */
    requestNote?: string;
    createdBy?: string;
    updatedBy?: string;
    createdAt?: string;
    updatedAt?: string;
    /**
     * Set when group is soft-deleted
     */
    deletedAt?: string | null;
    deletedBy?: string | null;
    snippet?: string;
    distanceMeters?: number;
    /**
     * Events starting in the next 7 days. Non-members only see public events.
     */
    upcomingEventCount?: number;
};
export namespace SearchGroupHit {
    export enum sizeTier {
        SMALL = 'small',
        MEDIUM = 'medium',
        LARGE = 'large',
    }
    export enum pendingSizeTier {
        SMALL = 'small',
        MEDIUM = 'medium',
        LARGE = 'large',
    }
}

