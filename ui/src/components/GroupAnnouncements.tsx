import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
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

type Target =
  | { kind: 'create' }
  | { kind: 'replace'; id: string }
  | { kind: 'update'; id: string; entryId: string };

type Editing = { target: Target; original: string; draft: string };

export function GroupAnnouncements({
  group,
  userId,
  canEdit,
}: {
  group: GroupScoped;
  userId: string;
  canEdit: boolean;
}) {
  const announcements = groupAnnouncements(group);
  const mutation = useGroupAnnouncementMutation(group.id, userId);
  const [editing, setEditing] = useState<Editing | null>(null);
  const busy = mutation.isPending;

  if (!canEdit && announcements.length === 0) return null;

  const active = canEdit ? editing : null;
  const target = active?.target;

  const startEditing = (next: Target, original = '') => {
    if (busy) return;
    const open = () => setEditing({ target: next, original, draft: original });
    if (active && active.draft.trim() !== active.original) {
      confirmDestructive('Discard changes?', 'Discard your changes?', open, 'Discard');
      return;
    }
    open();
  };

  const run = async (change: Parameters<typeof mutation.mutateAsync>[0], message: string) => {
    try {
      await mutation.mutateAsync(change);
      if (change.kind !== 'delete') setEditing(null);
      else setEditing((cur) => (cur && cur.target.kind !== 'create' && cur.target.id === change.id ? null : cur));
      Toast.show({ type: 'success', text1: message });
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: change.kind === 'delete' ? 'Could not delete announcement' : 'Could not save announcement',
        text2: apiErrorMessage(e),
      });
    }
  };

  const renderEditor = ({ target: t, original, draft }: Editing) => {
    const body = draft.trim();
    const canSave = !!body && body !== original && !busy;
    return (
      <View style={styles.editor}>
        <TextInput
          value={draft}
          onChangeText={(text) => setEditing((cur) => (cur ? { ...cur, draft: text } : cur))}
          placeholder={t.kind === 'replace' ? 'New text for this announcement ...' : 'Announcement for all members ...'}
          placeholderTextColor={Colors.textMuted}
          accessibilityLabel="Announcement text"
          style={styles.input}
          multiline
          scrollEnabled={Platform.OS === 'web'}
          textAlignVertical="top"
          underlineColorAndroid="transparent"
          editable={!busy}
          autoFocus
        />
        <View style={styles.actions}>
          <TouchableOpacity
            onPress={() => setEditing(null)}
            disabled={busy}
            style={styles.action}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={[styles.actionText, { color: Colors.textSub }]}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() =>
              void run({ ...t, body }, t.kind === 'create' ? 'Announcement added' : 'Announcement updated')
            }
            disabled={!canSave}
            style={[styles.action, styles.saveBtn, !canSave && !busy && { opacity: 0.4 }]}
            accessibilityRole="button"
            accessibilityLabel="Save announcement"
            accessibilityState={{ disabled: !canSave }}
          >
            {busy ? (
              <ActivityIndicator size="small" color={Colors.accentFg} />
            ) : (
              <Text style={[styles.actionText, { color: Colors.accentFg }]}>Save</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEntry = (thread: GroupAnnouncement, entry: GroupAnnouncementEntry, previous: boolean) => {
    if (active && target?.kind === 'update' && target.entryId === entry.id) {
      return <View key={entry.id}>{renderEditor(active)}</View>;
    }
    const when = entry.createdAt ? formatCreatedAtLabel(entry.createdAt) : '';
    const content = (
      <>
        <Text style={previous ? styles.previousBody : styles.body} selectable={!canEdit}>
          {entry.body}
        </Text>
        {when ? (
          <Text style={styles.meta}>
            {when}
            {isContentEdited(entry.createdAt, entry.updatedAt) ? ' · Edited' : ''}
          </Text>
        ) : null}
      </>
    );
    return canEdit ? (
      <TouchableOpacity
        key={entry.id}
        onPress={() => startEditing({ kind: 'update', id: thread.id, entryId: entry.id }, entry.body.trim())}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={`Edit announcement: ${entry.body}`}
      >
        {content}
      </TouchableOpacity>
    ) : (
      <View key={entry.id}>{content}</View>
    );
  };

  return (
    <View style={styles.section}>
      {canEdit ? (
        active && target?.kind === 'create' ? (
          <View style={[styles.card, styles.newCard]}>{renderEditor(active)}</View>
        ) : (
          <TouchableOpacity
            style={[styles.card, styles.addBtn]}
            onPress={() => startEditing({ kind: 'create' })}
            activeOpacity={0.65}
            accessibilityRole="button"
            accessibilityLabel="Add announcement"
          >
            <Ionicons name="add" size={20} color={Colors.textSub} style={styles.addIcon} />
            <Text style={styles.addText}>Add announcement</Text>
          </TouchableOpacity>
        )
      ) : null}
      {announcements.map((thread) => {
        const [current, ...previous] = thread.entries;
        const replacing = !!active && target?.kind === 'replace' && target.id === thread.id;
        return (
          <View key={thread.id} style={[styles.card, styles.thread]}>
            <Ionicons name="megaphone-outline" size={18} color={Colors.maybe} style={styles.icon} />
            <View style={styles.content}>
              {replacing && active ? renderEditor(active) : renderEntry(thread, current, false)}
              {canEdit && !replacing ? (
                <TouchableOpacity
                  onPress={() => startEditing({ kind: 'replace', id: thread.id })}
                  style={styles.replaceBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel="Replace announcement text"
                >
                  <Ionicons name="create-outline" size={14} color={Colors.textSub} />
                  <Text style={styles.replaceText}>Write new text</Text>
                </TouchableOpacity>
              ) : null}
              {(replacing ? thread.entries : previous).map((entry) => (
                <View key={entry.id} style={styles.previous}>
                  {renderEntry(thread, entry, true)}
                </View>
              ))}
            </View>
            {canEdit ? (
              <TouchableOpacity
                onPress={() =>
                  confirmDestructive(
                    'Delete announcement?',
                    previous.length
                      ? 'This announcement and its previous text will be removed for all members.'
                      : 'This announcement will be removed for all members.',
                    () => void run({ kind: 'delete', id: thread.id }, 'Announcement removed')
                  )
                }
                disabled={busy}
                style={styles.deleteBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Delete announcement"
              >
                <Ionicons name="close" size={18} color={Colors.textSub} />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  section: { marginHorizontal: 20, marginTop: 10, marginBottom: 2, gap: 8 },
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
  thread: { backgroundColor: Colors.maybeBg, borderColor: Colors.maybeBorder },
  addBtn: { alignItems: 'center' },
  addIcon: { marginRight: 8 },
  addText: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.textSub, lineHeight: 20 },
  icon: { marginRight: 10, marginTop: 1, flexShrink: 0 },
  content: { flex: 1, minWidth: 0 },
  body: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.maybe, lineHeight: 20 },
  previous: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.maybeBorder,
  },
  previousBody: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textSub, lineHeight: 19 },
  meta: { marginTop: 4, fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  replaceBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 8 },
  replaceText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
  deleteBtn: { marginLeft: 10, marginTop: 1, flexShrink: 0 },
  newCard: { flexDirection: 'column', alignItems: 'stretch' },
  editor: { gap: 10 },
  input: {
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
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : null),
  },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  action: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: Radius.lg, alignItems: 'center' },
  saveBtn: { backgroundColor: Colors.accent, minWidth: 64 },
  actionText: { fontSize: 14, fontFamily: Fonts.semiBold },
}));
