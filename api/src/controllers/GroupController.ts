import {
  Body,
  Controller,
  Delete,
  Get,
  Path,
  Patch,
  Post,
  Put,
  QueryParam,
  Route,
  Tags,
  SuccessResponse,
} from 'tsoa';
import {
  Group,
  GroupScoped,
  GroupInput,
  GroupUpdate,
  GroupAnnouncement,
  GroupAnnouncementInput,
  User,
  PendingMembershipRequest,
  MembershipRequestNoteInput,
  MembershipRequestAction,
  GroupPost,
  GroupPostCreateInput,
  GroupPostUpdateInput,
  GroupPostComment,
  GroupPostCommentCreateInput,
  GroupPostCommentUpdateInput,
  GroupPostReactionInput,
  NotifPrefs,
  NotifPrefsPartial,
  GroupStorageBreakdown,
  GroupStorageFileList,
  GroupStorageFileDeleteInput,
  GroupHierarchy,
  GroupActivityPage,
  GroupActivityThreadInput,
  GroupBreadcrumbTrail,
  ParentGroupInviteInput,
  ParentGroupDecisionInput,
} from '../models';
import { GroupService } from '../services/GroupService';
import { groupParents } from '../services/GroupParentService';
import { httpError } from '../utils/httpError';

@Route('groups')
@Tags('Groups')
export class GroupController extends Controller {
  private groupService = new GroupService();

