import type { User } from './User';

/** User's relationship to a group - determines what info is returned */
export type MembershipStatus = 'none' | 'pending' | 'member' | 'admin';

/**
 * Group model - represents a social group (full, for members/admins)
 */
export interface Group {
  /** Unique group identifier */
  id: string;
  /** Group name */
  name: string;
  /** Group description */
  desc: string;
  /** Current text of the highest-priority announcement (visible to all members) */
  announcement?: string | null;
  /** All announcement threads, highest priority first */
  announcements?: GroupAnnouncement[];
  /** Group thumbnail/avatar URL */
  thumbnail?: string | null;
  /** Cover / banner image URLs (uploaded), ordered */
  coverPhotos: string[];
  /** DiceBear icons seed for generated avatar */
  avatarSeed?: string | null;
  /** Unique invite code for joining the group */
  inviteCode?: string | null;
  /** When true, new members must be approved; when false, join is immediate */
  requireApprovalToJoin: boolean;
  /** Optional location shown under the group name. */
  location?: string | null;
  /** Place name when chosen from Places; null for free-text. */
  locationName?: string | null;
  /** Full formatted address when chosen from Places; null for free-text. */
  locationAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Optional category, either from the suggested list or entered by the group. */
  category?: string | null;
  /** Up to 10 keywords associated with the group for search. */
  keywords?: string[];
  /** Public groups can be found and joined without an invite. */
  isPublic?: boolean;
  /** Max bytes this group may store in S3. Default Small = 1 GiB. */
  maxStorageBytes: number;
  sizeTier: 'small' | 'medium' | 'large';
  pendingSizeTier?: 'small' | 'medium' | 'large' | null;
  /** When the current paid size add-on started (billing day-of-month). */
  sizeStartedAt?: Date | null;
  graceEndsAt?: Date | null;
  /** Bytes used by this group's images and file attachments. */
  usedStorageBytes?: number;
  /** ID of the group's owner */
  ownerId: string;
  /** Present for the owner. Used to choose who can receive ownership. */
  memberPlans?: MemberPlan[];
  /** Array of admin user IDs */
  adminIds: string[];
  /** Array of member user IDs */
  memberIds: string[];
  /** Array of pending member request user IDs */
  pendingMemberIds?: string[];
  /** ID of the user who created this group */
  createdBy: string;
  /** ID of the user who last updated this group */
  updatedBy: string;
  /** Timestamp when the group was created */
  createdAt: Date;
  /** Timestamp when the group was last updated */
  updatedAt: Date;
}

/**
 * Group scoped by membership - API returns only appropriate fields per user's status
 */
export interface GroupScoped {
  id: string;
  name: string;
  desc: string;
  announcement?: string | null;
  /** All announcement threads, highest priority first */
  announcements?: GroupAnnouncement[];
  thumbnail?: string | null;
  coverPhotos: string[];
  avatarSeed?: string | null;
  requireApprovalToJoin: boolean;
  /** Optional location shown under the group name. */
  location?: string | null;
  /** Place name when chosen from Places; null for free-text. */
  locationName?: string | null;
  /** Full formatted address when chosen from Places; null for free-text. */
  locationAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Optional category, either from the suggested list or entered by the group. */
  category?: string | null;
  /** Up to 10 keywords associated with the group for search. */
  keywords?: string[];
  /** Public groups can be found and joined without an invite. */
  isPublic?: boolean;
  /** Max bytes this group may store in S3. Default Small = 1 GiB. */
  maxStorageBytes: number;
  sizeTier: 'small' | 'medium' | 'large';
  pendingSizeTier?: 'small' | 'medium' | 'large' | null;
  /** When the current paid size add-on started (billing day-of-month). */
  sizeStartedAt?: Date | null;
  graceEndsAt?: Date | null;
  /**
   * When the owner's downgrade will permanently delete this group.
   * Absent for groups that stay.
   */
  deletionScheduledAt?: Date | null;
  /** When the owner's downgrade will reduce this kept group to Small. */
  sizeReductionScheduledAt?: Date | null;
  /** Bytes used by this group's images and file attachments. Present on group detail. */
  usedStorageBytes?: number;
  memberCount: number;
  membershipStatus: MembershipStatus;
  /** Present when member or admin */
  inviteCode?: string | null;
  ownerId?: string;
  /** Present for the owner. Used to choose who can receive ownership. */
  memberPlans?: MemberPlan[];
  adminIds?: string[];
  memberIds?: string[];
  /** Group-specific display names by user id. Members not listed use their profile name. */
  memberDisplayNames?: Record<string, string>;
  /** Present when admin only */
  pendingMemberIds?: string[];
  /** Note from an admin on the viewer's own pending request. */
  requestNote?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  /** Set when group is soft-deleted */
  deletedAt?: Date | null;
  deletedBy?: string | null;
}

