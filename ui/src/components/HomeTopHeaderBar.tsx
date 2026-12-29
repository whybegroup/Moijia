import type { ReactNode } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Layout } from '../constants/theme';
import type { ChromeHeaderTheme } from './chromeHeaderTypes';
import { createThemedStyles } from '../constants/createThemedStyles';

export function HomeSearchButton({ onPress }: { onPress?: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.iconBtn}
      accessibilityRole="button"
      accessibilityLabel="Search"
    >
      <Ionicons name="search-outline" size={16} color={Colors.text} />
    </TouchableOpacity>
  );
}

export function HomeTopHeaderBar({
  title,
  icon,
  headerTheme,
  trailing,
}: {
  title: string;
  icon: ReactNode;
  headerTheme?: ChromeHeaderTheme | null;
  trailing: ReactNode;
}) {
  return (
    <View
      collapsable={false}
      style={[
        styles.header,
        {
          backgroundColor: headerTheme?.backgroundColor ?? Colors.surface,
          borderBottomColor: headerTheme?.borderBottomColor ?? Colors.border,
        },
      ]}
    >
      <View style={styles.headerTitleRow}>
        {icon}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={styles.headerActions}>{trailing}</View>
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
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  title: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
