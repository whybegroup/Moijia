/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupRelationSummary } from './GroupRelationSummary';
export type GroupHierarchy = {
    parent: GroupRelationSummary | null;
    pendingParent: GroupRelationSummary | null;
    children: Array<GroupRelationSummary>;
    pendingChildren: Array<GroupRelationSummary>;
};