/**
 * Input for creating a new group
 */
export interface GroupInput {
  id: string;
  name: string;
  desc: string;
  thumbnail?: string | null;
  coverPhotos?: string[];
  avatarSeed?: string | null;
  inviteCode?: string | null;
  requireApprovalToJoin?: boolean;
  /** Optional location shown under the group name. */
  location?: string | null;
  /** Place name when chosen from Places; null for free-text. */
  locationName?: string | null;
  /** Full formatted address when chosen from Places; null for free-text. */
  locationAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Optional category, either from the suggested list or entered by the group. */
  category?: string | null;
  /** Up to 10 keywords associated with the group for search. */
  keywords?: string[] | null;
  /** Public groups can be found and joined without an invite. */
  isPublic?: boolean;
  /** Enterprise owners may choose small, medium, or large. Other plans ignore this. */
  sizeTier?: 'small' | 'medium' | 'large';
  ownerId: string;
  adminIds?: string[];
  memberIds?: string[];
  createdBy: string;
  /** Invite code of the parent group. Sends a pending parent request after create. */
  parentInviteCode?: string | null;
}

/**
 * Input for updating a group
 */
export interface GroupUpdate {
  name?: string;
  desc?: string;
  /** Replaces the text of the highest-priority announcement, creates one if none exists, or removes it when empty. */
  announcement?: string | null;
  thumbnail?: string | null;
  coverPhotos?: string[];
  avatarSeed?: string | null;
  requireApprovalToJoin?: boolean;
  /** Optional location shown under the group name. */
  location?: string | null;
  /** Place name when chosen from Places; null for free-text. */
  locationName?: string | null;
  /** Full formatted address when chosen from Places; null for free-text. */
  locationAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Optional category, either from the suggested list or entered by the group. */
  category?: string | null;
  /** Up to 10 keywords associated with the group for search. */
  keywords?: string[] | null;
  /** Public groups can be found and joined without an invite. */
  isPublic?: boolean;
  /** Enterprise owners may set small, medium, or large. */
  sizeTier?: 'small' | 'medium' | 'large';
  ownerId?: string;
  adminIds?: string[];
  memberIds?: string[];
  updatedBy: string;
  /** Invite code of the parent group. Sends a pending parent request. */
  parentInviteCode?: string | null;
  /** When true, removes the current parent and cancels a pending parent request. */
  clearParent?: boolean;
}

