import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  GroupsService,
  type GroupActivity,
  type GroupActivityPage,
  type GroupPost,
  type GroupPostComment,
  type GroupPostCommentCreateInput,
  type GroupPostCommentUpdateInput,
} from '@moijia/client';
import { queryKeys } from '../../config/queryClient';

/** Reactions and comments on group activities, stored as post threads. */
export function useGroupActivityThreads(groupId: string, userId: string) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.groups.activity(groupId, userId);

  const patch = async (activityId: string, update: (thread: GroupPost | undefined) => GroupPost | undefined) => {
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<InfiniteData<GroupActivityPage>>(queryKey, (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((a) => (a.id === activityId ? { ...a, thread: update(a.thread) } : a)),
        })),
      }
    );
  };

  const patchComments = (activityId: string, update: (comments: GroupPostComment[]) => GroupPostComment[]) =>
    patch(activityId, (t) => t && { ...t, comments: update(t.comments) });

  const threadId = async (activity: GroupActivity) => {
    if (activity.thread) return activity.thread.id;
    const thread = await GroupsService.openGroupActivityThread(groupId, { userId, activityId: activity.id });
    await patch(activity.id, () => thread);
    return thread.id;
  };

  const onSettled = (_d: unknown, _e: unknown, vars: { activity: GroupActivity }) => {
    if (vars.activity.type === 'post_created') {
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups.posts(groupId, userId) });
    }
    return queryClient.invalidateQueries({ queryKey });
  };

  const react = useMutation({
    mutationFn: async ({ activity, emoji }: { activity: GroupActivity; emoji: string }) =>
      GroupsService.toggleGroupPostReaction(await threadId(activity), { userId, emoji }),
    onSuccess: (thread, { activity }) => patch(activity.id, () => thread),
    onSettled,
  });

  const addComment = useMutation({
    mutationFn: async ({ activity, input }: { activity: GroupActivity; input: GroupPostCommentCreateInput }) =>
      GroupsService.createGroupPostComment(await threadId(activity), input),
    onSuccess: (comment, { activity }) => patchComments(activity.id, (cs) => [...cs, comment]),
    onSettled,
  });

  const replaceComment = (comment: GroupPostComment, { activity }: { activity: GroupActivity }) =>
    patchComments(activity.id, (cs) => cs.map((c) => (c.id === comment.id ? comment : c)));

  const updateComment = useMutation({
    mutationFn: ({
      commentId,
      input,
    }: {
      activity: GroupActivity;
      commentId: string;
      input: Omit<GroupPostCommentUpdateInput, 'userId'>;
    }) => GroupsService.updateGroupPostComment(commentId, { ...input, userId }),
    onSuccess: replaceComment,
    onSettled,
  });

  const deleteComment = useMutation({
    mutationFn: ({ commentId }: { activity: GroupActivity; commentId: string }) =>
      GroupsService.deleteGroupPostComment(commentId, userId),
    onSuccess: (_r, { activity, commentId }) =>
      patchComments(activity.id, (cs) =>
        cs
          .filter((c) => c.id !== commentId)
          .map((c) => (c.parentCommentId === commentId ? { ...c, parentCommentId: undefined } : c))
      ),
    onSettled,
  });

  const reactToComment = useMutation({
    mutationFn: ({ commentId, emoji }: { activity: GroupActivity; commentId: string; emoji: string }) =>
      GroupsService.toggleGroupPostCommentReaction(commentId, { userId, emoji }),
    onSuccess: replaceComment,
    onSettled,
  });

  return { react, addComment, updateComment, deleteComment, reactToComment };
}
