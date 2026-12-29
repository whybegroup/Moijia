/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { SearchEventHit } from './SearchEventHit';
import type { SearchGroupHit } from './SearchGroupHit';
import type { SearchPollHit } from './SearchPollHit';
import type { SearchPostHit } from './SearchPostHit';
import type { SearchType } from './SearchType';
export type SearchResponse = {
    type: SearchType;
    groups?: Array<SearchGroupHit>;
    events?: Array<SearchEventHit>;
    polls?: Array<SearchPollHit>;
    posts?: Array<SearchPostHit>;
    nextOffset: number | null;
};

