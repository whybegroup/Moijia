import { useState } from 'react';
import { Alert, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { useSetGroupDisplayName } from '../hooks/api';
import { apiErrorMessage } from '../utils/apiErrors';

export function GroupDisplayNameSetting({
  groupId,
  userId,
  customName,
}: {
  groupId: string;
  userId: string;
  customName?: string;
}) {
  const { user } = useCurrentUserContext();
  const save = useSetGroupDisplayName(groupId, userId);
  const [draft, setDraft] = useState<string | null>(null);
  const defaultName = user?.displayName || user?.name || '';
  const current = customName || defaultName;

  const submit = async (value: string) => {
    if (save.isPending) return;
    const next = value.replace(/\s+/g, ' ').trim();
    try {
      await save.mutateAsync(!next || next === defaultName ? null : next);
      setDraft(null);
    } catch (err) {
      const msg = apiErrorMessage(err, 'Failed to update display name');
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Error', msg);
    }
  };

  const action = (label: string, onPress: () => void) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={save.isPending}
      style={[styles.btn, save.isPending && { opacity: 0.6 }]}
      activeOpacity={0.7}
      accessibilityRole="button"
    >
      <Text style={styles.btnText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <Text style={styles.sectionLabel}>Display name in this group</Text>
      <View style={styles.card}>
        {draft !== null ? (
          <View style={styles.edit}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={defaultName || 'Display name'}
              placeholderTextColor={Colors.textMuted}
              accessibilityLabel="Display name in this group"
              style={styles.input}
              autoCapitalize="words"
              autoCorrect={false}
              autoFocus
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={() => void submit(draft)}
            />
            <Text style={styles.hint}>Only applies in this group. Leave blank to use your profile name.</Text>
            <View style={styles.actions}>
              {action('Cancel', () => setDraft(null))}
              {action('Save', () => void submit(draft))}
            </View>
          </View>
        ) : (
          <View style={styles.row}>
            <View style={styles.text}>
              <Text style={styles.value} numberOfLines={1}>
                {current}
              </Text>
              <Text style={styles.hint}>{customName ? `Profile name: ${defaultName}` : 'Using your profile name'}</Text>
            </View>
            {customName ? action('Reset', () => void submit('')) : null}
            {action('Change', () => setDraft(current))}
          </View>
        )}
      </View>
    </>
  );
}

const styles = createThemedStyles(() => ({
  sectionLabel: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  card: { backgroundColor: Colors.surface, borderRadius: Radius['2xl'], overflow: 'hidden', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 16 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  value: { fontSize: 15, fontFamily: Fonts.medium, color: Colors.text },
  hint: { fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted, lineHeight: 17 },
  edit: { padding: 16, gap: 10 },
  input: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    fontSize: 15,
    color: Colors.text,
    fontFamily: Fonts.regular,
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  btn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  btnText: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.textSub },
}));
