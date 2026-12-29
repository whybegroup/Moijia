/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Input for creating a new group
 */
export type GroupInput = {
    id: string;
    name: string;
    desc: string;
    thumbnail?: string | null;
    coverPhotos?: Array<string>;
    avatarSeed?: string | null;
    inviteCode?: string | null;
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
     * Enterprise owners may choose small, medium, or large. Other plans ignore this.
     */
    sizeTier?: GroupInput.sizeTier;
    ownerId: string;
    adminIds?: Array<string>;
    memberIds?: Array<string>;
    createdBy: string;
    /**
     * Invite code of the parent group. Sends a pending parent request after create.
     */
    parentInviteCode?: string | null;
};
export namespace GroupInput {
    /**
     * Enterprise owners may choose small, medium, or large. Other plans ignore this.
     */
    export enum sizeTier {
        SMALL = 'small',
        MEDIUM = 'medium',
        LARGE = 'large',
    }
}

