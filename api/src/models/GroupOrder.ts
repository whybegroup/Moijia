/** Preferred display order of groups for a user (subset or full membership list). */
export interface GroupOrderInput {
  groupIds: string[];
}

/** Add or remove one group from the user's favorites. */
export interface FavoriteGroupInput {
  favorite: boolean;
}
