import { Controller, Get, QueryParam, Route, Tags } from 'tsoa';
import type { SearchResponse, SearchType } from '../models';
import { SearchService } from '../services/SearchService';
import { httpError } from '../utils/httpError';

@Route('search')
@Tags('Search')
export class SearchController extends Controller {
  private searchService = new SearchService();

  /**
   * Search groups, events, polls, or posts the caller can view.
   * Empty q browses public groups or upcoming public events.
   */
  @Get()
  public async search(
    @QueryParam() userId: string,
    @QueryParam() type: SearchType,
    @QueryParam() q?: string,
    @QueryParam() lat?: number,
    @QueryParam() lon?: number,
    @QueryParam() limit?: number,
    @QueryParam() offset?: number
  ): Promise<SearchResponse> {
    if (!userId) throw httpError(400, 'userId is required');
    if (!type) throw httpError(400, 'type is required');
    try {
      return await this.searchService.search({ userId, type, q, lat, lon, limit, offset });
    } catch (err: any) {
      throw httpError(err.status || 500, err.message || 'Search failed');
    }
  }
}
