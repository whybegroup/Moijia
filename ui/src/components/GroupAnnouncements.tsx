import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import type { GroupAnnouncement, GroupAnnouncementEntry, GroupScoped } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useGroupAnnouncementMutation } from '../hooks/api';
import { apiErrorMessage } from '../utils/apiErrors';
import { confirmDestructive } from '../utils/confirmDestructive';
import { groupAnnouncements } from '../utils/groupAnnouncements';
import { formatCreatedAtLabel, isContentEdited } from '../utils/helpers';
import { AppToastMount } from './AppToastMount';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { KeyboardFormRoot } from './KeyboardSafeScrollView';

type Change = Parameters<ReturnType<typeof useGroupAnnouncementMutation>['mutateAsync']>[0];
type Run = (change: Change, message: string | null, failMessage?: string) => Promise<GroupAnnouncement[] | null>;

function metaLabel(entry: GroupAnnouncementEntry): string {
  if (!entry.createdAt) return '';
  return formatCreatedAtLabel(entry.createdAt) + (isContentEdited(entry.createdAt, entry.updatedAt) ? ' · Edited' : '');
}

function SaveButton({ disabled, busy, onPress }: { disabled: boolean; busy: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      style={[styles.action, styles.saveBtn, disabled && !busy && { opacity: 0.4 }]}
      accessibilityRole="button"
      accessibilityLabel="Save announcement"
      accessibilityState={{ disabled: disabled || busy }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={Colors.accentFg} />
      ) : (
        <Text style={[styles.actionText, { color: Colors.accentFg }]}>Save</Text>
      )}
    </TouchableOpacity>
  );
}

