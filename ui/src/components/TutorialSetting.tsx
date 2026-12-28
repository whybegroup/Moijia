import { Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTutorial } from '../contexts/TutorialContext';

export function TutorialSetting() {
  const { replay } = useTutorial();

  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={styles.label}>Tutorial</Text>
        <TouchableOpacity
          onPress={replay}
          style={styles.actionBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Show tutorial"
        >
          <Text style={styles.actionText}>Show again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  block: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.textMuted,
    opacity: 0.65,
  },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: Colors.text,
  },
}));
