/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Record_string_string_ } from './Record_string_string_';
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
     * Enterprise owners may set small, medium, or large.
     */
    sizeTier?: GroupUpdate.sizeTier;
    ownerId?: string;
    adminIds?: Array<string>;
    memberIds?: Array<string>;
    /**
     * Group-specific display names by user id. Members not listed use their profile name.
     */
    memberDisplayNames?: Record_string_string_;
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

