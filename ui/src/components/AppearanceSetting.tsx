import { Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTheme, type ThemePreference } from '../contexts/ThemeContext';

const OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function AppearanceSetting() {
  const { preference, setPreference } = useTheme();

  return (
    <View style={styles.block}>
      <Text style={styles.label}>Appearance</Text>
      <View style={styles.row}>
        {OPTIONS.map((opt) => {
          const active = preference === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              onPress={() => setPreference(opt.id)}
              style={[styles.chip, active && styles.chipActive]}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${opt.label} appearance`}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  block: {
    padding: 14,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  label: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    opacity: 0.65,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    alignItems: 'center',
  },
  chipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent,
  },
  chipText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: Colors.textSub,
  },
  chipTextActive: {
    color: Colors.accentFg,
    fontFamily: Fonts.semiBold,
  },
}));
