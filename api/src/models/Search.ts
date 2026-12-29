import type { EventDetailed } from './Event';
import type { GroupScoped } from './Group';
import type { GroupPost } from './Group';
import type { Poll } from './Poll';

export type SearchType = 'groups' | 'events' | 'polls' | 'posts';

export interface SearchGroupHit extends GroupScoped {
  snippet?: string;
  distanceMeters?: number;
  /** Events starting in the next 7 days. Non-members only see public events. */
  upcomingEventCount?: number;
}

export interface SearchEventHit extends EventDetailed {
  snippet?: string;
  distanceMeters?: number;
}

export interface SearchPollHit extends Poll {
  snippet?: string;
}

export interface SearchPostHit extends GroupPost {
  snippet?: string;
  groupName?: string;
}

export interface SearchResponse {
  type: SearchType;
  groups?: SearchGroupHit[];
  events?: SearchEventHit[];
  polls?: SearchPollHit[];
  posts?: SearchPostHit[];
  nextOffset: number | null;
}
