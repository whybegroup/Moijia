import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import type { GroupActivity, User } from '@moijia/client';
import { Colors, Fonts, Radius, Shadows } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTheme } from '../contexts/ThemeContext';
import { useGroupUsers } from '../hooks/api';
import { useGroupActivityThreads } from '../hooks/api/useGroupActivityThreads';
import {
  coverPhotoDraftDisplayUri,
  ensureGroupCanUpload,
  isCancelled,
  pickDeferredCoverPhotoFromCamera,
  pickDeferredCoverPhotoNative,
  pickFilesFromDevice,
  revokeCoverPhotoDraftPreview,
  uploadCoverPhotoDrafts,
  uploadPickedFileAsset,
  uploadUrlToDownloadUrl,
  type CoverPhotoDraft,
  type PickedFileAsset,
} from '../services/pickAndUploadImage';
import { apiErrorMessage } from '../utils/apiErrors';
import { confirmDestructive } from '../utils/confirmDestructive';
import { formatCreatedAtLabel } from '../utils/helpers';
import { computeMentionUserIdsForPost, type MentionMemberRow } from '../utils/mentionUtils';
import { scrollNodeToTopOfViewport } from '../utils/scrollInputAboveKeyboard';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { ForumPostMarkdownBody, type ForumPostImageLightboxState } from './ForumPostMarkdownBody';
import { FullReactionPickerModal } from './FullReactionPickerModal';
import { ImageLightboxModal } from './ImageLightboxModal';
import { ReactionQuickPicker } from './ReactionQuickPicker';
import { ThreadedCommentsSection, type ThreadComment } from './ThreadedCommentsSection';
import { UserAvatar } from './UserAvatar';

export type ActivityScroll = {
  scrollRef: RefObject<any>;
  scrollViewportYRef: MutableRefObject<number>;
  scrollOffsetYRef: MutableRefObject<number>;
};

type ReactionDetail = { emoji: string; userIds: string[] };

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function showError(title: string, err: unknown) {
  if (isCancelled(err)) return;
  Toast.show({ type: 'error', text1: title, text2: apiErrorMessage(err) });
}

function displayName(user: User | undefined): string {
  return user?.displayName || user?.name || 'Member';
}

