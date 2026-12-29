/** Add or remove one group from the user's favorites. */
export interface FavoriteGroupInput {
  favorite: boolean;
}

/** Owned groups to keep after a paid plan ends. */
export interface KeptGroupsInput {
  groupIds: string[];
}
