/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { MembershipStatus } from './MembershipStatus';
export type GroupRelationSummary = {
    groupId: string;
    name: string;
    thumbnail?: string | null;
    avatarSeed?: string | null;
    membershipStatus: MembershipStatus;
    memberCount: number;
};

