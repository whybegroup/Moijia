/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Record_string_string_ } from './Record_string_string_';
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
     * Enterprise owners may choose small, medium, or large. Other plans ignore this.
     */
    sizeTier?: GroupInput.sizeTier;
    ownerId: string;
    adminIds?: Array<string>;
    memberIds?: Array<string>;
    /**
     * Group-specific display names by user id. Members not listed use their profile name.
     */
    memberDisplayNames?: Record_string_string_;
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

