/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupActivityActor } from './GroupActivityActor';
import type { GroupActivityType } from './GroupActivityType';
import type { GroupInfoField } from './GroupInfoField';
export type GroupActivity = {
    id: string;
    type: GroupActivityType;
    createdAt: string;
    /**
     * Null when the user no longer exists.
     */
    actor: GroupActivityActor | null;
    /**
     * Event, poll, post, or announcement id.
     */
    targetId?: string;
    /**
     * Title of the related item, announcement text, or the new group name.
     */
    detail?: string;
    /**
     * Fields changed by a group_updated activity.
     */
    fields?: Array<GroupInfoField>;
};

