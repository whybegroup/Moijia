/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { SearchResponse } from '../models/SearchResponse';
import type { SearchType } from '../models/SearchType';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class SearchService {
    /**
     * Search groups, events, polls, or posts the caller can view.
     * Empty q browses public groups or upcoming public events.
     * @param userId
     * @param type
     * @param q
     * @param lat
     * @param lon
     * @param limit
     * @param offset
     * @returns SearchResponse Ok
     * @throws ApiError
     */
    public static search(
        userId: string,
        type: SearchType,
        q?: string,
        lat?: number,
        lon?: number,
        limit?: number,
        offset?: number,
    ): CancelablePromise<SearchResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/search',
            query: {
                'userId': userId,
                'type': type,
                'q': q,
                'lat': lat,
                'lon': lon,
                'limit': limit,
                'offset': offset,
            },
        });
    }
}