export function GroupActivityThread({
  activity,
  groupId,
  userId,
  memberIds,
  canModerate,
  scroll,
  focused,
  focusCommentId,
}: {
  activity: GroupActivity;
  groupId: string;
  userId: string;
  memberIds: string[];
  canModerate: boolean;
  scroll: ActivityScroll;
  focused?: boolean;
  focusCommentId?: string;
}) {
  const theme = useTheme();
  const { react, addComment, updateComment, deleteComment, reactToComment } = useGroupActivityThreads(
    groupId,
    userId
  );
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [photos, setPhotos] = useState<CoverPhotoDraft[]>([]);
  const [files, setFiles] = useState<Array<{ id: string; name: string; asset: PickedFileAsset }>>([]);
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editParentId, setEditParentId] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ commentId?: string } | null>(null);
  const [detail, setDetail] = useState<ReactionDetail | null>(null);
  const [lightbox, setLightbox] = useState<ForumPostImageLightboxState>(null);
  const rootRef = useRef<any>(null);
  const scrollOnOpen = useRef(false);

  const reactions = activity.thread?.reactions ?? [];
  const rawComments = activity.thread?.comments;
  const comments = useMemo<ThreadComment[]>(
    () => (rawComments ?? []).map((c) => ({ ...c, parentCommentId: c.parentCommentId ?? null })),
    [rawComments]
  );

  const measureViewport = useCallback(() => {
    const node = scroll.scrollRef.current;
    const host = node?.measureInWindow ? node : node?.getNativeScrollRef?.();
    host?.measureInWindow?.((_x: number, y: number) => {
      scroll.scrollViewportYRef.current = y;
    });
  }, [scroll]);

  const scrollHere = useCallback(() => {
    measureViewport();
    // Leave room above the controls so the activity text stays visible.
    const scrollViewportYRef = { current: 0 };
    setTimeout(() => {
      scrollViewportYRef.current = scroll.scrollViewportYRef.current + 48;
      scrollNodeToTopOfViewport({ ...scroll, scrollViewportYRef, targetRef: rootRef });
    }, 250);
  }, [measureViewport, scroll]);

  useEffect(() => {
    if (!focused) return;
    measureViewport();
    if (focusCommentId) setExpanded(true);
    else scrollHere();
  }, [focused, focusCommentId, measureViewport, scrollHere]);

  const toggleReaction = (emoji: string, commentId?: string) => {
    const onError = (err: unknown) => showError("Couldn't update reaction", err);
    if (commentId) reactToComment.mutate({ activity, commentId, emoji }, { onError });
    else react.mutate({ activity, emoji }, { onError });
  };

  const cancelEdit = () => {
    setEditId(null);
    setEditText('');
    setEditParentId(null);
  };

  const submit = async (members: MentionMemberRow[]) => {
    if (busy || (!draft.trim() && !photos.length && !files.length)) return;
    if ((photos.length || files.length) && !(await ensureGroupCanUpload(userId, groupId))) return;
    setBusy(true);
    try {
      const urls = await uploadCoverPhotoDrafts(userId, photos, { groupId });
      const chunks = [draft.trim(), urls.map((u) => `![](${u})`).join('\n')];
      for (const f of files) {
        const url = uploadUrlToDownloadUrl(await uploadPickedFileAsset(userId, f.asset, { groupId }));
        chunks.push(`[${(f.name || 'Attachment').replace(/\]/g, '')}](${url})`);
      }
      const body = chunks.filter(Boolean).join('\n\n');
      if (!body) return;
      const mentionedUserIds = computeMentionUserIdsForPost(draft, members, userId);
      await addComment.mutateAsync({
        activity,
        input: {
          id: newId('comment'),
          userId,
          body,
          parentCommentId: replyTo ?? undefined,
          ...(mentionedUserIds.length ? { mentionedUserIds } : {}),
        },
      });
      photos.forEach(revokeCoverPhotoDraftPreview);
      setDraft('');
      setPhotos([]);
      setFiles([]);
      setReplyTo(null);
    } catch (err) {
      showError("Couldn't post comment", err);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (members: MentionMemberRow[]) => {
    if (!editId) return;
    const body = editText.trim();
    if (!body) {
      Toast.show({ type: 'error', text1: 'Comment cannot be empty' });
      return;
    }
    try {
      const mentionedUserIds = computeMentionUserIdsForPost(body, members, userId);
      await updateComment.mutateAsync({
        activity,
        commentId: editId,
        input: { body, parentCommentId: editParentId, ...(mentionedUserIds.length ? { mentionedUserIds } : {}) },
      });
      cancelEdit();
    } catch (err) {
      showError("Couldn't update comment", err);
    }
  };

  const removeComment = (commentId: string) =>
    confirmDestructive('Delete comment?', 'Delete this comment?', () => {
      if (replyTo === commentId) setReplyTo(null);
      if (editId === commentId) cancelEdit();
      deleteComment.mutate(
        { activity, commentId },
        { onError: (err) => showError("Couldn't delete comment", err) }
      );
    });

  const addPicked = (picked: Array<{ previewUri: string; pending: any }>) =>
    setPhotos((prev) => [...prev, ...picked.map((p) => ({ kind: 'pending' as const, ...p }))]);

  const markdownStyles = useMemo(() => {
    const body = { color: Colors.text, fontFamily: Fonts.regular, fontSize: 14, lineHeight: 21 };
    const heading = { fontFamily: Fonts.semiBold, marginTop: 0, marginBottom: 4, color: Colors.text };
    const flat = { marginTop: 0, marginBottom: 0 };
    return {
      body,
      paragraph: { ...body, ...flat },
      strong: { fontFamily: Fonts.semiBold },
      em: { fontStyle: 'italic' as const },
      link: { color: Colors.accent, textDecorationLine: 'underline' as const },
      heading1: { ...heading, fontSize: 24, lineHeight: 30 },
      heading2: { ...heading, fontSize: 20, lineHeight: 26 },
      heading3: { ...heading, fontSize: 17, lineHeight: 23 },
      bullet_list: flat,
      ordered_list: flat,
      list_item: flat,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  return (
    <View ref={rootRef} collapsable={false}>
      {reactions.length > 0 ? (
        <View style={styles.actions}>
          {reactions.map((r) => {
            const mine = r.userIds.includes(userId);
            return (
              <TouchableOpacity
                key={r.emoji}
                style={[styles.chip, mine && styles.chipMine]}
                onPress={() => toggleReaction(r.emoji)}
                onLongPress={() => setDetail({ emoji: r.emoji, userIds: r.userIds })}
                accessibilityRole="button"
                accessibilityLabel={`${r.emoji} ${r.count}`}
                accessibilityState={{ selected: mine }}
              >
                <Text style={styles.chipLabel}>
                  {r.emoji} {r.count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
      <View style={styles.actions}>
        <ReactionQuickPicker
          onReact={(emoji) => toggleReaction(emoji)}
          onViewAll={() => setPicker({})}
          disabled={react.isPending}
        >
          <TouchableOpacity style={styles.chip} accessibilityRole="button" accessibilityLabel="Add reaction">
            <Ionicons name="happy-outline" size={15} color={Colors.textSub} />
          </TouchableOpacity>
        </ReactionQuickPicker>
        <TouchableOpacity
          style={styles.chip}
          onPress={() => {
            scrollOnOpen.current = !expanded;
            if (!expanded) measureViewport();
            setExpanded(!expanded);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Comments (${comments.length})`}
          accessibilityState={{ expanded }}
        >
          <Ionicons name="chatbubble-outline" size={14} color={Colors.textSub} />
          <Text style={styles.actionLabel}>
            {comments.length ? `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}` : 'Comment'}
          </Text>
        </TouchableOpacity>
      </View>

      {expanded ? (
        <View
          onLayout={() => {
            if (!scrollOnOpen.current) return;
            scrollOnOpen.current = false;
            scrollHere();
          }}
        >
          <WithMembers groupId={groupId} memberIds={memberIds}>
            {({ usersById, members, mentionMembers, nameOf }) => (
              <ThreadedCommentsSection
                comments={comments}
                mentionMembers={mentionMembers}
                focusCommentId={focused ? focusCommentId : undefined}
                ancestorTopPx={0}
                {...scroll}
                currentUserId={userId}
                canModerateComments={canModerate}
                getUserDisplayName={nameOf}
                formatCommentTime={formatCreatedAtLabel}
                draftText={draft}
                onDraftTextChange={setDraft}
                draftPhotoUrls={photos.map(coverPhotoDraftDisplayUri)}
                onDraftPhotoUrlsChange={(urls) =>
                  setPhotos((prev) => prev.filter((p) => urls.includes(coverPhotoDraftDisplayUri(p))))
                }
                onRemoveDraftPhotoAtIndex={(index) => {
                  if (photos[index]) revokeCoverPhotoDraftPreview(photos[index]);
                  setPhotos((prev) => prev.filter((_, i) => i !== index));
                }}
                draftPendingFiles={files.map(({ id, name }) => ({ id, name }))}
                onRemoveDraftPendingFile={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
                onUploadDraftPhoto={async () => {
                  const picked = await pickDeferredCoverPhotoNative({ userId, groupId });
                  if (picked?.length) addPicked(picked);
                }}
                onTakeDraftPhoto={async () => {
                  const picked = await pickDeferredCoverPhotoFromCamera({ userId, groupId });
                  if (picked) addPicked([picked]);
                }}
                onAddDraftPhotoByUrl={(url) => setPhotos((prev) => [...prev, { kind: 'remote', url: url.trim() }])}
                onAttachDraftFile={async () => {
                  try {
                    const assets = await pickFilesFromDevice({ userId, groupId });
                    setFiles((prev) => [
                      ...prev,
                      ...assets.map((asset) => ({ id: newId('comment-file'), name: asset.fileName, asset })),
                    ]);
                  } catch (err) {
                    showError("Couldn't attach file", err);
                  }
                }}
                draftPhotoBusy={busy}
                onOpenDraftPhoto={({ urls, index }) => setLightbox({ urls, index })}
                replyTargetId={replyTo}
                onReplyTargetChange={setReplyTo}
                onSubmitDraft={() => void submit(members)}
                commentEdit={editId ? { commentId: editId } : null}
                commentEditText={editText}
                onCommentEditTextChange={setEditText}
                commentEditParentId={editParentId}
                onCommentEditParentIdChange={setEditParentId}
                onCancelEdit={cancelEdit}
                onSaveEdit={() => void saveEdit(members)}
                saveEditBusy={updateComment.isPending}
                onToggleReaction={(commentId, emoji) => toggleReaction(emoji, commentId)}
                onReactionChipLongPress={setDetail}
                onOpenFullReactionPicker={(commentId) => setPicker({ commentId })}
                onBeginEdit={(commentId) => {
                  const c = comments.find((x) => x.id === commentId);
                  if (!c) return;
                  setEditId(c.id);
                  setEditText(c.body);
                  setEditParentId(c.parentCommentId ?? null);
                  setReplyTo(null);
                }}
                confirmDeleteComment={removeComment}
                containerStyle={styles.comments}
                renderAvatar={(uid, name) => (
                  <UserAvatar
                    seed={name}
                    backgroundColor={[usersById.get(uid)?.avatarSeed ?? '']}
                    thumbnail={usersById.get(uid)?.thumbnail}
                    size={18}
                  />
                )}
                renderCommentBody={(c) => (
                  <ForumPostMarkdownBody
                    markdownBody={c.body || ''}
                    markdownStyles={markdownStyles}
                    posterDisplayName={nameOf(c.userId)}
                    ownerAvatarSeed={usersById.get(c.userId)?.avatarSeed ?? null}
                    ownerThumbnail={usersById.get(c.userId)?.thumbnail ?? null}
                    setImageLightbox={setLightbox}
                  />
                )}
              />
            )}
          </WithMembers>
        </View>
      ) : null}

      {picker ? (
        <FullReactionPickerModal
          visible
          onClose={() => setPicker(null)}
          onPick={(emoji) => {
            toggleReaction(emoji, picker.commentId);
            setPicker(null);
          }}
        />
      ) : null}

      {detail ? (
        <Modal
          {...edgeToEdgeModalProps}
          visible
          transparent
          animationType="fade"
          presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
          onRequestClose={() => setDetail(null)}
          statusBarTranslucent
        >
          <View style={styles.modalRoot}>
            <Pressable
              style={[StyleSheet.absoluteFill, { backgroundColor: Colors.overlay }]}
              onPress={() => setDetail(null)}
              accessibilityRole="button"
              accessibilityLabel="Close reaction details"
            />
            <View style={styles.detailCard}>
              <Text style={styles.detailTitle}>
                {detail.emoji} Reactions ({detail.userIds.length})
              </Text>
              <ScrollView>
                <WithMembers groupId={groupId} memberIds={memberIds}>
                  {({ usersById, nameOf }) =>
                    detail.userIds.map((uid) => (
                      <View key={uid} style={styles.detailRow}>
                        <UserAvatar
                          seed={nameOf(uid)}
                          backgroundColor={[usersById.get(uid)?.avatarSeed ?? '']}
                          thumbnail={usersById.get(uid)?.thumbnail}
                          size={28}
                        />
                        <Text style={styles.detailName}>{uid === userId ? `${nameOf(uid)} (you)` : nameOf(uid)}</Text>
                      </View>
                    ))
                  }
                </WithMembers>
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}

      {lightbox ? (
        <ImageLightboxModal
          groupId={groupId}
          visible
          urls={lightbox.urls}
          names={lightbox.alts}
          index={lightbox.index}
          onChangeIndex={(index) => setLightbox((prev) => prev && { ...prev, index })}
          onClose={() => setLightbox(null)}
          title={lightbox.ownerName}
        />
      ) : null}
    </View>
  );
}

/** Loads users only once a thread or reaction list is open. */
function WithMembers({
  groupId,
  memberIds,
  children,
}: {
  groupId: string;
  memberIds: string[];
  children: (ctx: {
    usersById: Map<string, User>;
    members: MentionMemberRow[];
    mentionMembers: Array<Pick<User, 'id' | 'displayName' | 'name'>>;
    nameOf: (id: string) => string;
  }) => ReactNode;
}) {
  const { data: users } = useGroupUsers(groupId);
  const ctx = useMemo(() => {
    const usersById = new Map((users ?? []).map((u) => [u.id, u]));
    const members = memberIds.map((id) => ({
      userId: id,
      displayName: displayName(usersById.get(id)),
      name: usersById.get(id)?.name || '',
    }));
    return {
      usersById,
      members,
      mentionMembers: members.map((m) => ({ id: m.userId, displayName: m.displayName, name: m.name })),
      nameOf: (id: string) => displayName(usersById.get(id)),
    };
  }, [users, memberIds]);
  return <>{children(ctx)}</>;
}

const styles = createThemedStyles(() => ({
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
    paddingHorizontal: 9,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  chipMine: { borderWidth: 1, borderColor: Colors.accent },
  chipLabel: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSub },
  actionLabel: { fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSub },
  comments: {
    marginTop: 8,
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
  },
  modalRoot: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  detailCard: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '60%',
    borderRadius: Radius.xl,
    backgroundColor: Colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: 14,
    ...Shadows.md,
  },
  detailTitle: { fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.text, marginBottom: 10, textAlign: 'center' },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  detailName: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.text },
}));