function AnnouncementEditor({
  groupName,
  thread,
  busy,
  canEdit,
  run,
  onClose,
}: {
  groupName: string;
  thread: GroupAnnouncement | null;
  busy: boolean;
  canEdit: boolean;
  run: Run;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [edit, setEdit] = useState<{ entryId: string; original: string; draft: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const followEnd = useRef(true);
  const entries = thread ? [...thread.entries].reverse() : [];
  const currentId = thread?.entries[0]?.id;
  const editDirty = !!edit && edit.draft.trim() !== edit.original;

  const guard = (dirty: boolean, action: () => void) => {
    if (busy) return;
    if (dirty) confirmDestructive('Discard changes?', 'Discard your changes?', action, 'Discard');
    else action();
  };
  const close = () => (canEdit ? guard(!!draft.trim() || editDirty, onClose) : onClose());

  const submit = async () => {
    const body = draft.trim();
    followEnd.current = true;
    if (thread) {
      if (await run({ kind: 'replace', id: thread.id, body }, 'Announcement updated')) setDraft('');
      return;
    }
    if (!(await run({ kind: 'create', body }, null))) return;
    onClose();
    // Wait for the modal's toast host to unmount so the page shows this toast.
    setTimeout(() => Toast.show({ type: 'success', text1: 'Announcement added' }), 300);
  };

  const saveEdit = async () => {
    if (!thread || !edit) return;
    followEnd.current = false;
    const change: Change = { kind: 'update', id: thread.id, entryId: edit.entryId, body: edit.draft.trim() };
    if (await run(change, 'Announcement updated')) setEdit(null);
  };

  const deleteEntry = (t: GroupAnnouncement, entry: GroupAnnouncementEntry) => {
    const change: Change = { kind: 'deleteEntry', id: t.id, entryId: entry.id };
    const fail = 'Could not delete text';
    followEnd.current = false;
    if (t.entries.length === 1) {
      confirmDestructive('Delete announcement?', 'This is the only text, so the announcement will be removed.', () =>
        void run(change, 'Announcement removed', fail).then((result) => result && onClose())
      );
      return;
    }
    const message =
      entry.id === currentId
        ? 'This text will be deleted and the latest older text will become current.'
        : 'This old announcement text will be deleted.';
    confirmDestructive('Delete text?', message, () => void run(change, 'Text deleted', fail));
  };

  return (
    <Modal {...edgeToEdgeModalProps} visible animationType="slide" onRequestClose={close}>
      {/* Modal has its own window; provider keeps top inset reliable. */}
      <SafeAreaProvider>
        <SafeAreaView style={styles.modalRoot} edges={['top', 'left', 'right', 'bottom']}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
              {`Announcement @ ${groupName}`}
            </Text>
            <TouchableOpacity
              onPress={close}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close announcement"
            >
              <Ionicons name="close" size={26} color={Colors.textSub} />
            </TouchableOpacity>
          </View>
          <KeyboardFormRoot>
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.history}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => {
                if (!followEnd.current) return;
                followEnd.current = false;
                scrollRef.current?.scrollToEnd({ animated: false });
              }}
            >
              {entries.map((entry) => {
                const current = entry.id === currentId;
                if (edit?.entryId === entry.id) {
                  const body = edit.draft.trim();
                  return (
                    <View key={entry.id} style={[styles.card, styles.editCard]}>
                      <TextInput
                        value={edit.draft}
                        onChangeText={(text) => setEdit((cur) => (cur ? { ...cur, draft: text } : cur))}
                        accessibilityLabel="Edit announcement text"
                        style={styles.editInput}
                        multiline
                        scrollEnabled={Platform.OS === 'web'}
                        textAlignVertical="top"
                        underlineColorAndroid="transparent"
                        editable={!busy}
                        autoFocus
                      />
                      <View style={styles.actions}>
                        <TouchableOpacity
                          onPress={() => setEdit(null)}
                          disabled={busy}
                          style={styles.action}
                          accessibilityRole="button"
                          accessibilityLabel="Cancel"
                        >
                          <Text style={[styles.actionText, { color: Colors.textSub }]}>Cancel</Text>
                        </TouchableOpacity>
                        <SaveButton disabled={!body || !editDirty} busy={busy} onPress={() => void saveEdit()} />
                      </View>
                    </View>
                  );
                }
                const meta = [current ? 'Current' : '', metaLabel(entry)].filter(Boolean).join(' · ');
                const body = (
                  <View style={styles.content}>
                    <Text style={current ? styles.body : styles.previousBody}>{entry.body}</Text>
                    {meta ? <Text style={[styles.meta, current && styles.currentMeta]}>{meta}</Text> : null}
                  </View>
                );
                return (
                  <View key={entry.id} style={[styles.card, current && styles.current, styles.threadCard]}>
                    {canEdit ? (
                      <TouchableOpacity
                        style={styles.threadBody}
                        onPress={() =>
                          guard(editDirty, () => {
                            followEnd.current = false;
                            setEdit({ entryId: entry.id, original: entry.body.trim(), draft: entry.body });
                          })
                        }
                        activeOpacity={0.65}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit text: ${entry.body}`}
                      >
                        {body}
                        <Ionicons
                          name="pencil-outline"
                          size={15}
                          color={current ? Colors.announcementFg : Colors.textMuted}
                          style={styles.trailing}
                        />
                      </TouchableOpacity>
                    ) : (
                      <View style={[styles.threadBody, styles.threadBodyReadOnly]}>{body}</View>
                    )}
                    {canEdit && thread ? (
                      <TouchableOpacity
                        onPress={() => deleteEntry(thread, entry)}
                        disabled={busy}
                        style={styles.deleteBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete text: ${entry.body}`}
                      >
                        <Ionicons name="close" size={18} color={current ? Colors.announcementFg : Colors.textSub} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
            {edit || !canEdit ? null : (
              <View style={styles.composer}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={thread ? 'Write new text ...' : 'Announcement for all members ...'}
                  placeholderTextColor={Colors.textMuted}
                  accessibilityLabel="New announcement text"
                  style={styles.composerInput}
                  multiline
                  textAlignVertical="top"
                  underlineColorAndroid="transparent"
                  editable={!busy}
                  autoFocus={!thread}
                />
                <SaveButton disabled={!draft.trim()} busy={busy} onPress={() => void submit()} />
              </View>
            )}
          </KeyboardFormRoot>
        </SafeAreaView>
        <AppToastMount />
      </SafeAreaProvider>
    </Modal>
  );
}

export function GroupAnnouncements({
  group,
  userId,
  canEdit,
  onThreadLayout,
}: {
  group: GroupScoped;
  userId: string;
  canEdit: boolean;
  /** Reports each thread's offset within the parent scroll content. */
  onThreadLayout?: (id: string, y: number) => void;
}) {
  const layoutRef = useRef({ sectionY: 0, threads: {} as Record<string, number> });
  const reportLayout = () => {
    const { sectionY, threads } = layoutRef.current;
    for (const [id, y] of Object.entries(threads)) onThreadLayout?.(id, sectionY + y);
  };
  const announcements = groupAnnouncements(group);
  const mutation = useGroupAnnouncementMutation(group.id, userId);
  /** `null` when closed; `{ id: null }` while creating. */
  const [open, setOpen] = useState<{ id: string | null } | null>(null);
  const busy = mutation.isPending;

  if (!canEdit && announcements.length === 0) return null;

  const openThread = open?.id ? (announcements.find((a) => a.id === open.id) ?? null) : null;

  const run: Run = async (change, message, failMessage = 'Could not save announcement') => {
    try {
      const result = await mutation.mutateAsync(change);
      if (message) Toast.show({ type: 'success', text1: message });
      return result;
    } catch (e) {
      Toast.show({ type: 'error', text1: failMessage, text2: apiErrorMessage(e) });
      return null;
    }
  };

  return (
    <View
      style={styles.section}
      onLayout={(e) => {
        layoutRef.current.sectionY = e.nativeEvent.layout.y;
        reportLayout();
      }}
    >
      <Text style={styles.sectionLabel} accessibilityRole="header">
        Announcements
      </Text>
      {canEdit ? (
        <TouchableOpacity
          style={[styles.card, styles.addBtn]}
          onPress={() => setOpen({ id: null })}
          activeOpacity={0.65}
          accessibilityRole="button"
          accessibilityLabel="Add announcement"
        >
          <Ionicons name="add" size={20} color={Colors.textSub} style={styles.addIcon} />
          <Text style={styles.addText}>Add announcement</Text>
        </TouchableOpacity>
      ) : null}
      {announcements.map((thread) => {
        const current = thread.entries[0];
        const preview = current.body.replace(/\s+/g, ' ').trim();
        const onLayout = (e: LayoutChangeEvent) => {
          layoutRef.current.threads[thread.id] = e.nativeEvent.layout.y;
          reportLayout();
        };
        const content = (
          <>
            <Ionicons name="megaphone-outline" size={16} color={Colors.announcementFg} style={styles.icon} />
            <Text style={styles.preview} numberOfLines={1}>
              {preview}
            </Text>
          </>
        );
        return (
          <View key={thread.id} onLayout={onLayout} style={[styles.card, styles.current, styles.previewCard, styles.threadCard]}>
            <TouchableOpacity
              style={[styles.threadBody, !canEdit && styles.threadBodyReadOnly]}
              onPress={() => setOpen({ id: thread.id })}
              activeOpacity={0.65}
              accessibilityRole="button"
              accessibilityLabel={`${canEdit ? 'Edit' : 'View'} announcement: ${current.body}`}
            >
              {content}
            </TouchableOpacity>
            {canEdit ? (
              <TouchableOpacity
                onPress={() =>
                  confirmDestructive(
                    'Delete announcement?',
                    thread.entries.length > 1
                      ? 'This announcement and its previous text will be removed for all members.'
                      : 'This announcement will be removed for all members.',
                    () =>
                      void run({ kind: 'delete', id: thread.id }, 'Announcement removed', 'Could not delete announcement')
                  )
                }
                disabled={busy}
                style={styles.deleteBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Delete announcement"
              >
                <Ionicons name="close" size={18} color={Colors.announcementFg} />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
      {open && (open.id === null || openThread) ? (
        <AnnouncementEditor
          groupName={group.name}
          thread={openThread}
          busy={busy}
          canEdit={canEdit}
          run={run}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : null;

const styles = createThemedStyles(() => ({
  section: { marginHorizontal: 20, marginTop: 12, gap: 8 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
  },
  current: { backgroundColor: Colors.announcementBg, borderWidth: 1, borderColor: Colors.announcementBorder },
  previewCard: { alignItems: 'center', paddingVertical: 10 },
  threadCard: { paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center' },
  threadBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingVertical: 10 },
  threadBodyReadOnly: { paddingRight: 14 },
  addBtn: { alignItems: 'center' },
  addIcon: { marginRight: 8 },
  addText: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.textSub, lineHeight: 20 },
  icon: { marginRight: 8, flexShrink: 0 },
  content: { flex: 1, minWidth: 0 },
  preview: { flex: 1, minWidth: 0, fontSize: 14, fontFamily: Fonts.bold, color: Colors.announcementFg, lineHeight: 20 },
  body: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.announcementFg, lineHeight: 20 },
  previousBody: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textSub, lineHeight: 20 },
  meta: { marginTop: 4, fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  currentMeta: { color: Colors.announcementFg, opacity: 0.8 },
  trailing: { marginLeft: 10, flexShrink: 0 },
  deleteBtn: { marginLeft: 8, marginRight: 12, flexShrink: 0, alignSelf: 'center', justifyContent: 'center' },
  modalRoot: { flex: 1, backgroundColor: Colors.bg, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
    flexShrink: 0,
  },
  title: { flex: 1, marginRight: 8, fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  history: { padding: 20, gap: 10 },
  editCard: { flexDirection: 'column', alignItems: 'stretch', borderWidth: 1, gap: 10 },
  editInput: {
    width: '100%',
    minHeight: 84,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: Colors.text,
    lineHeight: 21,
    textAlignVertical: 'top',
    ...webNoOutline,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  composerInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    maxHeight: 160,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.bg,
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: Colors.text,
    lineHeight: 21,
    ...webNoOutline,
  },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  action: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: Radius.lg, alignItems: 'center' },
  saveBtn: { backgroundColor: Colors.accent, minWidth: 64 },
  actionText: { fontSize: 14, fontFamily: Fonts.semiBold },
}));
