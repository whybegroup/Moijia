/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { GroupActivity } from './GroupActivity';
export type GroupActivityPage = {
    items: Array<GroupActivity>;
    /**
     * Offset of the next page; null when there are no older activities.
     */
    nextOffset: number | null;
    /**
     * True when activities accept reactions and comments.
     */
    threadsEnabled?: boolean;
};

