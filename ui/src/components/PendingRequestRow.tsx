import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import type { PendingMembershipRequest } from '@moijia/client';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { apiErrorMessage } from '../utils/apiErrors';
import { UserAvatar } from './UserAvatar';

export function PendingRequestRow({
  request,
  style,
  onApprove,
  onDecline,
  onSaveNote,
}: {
  request: PendingMembershipRequest;
  style?: StyleProp<ViewStyle>;
  onApprove: () => void;
  onDecline: () => void;
  onSaveNote: (note: string) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const name = request.displayName || request.name;
  const note = request.requestNote ?? '';

  const save = async (next: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await onSaveNote(next.trim());
      setDraft(null);
    } catch (err) {
      Toast.show({ type: 'error', text1: "Couldn't save note", text2: apiErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.row, style]}>
      <View style={styles.header}>
        <UserAvatar seed={name} backgroundColor={[request.avatarSeed ?? '']} thumbnail={request.thumbnail} size={38} />
        <Text style={styles.name}>{name}</Text>
      </View>

      {draft !== null ? (
        <View style={styles.editor}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={`Write a note to ${name}`}
            placeholderTextColor={Colors.textMuted}
            accessibilityLabel={`Note to ${name}`}
            multiline
            autoFocus
            maxLength={500}
          />
          <Text style={styles.hint}>{name} will be notified and can see this note.</Text>
          <View style={styles.actions}>
            <TouchableOpacity
              onPress={() => void save(draft)}
              disabled={saving || !draft.trim()}
              style={[styles.btn, styles.sendBtn, (saving || !draft.trim()) && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.sendText}>{saving ? 'Sending…' : 'Send note'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setDraft(null)} style={[styles.btn, styles.outlineBtn]} accessibilityRole="button">
              <Text style={styles.outlineText}>Cancel</Text>
            </TouchableOpacity>
            {note ? (
              <TouchableOpacity
                onPress={() => void save('')}
                disabled={saving}
                style={[styles.btn, styles.outlineBtn]}
                accessibilityRole="button"
              >
                <Text style={styles.outlineText}>Remove</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : (
        <>
          {note ? (
            <TouchableOpacity
              style={styles.note}
              onPress={() => setDraft(note)}
              accessibilityRole="button"
              accessibilityLabel={`Edit note: ${note}`}
            >
              <Text style={styles.noteText}>{note}</Text>
              <Ionicons name="pencil-outline" size={14} color={Colors.textSub} />
            </TouchableOpacity>
          ) : null}
          <View style={styles.actions}>
            <TouchableOpacity onPress={onApprove} style={[styles.btn, styles.approveBtn]} accessibilityRole="button">
              <Text style={styles.approveText}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDecline} style={[styles.btn, styles.outlineBtn]} accessibilityRole="button">
              <Text style={styles.outlineText}>Decline</Text>
            </TouchableOpacity>
            {!note ? (
              <TouchableOpacity onPress={() => setDraft('')} style={[styles.btn, styles.outlineBtn]} accessibilityRole="button">
                <Ionicons name="chatbubble-outline" size={12} color={Colors.textSub} />
                <Text style={styles.outlineText}>Add note</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

const styles = createThemedStyles(() => ({
  row: { gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontSize: 14, fontFamily: Fonts.medium, color: Colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  approveBtn: { backgroundColor: Colors.going },
  approveText: { fontSize: 12, fontFamily: Fonts.semiBold, color: '#fff' },
  outlineBtn: { borderColor: Colors.border },
  outlineText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
  sendBtn: { backgroundColor: Colors.text },
  sendText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.bg },
  disabled: { opacity: 0.5 },
  editor: { gap: 8 },
  input: {
    minHeight: 72,
    padding: 10,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.bg,
    color: Colors.text,
    fontSize: 14,
    fontFamily: Fonts.regular,
    textAlignVertical: 'top',
  },
  hint: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: Radius.lg,
    backgroundColor: Colors.bg,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, fontFamily: Fonts.regular, color: Colors.text },
}));
