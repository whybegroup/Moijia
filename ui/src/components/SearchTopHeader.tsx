import type { ReactNode } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Layout } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';

export function SearchTopHeader({
  onBack,
  trailing,
}: {
  onBack: () => void;
  trailing?: ReactNode;
}) {
  return (
    <View collapsable={false} style={styles.header}>
      <TouchableOpacity
        onPress={onBack}
        style={styles.backBtn}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <Ionicons name="chevron-back" size={16} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.title}>Search</Text>
      <View style={styles.trailing}>{trailing}</View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: Layout.tabHeaderMinHeight,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
  },
  trailing: {
    minWidth: 34,
    alignItems: 'flex-end',
  },
}));