  /**
   * Get all groups
   * @summary Retrieves a list of groups with info scoped by user's membership status. Requires userId.
   * @param includeDeleted When true, includes soft-deleted groups where user is owner.
   */
  @Get()
  public async getGroups(
    @QueryParam() userId: string,
    @QueryParam() includeDeleted?: boolean
  ): Promise<GroupScoped[]> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return this.groupService.getAllForUser(userId, includeDeleted === true);
  }

  /**
   * Get group by ID
   * @summary Retrieves a single group with info scoped by user's membership status. Requires userId.
   */
  @Get('{id}')
  public async getGroup(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<GroupScoped> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const group = await this.groupService.getByIdForUser(id, userId);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    return group;
  }

  /**
   * Get group members
   * @summary Retrieves all members of a specific group. Requires caller to be a member.
   */
  @Get('{id}/members')
  public async getGroupMembers(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<User[]> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const group = await this.groupService.getByIdForUser(id, userId);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.membershipStatus !== 'member' && group.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be a member to view group members');
    }
    return this.groupService.getMembers(id);
  }

  /**
   * Create a new group
   * @summary Creates a new group with initial members
   */
  @Post()
  @SuccessResponse('201', 'Created')
  public async createGroup(@Body() body: GroupInput): Promise<Group> {
    this.setStatus(201);
    return this.groupService.create(body);
  }

  /**
   * Update a group
   * @summary Updates an existing group. Requires admin.
   */
  @Put('{id}')
  public async updateGroup(
    @Path() id: string,
    @QueryParam() userId: string,
    @Body() body: GroupUpdate
  ): Promise<GroupScoped> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const scoped = await this.groupService.getByIdForUser(id, userId);
    if (!scoped) {
      throw httpError(404, 'Group not found');
    }
    if (scoped.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to update group');
    }
    await this.groupService.update(id, body);
    const updated = await this.groupService.getByIdForUser(id, userId);
    return updated!;
  }

  /** Add an announcement thread at the highest priority. Requires admin. Returns all threads. */
  @Post('{id}/announcements')
  @SuccessResponse('201', 'Created')
  public async createGroupAnnouncement(
    @Path() id: string,
    @QueryParam() userId: string,
    @Body() body: GroupAnnouncementInput
  ): Promise<GroupAnnouncement[]> {
    const announcements = await this.groupService.createAnnouncement(id, userId, body.body);
    this.setStatus(201);
    return announcements;
  }

  /** Write new text for a thread, keeping the previous text. Requires admin. Returns all threads. */
  @Post('{id}/announcements/{announcementId}/entries')
  @SuccessResponse('201', 'Created')
  public async replaceGroupAnnouncement(
    @Path() id: string,
    @Path() announcementId: string,
    @QueryParam() userId: string,
    @Body() body: GroupAnnouncementInput
  ): Promise<GroupAnnouncement[]> {
    const announcements = await this.groupService.replaceAnnouncement(id, announcementId, userId, body.body);
    this.setStatus(201);
    return announcements;
  }

  /** Edit an existing text in a thread. Requires admin. Returns all threads. */
  @Patch('{id}/announcements/{announcementId}/entries/{entryId}')
  public async updateGroupAnnouncementEntry(
    @Path() id: string,
    @Path() announcementId: string,
    @Path() entryId: string,
    @QueryParam() userId: string,
    @Body() body: GroupAnnouncementInput
  ): Promise<GroupAnnouncement[]> {
    return this.groupService.updateAnnouncementEntry(id, announcementId, entryId, userId, body.body);
  }

  /** Delete a text in a thread. Deleting the current text restores the latest older one, or deletes the thread if none remain. Requires admin. Returns all threads. */
  @Delete('{id}/announcements/{announcementId}/entries/{entryId}')
  public async deleteGroupAnnouncementEntry(
    @Path() id: string,
    @Path() announcementId: string,
    @Path() entryId: string,
    @QueryParam() userId: string
  ): Promise<GroupAnnouncement[]> {
    return this.groupService.deleteAnnouncementEntry(id, announcementId, entryId, userId);
  }

  /** Delete an announcement thread. Requires admin. Returns the remaining threads. */
  @Delete('{id}/announcements/{announcementId}')
  public async deleteGroupAnnouncement(
    @Path() id: string,
    @Path() announcementId: string,
    @QueryParam() userId: string
  ): Promise<GroupAnnouncement[]> {
    return this.groupService.deleteAnnouncement(id, announcementId, userId);
  }

  /**
   * Regenerate invite code
   * @summary Issues a new invite code for joining; existing members are unchanged. Requires admin.
   */
  @Post('{id}/regenerate-invite-code')
  @SuccessResponse('200', 'OK')
  public async regenerateInviteCode(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<{ inviteCode: string }> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const scoped = await this.groupService.getByIdForUser(id, userId);
    if (!scoped) {
      throw httpError(404, 'Group not found');
    }
    if (scoped.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to regenerate invite code');
    }
    const { inviteCode } = await this.groupService.regenerateInviteCode(id, userId);
    this.setStatus(200);
    return { inviteCode };
  }

  /**
   * Hard-delete a group
   * @summary Permanently removes a group and all its data. Owner only.
   */
  @Delete('{id}')
  @SuccessResponse('204', 'No Content')
  public async deleteGroup(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      await this.groupService.hardDelete(id, userId);
      this.setStatus(204);
    } catch (e: any) {
      if (e?.status === 404) {
        throw httpError(404, 'Group not found');
      }
      if (e?.message?.includes('owner')) {
        this.setStatus(403);
        throw new Error('Must be owner to delete group');
      }
      throw e;
    }
  }

  /**
   * Soft-delete a group
   * @summary Marks a group as deleted. Owner only.
   */
  @Post('{id}/soft-delete')
  @SuccessResponse('200', 'OK')
  public async softDeleteGroup(
    @Path() id: string,
    @Body() body: { userId: string }
  ): Promise<{ success: boolean }> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      await this.groupService.softDelete(id, body.userId);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('owner')) {
        this.setStatus(403);
        throw new Error('Must be owner to soft-delete group');
      }
      throw e;
    }
  }

  /**
   * Recover a soft-deleted group
   * @summary Restores a soft-deleted group. Owner only.
   */
  @Post('{id}/recover')
  @SuccessResponse('200', 'OK')
  public async recoverGroup(
    @Path() id: string,
    @Body() body: { userId: string }
  ): Promise<{ success: boolean }> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      await this.groupService.recoverGroup(id, body.userId);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('owner')) {
        this.setStatus(403);
        throw new Error('Must be owner to recover group');
      }
      throw e;
    }
  }

  /**
   * Storage usage broken down by events, polls, and posts. Requires an active member.
   */
  @Get('{id}/storage-breakdown')
  public async getStorageBreakdown(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<GroupStorageBreakdown> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return this.groupService.getStorageBreakdown(id, userId);
  }

  /**
   * Files billed to a storage category. Requires an active member.
   */
  @Get('{id}/storage-files/{category}')
  public async getStorageFiles(
    @Path() id: string,
    @Path() category: string,
    @QueryParam() userId: string
  ): Promise<GroupStorageFileList> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return this.groupService.listStorageFiles(id, userId, category);
  }

  /**
   * Remove a photo from this group's records and delete it from S3.
   * Owner/admin may delete any photo; members may delete photos they uploaded.
   */
  @Delete('{id}/storage-files')
  public async deleteStorageFile(
    @Path() id: string,
    @QueryParam() userId: string,
    @Body() body: GroupStorageFileDeleteInput
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    await this.groupService.deleteStorageFile(id, userId, body.url);
  }

  /**
   * Group activity feed, newest first. Requires membership.
   */
  @Get('{id}/activity')
  public async getGroupActivity(
    @Path() id: string,
    @QueryParam() userId: string,
    @QueryParam() offset?: number,
    @QueryParam() limit?: number
  ): Promise<GroupActivityPage> {
    if (!userId) throw httpError(400, 'userId is required');
    return this.groupService.getGroupActivity(id, userId, offset, limit);
  }

  /**
   * Get or create the thread holding an activity's reactions and comments. Requires membership.
   */
  @Post('{id}/activity/thread')
  public async openGroupActivityThread(
    @Path() id: string,
    @Body() body: GroupActivityThreadInput
  ): Promise<GroupPost> {
    if (!body?.userId || !body?.activityId) throw httpError(400, 'userId and activityId are required');
    return this.groupService.openGroupActivityThread(id, body);
  }

  /**
   * Parent, children, and pending parent requests for this group.
   */
  @Get('{id}/hierarchy')
  public async getGroupHierarchy(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<GroupHierarchy> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return groupParents.getHierarchy(id, userId);
  }

  /**
   * Root-to-group path with sibling groups at each level, for breadcrumbs.
   */
  @Get('{id}/breadcrumb')
  public async getGroupBreadcrumb(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<GroupBreadcrumbTrail> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return groupParents.getBreadcrumb(id, userId);
  }

  /**
   * Request a parent group using that group's invite code. Pending until the parent approves.
   */
  @Post('{id}/parent')
  @SuccessResponse('200', 'OK')
  public async requestParentGroup(
    @Path() id: string,
    @Body() body: ParentGroupInviteInput
  ): Promise<GroupHierarchy> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    if (!body?.inviteCode?.trim()) {
      this.setStatus(400);
      throw new Error('inviteCode is required');
    }
    const result = await groupParents.request(id, body.userId, body.inviteCode);
    this.setStatus(200);
    return result;
  }

  /**
   * Remove this group's parent, or cancel a pending parent request.
   */
  @Delete('{id}/parent')
  public async clearParentGroup(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    await groupParents.clearParent(id, userId);
  }

  /**
   * Approve or reject an incoming child-group request.
   */
  @Post('{id}/child-requests/{childGroupId}')
  @SuccessResponse('200', 'OK')
  public async decideChildGroupRequest(
    @Path() id: string,
    @Path() childGroupId: string,
    @Body() body: ParentGroupDecisionInput
  ): Promise<{ success: boolean }> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    if (body.action !== 'approve' && body.action !== 'reject') {
      this.setStatus(400);
      throw new Error('action must be approve or reject');
    }
    await groupParents.decide(id, childGroupId, body.userId, body.action);
    this.setStatus(200);
    return { success: true };
  }

  /**
   * Remove an approved child group from this parent.
   */
  @Delete('{id}/children/{childGroupId}')
  public async removeChildGroup(
    @Path() id: string,
    @Path() childGroupId: string,
    @QueryParam() userId: string
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    await groupParents.removeChild(id, childGroupId, userId);
  }

  /**
   * Join a group by invite code
   * @summary Join or request to join a group using its invite code
   */
  @Post('join-by-code')
  @SuccessResponse('200', 'OK')
  public async joinByInviteCode(
    @Body() body: { inviteCode: string; userId: string }
  ): Promise<{
    success: boolean;
    groupId: string;
    groupName: string;
    status: 'joined' | 'pending';
    alreadyMember?: boolean;
  }> {
    if (!body?.inviteCode?.trim()) {
      this.setStatus(400);
      throw new Error('inviteCode is required');
    }
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      const result = await this.groupService.joinByInviteCode(body.inviteCode, body.userId);
      this.setStatus(200);
      return { success: true, ...result };
    } catch (e: any) {
      if (e?.status === 403) {
        this.setStatus(403);
        throw new Error(e?.message || 'Forbidden');
      }
      throw e;
    }
  }

  /**
   * Join a group by id (from a shared event, poll, or post link)
   * @summary Join or request to join a group
   */
  @Post('{id}/join')
  @SuccessResponse('200', 'OK')
  public async joinGroup(
    @Path() id: string,
    @Body() body: { userId: string }
  ): Promise<{
    success: boolean;
    groupId: string;
    groupName: string;
    status: 'joined' | 'pending';
    alreadyMember?: boolean;
  }> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      const result = await this.groupService.joinGroup(id, body.userId);
      this.setStatus(200);
      return { success: true, ...result };
    } catch (e: any) {
      if (e?.status === 404) {
        throw httpError(404, e?.message || 'Group not found');
      }
      throw e;
    }
  }

  /**
   * Leave a group
   * @summary Remove the current user from the group. Owner cannot leave.
   */
  @Post('{id}/leave')
  @SuccessResponse('200', 'OK')
  public async leaveGroup(
    @Path() id: string,
    @Body() body: { userId: string; /** Skip recording this in group activity. */ silent?: boolean }
  ): Promise<{ success: boolean }> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    try {
      await this.groupService.leaveGroup(id, body.userId, body.silent === true);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('Owner cannot leave')) {
        this.setStatus(403);
        throw new Error('Owner cannot leave the group.');
      }
      throw e;
    }
  }

  /**
   * Get pending membership requests
   * @summary Retrieves pending requests for a group. Requires admin.
   */
  @Get('{id}/requests/pending')
  public async getPendingRequests(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<PendingMembershipRequest[]> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const group = await this.groupService.getByIdForUser(id, userId);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to view pending requests');
    }
    return this.groupService.getPendingRequests(id);
  }

  /**
   * Leave a note for a user with a pending join request. Requires admin.
   */
  @Post('{id}/requests/note')
  public async setMembershipRequestNote(
    @Path() id: string,
    @QueryParam() userId: string,
    @Body() body: MembershipRequestNoteInput
  ): Promise<void> {
    if (!userId) throw httpError(400, 'userId is required');
    const group = await this.groupService.getByIdForUser(id, userId);
    if (!group) throw httpError(404, 'Group not found');
    if (group.membershipStatus !== 'admin') throw httpError(403, 'Must be admin to handle membership requests');
    await this.groupService.setMembershipRequestNote(id, userId, body);
  }

  /**
   * Remove a member from the group
   * @summary Admin removes a member. Cannot remove owner.
   */
  @Post('{id}/members/{memberId}/remove')
  @SuccessResponse('200', 'OK')
  public async removeMember(
    @Path() id: string,
    @Path() memberId: string,
    @Body() body: { performedBy: string }
  ): Promise<{ success: boolean }> {
    if (!body?.performedBy) {
      this.setStatus(400);
      throw new Error('performedBy is required');
    }
    const group = await this.groupService.getByIdForUser(id, body.performedBy);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to remove members');
    }
    try {
      await this.groupService.removeMember(id, memberId, body.performedBy);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('owner')) {
        this.setStatus(403);
        throw new Error('Cannot remove owner from group');
      }
      if (e?.message?.includes('Member not found')) {
        throw httpError(404, String(e.message));
      }
      throw e;
    }
  }

  /**
   * Set a member's role (admin or member)
   * @summary Admin sets a member's role. Cannot change owner.
   */
  @Put('{id}/members/{memberId}/role')
  @SuccessResponse('200', 'OK')
  public async setMemberRole(
    @Path() id: string,
    @Path() memberId: string,
    @Body() body: { performedBy: string; role: 'admin' | 'member' }
  ): Promise<{ success: boolean }> {
    if (!body?.performedBy || !body?.role) {
      this.setStatus(400);
      throw new Error('performedBy and role are required');
    }
    const group = await this.groupService.getByIdForUser(id, body.performedBy);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to change member roles');
    }
    try {
      await this.groupService.setMemberRole(id, memberId, body.role, body.performedBy);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('owner')) {
        this.setStatus(403);
        throw new Error('Cannot change owner role');
      }
      if (e?.message?.includes('Member not found')) {
        throw httpError(404, String(e.message));
      }
      throw e;
    }
  }

  /**
   * Transfer owner role to another member
   * @summary Owner transfers ownership to an admin on an equal or higher plan.
   */
  @Put('{id}/owner')
  @SuccessResponse('200', 'OK')
  public async setOwner(
    @Path() id: string,
    @Body() body: { performedBy: string; userId: string }
  ): Promise<{ success: boolean }> {
    if (!body?.performedBy || !body?.userId) {
      this.setStatus(400);
      throw new Error('performedBy and userId are required');
    }
    const group = await this.groupService.getByIdForUser(id, body.performedBy);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.ownerId !== body.performedBy) {
      this.setStatus(403);
      throw new Error('Must be owner to transfer ownership');
    }
    try {
      await this.groupService.setOwner(id, body.userId, body.performedBy);
      this.setStatus(200);
      return { success: true };
    } catch (e: any) {
      if (e?.message?.includes('Already owner')) {
        this.setStatus(400);
        throw e;
      }
      if (e?.message?.includes('Member not found')) {
        throw httpError(404, String(e.message));
      }
      throw e;
    }
  }

  /**
   * Handle membership request
   * @summary Approve or reject a membership request. Requires admin.
   */
  @Post('{id}/requests/handle')
  public async handleMembershipRequest(
    @Path() id: string,
    @QueryParam() userId: string,
    @Body() body: MembershipRequestAction
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    const group = await this.groupService.getByIdForUser(id, userId);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    if (group.membershipStatus !== 'admin') {
      this.setStatus(403);
      throw new Error('Must be admin to handle membership requests');
    }
    try {
      await this.groupService.handleMembershipRequest(id, body);
      this.setStatus(200);
    } catch (e: any) {
      if (e?.status === 403) {
        this.setStatus(403);
        throw new Error(e?.message || 'Forbidden');
      }
      throw e;
    }
  }

  /**
   * Set the user's display name for this group. Null or empty restores the profile name.
   */
  @Put('{id}/members/{userId}/display-name')
  public async updateMemberDisplayName(
    @Path() id: string,
    @Path() userId: string,
    @Body() body: { displayName: string | null }
  ): Promise<void> {
    await this.groupService.updateMemberDisplayName(id, userId, body.displayName);
  }

  /**
   * Update user's color preference for a group
   * @summary Sets the user's custom color for a specific group
   */
  @Put('{id}/members/{userId}/color')
  public async updateMemberColor(
    @Path() id: string,
    @Path() userId: string,
    @Body() body: { colorHex: string }
  ): Promise<void> {
    const group = await this.groupService.getById(id);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    await this.groupService.updateMemberColor(id, userId, body.colorHex);
    this.setStatus(200);
  }

  /**
   * Get user's color preference for a group
   * @summary Retrieves the user's custom color for a specific group
   */
  @Get('{id}/members/{userId}/color')
  public async getMemberColor(
    @Path() id: string,
    @Path() userId: string
  ): Promise<{ colorHex: string | null }> {
    const group = await this.groupService.getById(id);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    const colorHex = await this.groupService.getMemberColor(id, userId);
    return { colorHex };
  }

  /**
   * Update user's in-app notification preferences for a group
   * @summary Merges into stored per-group prefs; delivery also requires matching global user prefs.
   */
  @Put('{id}/members/{userId}/notification-preferences')
  public async updateMemberNotifPrefs(
    @Path() id: string,
    @Path() userId: string,
    @Body() body: NotifPrefsPartial
  ): Promise<void> {
    const group = await this.groupService.getById(id);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    await this.groupService.updateMemberNotifPrefs(id, userId, body);
    this.setStatus(200);
  }

  /**
   * Get user's resolved notification preferences for a group
   */
  @Get('{id}/members/{userId}/notification-preferences')
  public async getMemberNotifPrefs(
    @Path() id: string,
    @Path() userId: string
  ): Promise<NotifPrefs> {
    const group = await this.groupService.getById(id);
    if (!group) {
      throw httpError(404, 'Group not found');
    }
    return this.groupService.getMemberNotifPrefs(id, userId);
  }

  /**
   * Get user's color preferences for all their groups
   * @summary Retrieves all group color preferences for a user
   */
  @Get('members/{userId}/colors')
  public async getAllMemberColors(
    @Path() userId: string
  ): Promise<Record<string, string>> {
    return this.groupService.getAllMemberColors(userId);
  }

  /** List posts in a group (active members only). */
  @Get('{id}/posts')
  public async getGroupPosts(
    @Path() id: string,
    @QueryParam() userId: string
  ): Promise<GroupPost[]> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    return this.groupService.getGroupPosts(id, userId);
  }

  /** Create a group post (active members only). */
  @Post('{id}/posts')
  @SuccessResponse('201', 'Created')
  public async createGroupPost(
    @Path() id: string,
    @Body() body: GroupPostCreateInput
  ): Promise<GroupPost> {
    if (!body?.userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    this.setStatus(201);
    return this.groupService.createGroupPost(id, body);
  }

  /** Update your own group post. */
  @Patch('posts/{postId}')
  public async updateGroupPost(
    @Path() postId: string,
    @Body() body: GroupPostUpdateInput
  ): Promise<GroupPost> {
    if (!body?.userId || !body?.body?.trim()) {
      this.setStatus(400);
      throw new Error('userId and body are required');
    }
    return this.groupService.updateGroupPost(postId, body);
  }

  /** Delete your own group post. */
  @Delete('posts/{postId}')
  @SuccessResponse('204', 'No Content')
  public async deleteGroupPost(@Path() postId: string, @QueryParam() userId: string): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    await this.groupService.deleteGroupPost(postId, userId);
    this.setStatus(204);
  }

  /** Toggle a reaction on a group post (same emoji removes it). */
  @Post('posts/{postId}/reactions')
  public async toggleGroupPostReaction(
    @Path() postId: string,
    @Body() body: GroupPostReactionInput
  ): Promise<GroupPost> {
    if (!body?.userId || !body?.emoji?.trim()) {
      this.setStatus(400);
      throw new Error('userId and emoji are required');
    }
    return this.groupService.toggleGroupPostReaction(postId, body);
  }

  /** Add a comment (or reply via parentCommentId) on a group post. */
  @Post('posts/{postId}/comments')
  @SuccessResponse('201', 'Created')
  public async createGroupPostComment(
    @Path() postId: string,
    @Body() body: GroupPostCommentCreateInput
  ): Promise<GroupPostComment> {
    if (!body?.userId || !body?.body?.trim()) {
      this.setStatus(400);
      throw new Error('userId and body are required');
    }
    this.setStatus(201);
    return this.groupService.createGroupPostComment(postId, body);
  }

  /** Update your own group post comment. */
  @Patch('post-comments/{commentId}')
  public async updateGroupPostComment(
    @Path() commentId: string,
    @Body() body: GroupPostCommentUpdateInput
  ): Promise<GroupPostComment> {
    if (!body?.userId || !body?.body?.trim()) {
      this.setStatus(400);
      throw new Error('userId and body are required');
    }
    return this.groupService.updateGroupPostComment(commentId, body);
  }

  /** Delete your own group post comment. */
  @Delete('post-comments/{commentId}')
  @SuccessResponse('204', 'No Content')
  public async deleteGroupPostComment(
    @Path() commentId: string,
    @QueryParam() userId: string
  ): Promise<void> {
    if (!userId) {
      this.setStatus(400);
      throw new Error('userId is required');
    }
    await this.groupService.deleteGroupPostComment(commentId, userId);
    this.setStatus(204);
  }

  /** Toggle a reaction on a group post comment (same emoji removes it). */
  @Post('post-comments/{commentId}/reactions')
  public async toggleGroupPostCommentReaction(
    @Path() commentId: string,
    @Body() body: GroupPostReactionInput
  ): Promise<GroupPostComment> {
    if (!body?.userId || !body?.emoji?.trim()) {
      this.setStatus(400);
      throw new Error('userId and emoji are required');
    }
    return this.groupService.toggleGroupPostCommentReaction(commentId, body);
  }
}
