/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Input for updating a group
 */
export type GroupUpdate = {
    name?: string;
    desc?: string;
    /**
     * Replaces the text of the highest-priority announcement, creates one if none exists, or removes it when empty.
     */
    announcement?: string | null;
    thumbnail?: string | null;
    coverPhotos?: Array<string>;
    avatarSeed?: string | null;
    requireApprovalToJoin?: boolean;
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
    keywords?: Array<string> | null;
    /**
     * Public groups can be found and joined without an invite.
     */
    isPublic?: boolean;
    /**
     * Enterprise owners may set small, medium, or large.
     */
    sizeTier?: GroupUpdate.sizeTier;
    ownerId?: string;
    adminIds?: Array<string>;
    memberIds?: Array<string>;
    updatedBy: string;
    /**
     * Invite code of the parent group. Sends a pending parent request.
     */
    parentInviteCode?: string | null;
    /**
     * When true, removes the current parent and cancels a pending parent request.
     */
    clearParent?: boolean;
};
export namespace GroupUpdate {
    /**
     * Enterprise owners may set small, medium, or large.
     */
    export enum sizeTier {
        SMALL = 'small',
        MEDIUM = 'medium',
        LARGE = 'large',
    }
}