export interface GroupAnnouncementEntry {
  id: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

/** An announcement thread. */
export interface GroupAnnouncement {
  id: string;
  /** Fixed order assigned at creation. Higher values have higher priority. */
  position: number;
  createdAt: Date;
  /** Newest first. The first entry is the current text. */
  entries: GroupAnnouncementEntry[];
}

export interface GroupAnnouncementInput {
  body: string;
}

/**
 * Group member role
 */
export type GroupRole = 'member' | 'admin' | 'owner';

/**
 * Group member status
 */
export type GroupMemberStatus = 'pending' | 'active' | 'rejected';

/**
 * Membership request action
 */
export interface MembershipRequestAction {
  /** User ID of the member request */
  userId: string;
  /** Action to take: approve or reject */
  action: 'approve' | 'reject';
}

export interface PendingMembershipRequest extends User {
  /** Note from an admin, visible to the requesting user. */
  requestNote?: string;
}

export interface MembershipRequestNoteInput {
  /** User ID of the member request */
  userId: string;
  /**
   * Empty clears the note.
   * @maxLength 500
   */
  note: string;
}

export interface GroupPostReactionEntry {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface GroupPostComment {
  id: string;
  postId: string;
  userId: string;
  body: string;
  parentCommentId?: string;
  createdAt: Date;
  updatedAt: Date;
  reactions: GroupPostReactionEntry[];
}

export interface GroupPost {
  id: string;
  groupId: string;
  userId: string;
  title: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  reactions: GroupPostReactionEntry[];
  comments: GroupPostComment[];
}

export interface GroupPostCreateInput {
  id: string;
  userId: string;
  title: string;
  body: string;
  /** Client-resolved mention targets; server validates against group roster */
  mentionedUserIds?: string[];
}

export interface GroupPostUpdateInput {
  userId: string;
  title: string;
  body: string;
  /** Client-resolved mention targets; server validates against group roster */
  mentionedUserIds?: string[];
}

export interface GroupPostCommentCreateInput {
  id: string;
  userId: string;
  body: string;
  parentCommentId?: string;
  /** Client-resolved mention targets; server validates against group roster */
  mentionedUserIds?: string[];
}

export interface GroupPostCommentUpdateInput {
  userId: string;
  body: string;
  /** When set (including `null`), replaces reply parent; omit to leave unchanged. */
  parentCommentId?: string | null;
  /** Client-resolved mention targets; server validates against group roster */
  mentionedUserIds?: string[];
}

export interface GroupPostReactionInput {
  userId: string;
  emoji: string;
}

export interface MemberPlan {
  userId: string;
  subscriptionTier: 'free' | 'pro' | 'enterprise';
  /** Server decision: this member's plan can take ownership from the current owner. */
  canReceiveOwnership?: boolean;
}

export interface SubscriptionCancelGroup {
  id: string;
  name: string;
  usedBytes: number;
}

/** Whether owned groups already fit the free plan: 2 groups of at most 1 GB each. */
export interface SubscriptionCancelCheck {
  allowed: boolean;
  ownedCount: number;
  overStorage: SubscriptionCancelGroup[];
}

export interface OwnedGroupQuota {
  ownedGroupCount: number;
  subscriptionTier: 'free' | 'pro' | 'enterprise';
  planLabel: string;
  /** Shown on the current plan when it has a price. */
  priceLabel: string | null;
  /** Pro price for the paywall. */
  proPriceLabel: string;
  /** Renews or Expires while a paid period has an end date. */
  periodLabel: 'Renews' | 'Expires' | null;
  /** Null on Enterprise, which has no group cap. */
  groupCapacity: number | null;
  canCreateGroup: boolean;
  /** Why creating a group is blocked. Null when it is allowed. */
  createLimitMessage: string | null;
  canChooseGroupSize: boolean;
  showUpgrade: boolean;
  showManage: boolean;
  subscriptionExpiresAt?: Date | null;
  /** Start of the current provider period. Grace after it ends is half of this span. */
  subscriptionStartedAt?: Date | null;
  /** False when Pro is cancelled and access continues until subscriptionExpiresAt. */
  subscriptionWillRenew?: boolean;
  /** Set once the paid period has ended and the grace clock is running. */
  downgradeAt?: Date | null;
  /** True while a plan is ending or the grace period has started. */
  downgradePending: boolean;
  /** True after the paid period has ended and free-plan limits are in the grace window. */
  graceStarted: boolean;
  /** True when extra owned groups will be deleted and the owner can choose which ones stay. */
  choosingKeepers: boolean;
  /** Date extra groups are deleted. Null when a downgrade is not pending. */
  plannedDowngradeAt: Date | null;
  /** Most owned groups the owner may keep through the downgrade. */
  ownershipKeepCount: number | null;
  /** Owned groups that will be kept. Empty unless choosingKeepers. */
  keptGroupIds: string[];
  /** Developer notice when a subscription is at risk, such as a failed payment. */
  subscriptionWarning?: string | null;
}

export type GroupStorageCategoryId = 'group' | 'events' | 'polls' | 'posts';

export interface GroupStorageCategorySummary {
  id: GroupStorageCategoryId;
  usedBytes: number;
  fileCount: number;
}

export interface GroupStorageBreakdown {
  usedBytes: number;
  maxBytes: number;
  categories: GroupStorageCategorySummary[];
}

export interface GroupStorageFileItem {
  url: string;
  byteSize: number;
  sourceLabel?: string;
  /** Original or derived file name (used for non-image tiles). */
  fileName?: string;
  /** Display name of the member who uploaded this file. */
  uploadedByName?: string;
  uploadedByAvatarSeed?: string | null;
  uploadedByThumbnail?: string | null;
  /** Viewer may delete this file (owner/admin, or the member who uploaded it). */
  canDelete: boolean;
}

export interface GroupStorageFileList {
  category: GroupStorageCategoryId;
  files: GroupStorageFileItem[];
}

export interface GroupStorageFileDeleteInput {
  url: string;
}

export interface GroupRelationSummary {
  groupId: string;
  name: string;
  thumbnail?: string | null;
  avatarSeed?: string | null;
  membershipStatus: MembershipStatus;
  memberCount: number;
}

export interface GroupHierarchy {
  parent: GroupRelationSummary | null;
  pendingParent: GroupRelationSummary | null;
  children: GroupRelationSummary[];
  pendingChildren: GroupRelationSummary[];
}

export interface GroupBreadcrumbNode {
  groupId: string;
  name: string;
  siblings: GroupRelationSummary[];
}

export interface GroupBreadcrumbTrail {
  path: GroupBreadcrumbNode[];
}

export interface ParentGroupInviteInput {
  inviteCode: string;
  userId: string;
}

export interface ParentGroupDecisionInput {
  userId: string;
  action: 'approve' | 'reject';
}


export type GroupActivityType =
  | 'group_created'
  | 'group_updated'
  | 'event_created'
  | 'poll_created'
  | 'post_created'
  | 'member_joined'
  | 'announcement_created'
  | 'announcement_updated'
  | 'owner_changed'
  | 'member_promoted'
  | 'member_demoted'
  | 'member_removed'
  | 'member_left';

export type GroupInfoField =
  | 'name'
  | 'description'
  | 'cover_photo'
  | 'avatar'
  | 'join_approval'
  | 'size'
  | 'parent_group'
  | 'location'
  | 'category'
  | 'visibility';

export interface GroupActivityActor {
  id: string;
  name: string;
  avatarSeed?: string | null;
  thumbnail?: string | null;
}

export interface GroupActivity {
  id: string;
  type: GroupActivityType;
  createdAt: Date;
  /** Null when the user no longer exists. */
  actor: GroupActivityActor | null;
  /** Event, poll, post, announcement, or affected member's user id. */
  targetId?: string;
  /** Title of the related item, announcement text, or the new group name. */
  detail?: string;
  /** Member affected by a role change or removal. */
  targetUser?: GroupActivityActor;
  /** Fields changed by a group_updated activity. */
  fields?: GroupInfoField[];
  /** Resulting field values after a group_updated activity. Empty string means the field was cleared. */
  values?: Record<string, string>;
  /** Reactions and comments, managed through the post endpoints. Absent until someone interacts. */
  thread?: GroupPost;
}

export interface GroupActivityThreadInput {
  userId: string;
  activityId: string;
}

export interface GroupActivityPage {
  items: GroupActivity[];
  /** Offset of the next page; null when there are no older activities. */
  nextOffset: number | null;
  /** True when activities accept reactions and comments. */
  threadsEnabled?: boolean;
}
