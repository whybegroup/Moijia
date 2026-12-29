/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupActivityActor } from './GroupActivityActor';
import type { GroupActivityType } from './GroupActivityType';
import type { GroupInfoField } from './GroupInfoField';
import type { GroupPost } from './GroupPost';
import type { Record_string_string_ } from './Record_string_string_';
export type GroupActivity = {
    id: string;
    type: GroupActivityType;
    createdAt: string;
    /**
     * Null when the user no longer exists.
     */
    actor: GroupActivityActor | null;
    /**
     * Event, poll, post, announcement, or affected member's user id.
     */
    targetId?: string;
    /**
     * Title of the related item, announcement text, or the new group name.
     */
    detail?: string;
    /**
     * Member affected by a role change or removal.
     */
    targetUser?: GroupActivityActor;
    /**
     * Fields changed by a group_updated activity.
     */
    fields?: Array<GroupInfoField>;
    /**
     * Resulting field values after a group_updated activity. Empty string means the field was cleared.
     */
    values?: Record_string_string_;
    /**
     * Reactions and comments, managed through the post endpoints. Absent until someone interacts.
     */
    thread?: GroupPost;
};

