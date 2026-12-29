import type { ReactNode } from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Layout } from '../constants/theme';
import { GroupsPeopleGlyph } from './TabScreenIcons';
import { NotificationBellButton } from './NotificationBellButton';
import type { ChromeHeaderTheme } from './chromeHeaderTypes';
import { createThemedStyles } from '../constants/createThemedStyles';

export type GroupsTopHeaderProps = {
  showNotifs: boolean;
  onToggleNotifs: () => void;
  unreadCount: number;
  /** Inserted after title actions, before the bell (e.g. draft Save/Reset on group detail). */
  trailingActions?: ReactNode;
  createAction?: ReactNode;
  headerTheme?: ChromeHeaderTheme | null;
  title?: string;
  onBack?: () => void;
};

export function GroupsTopHeader({
  showNotifs,
  onToggleNotifs,
  unreadCount,
  trailingActions,
  createAction,
  headerTheme,
  title = 'Groups',
  onBack,
}: GroupsTopHeaderProps) {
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
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={18} color={Colors.text} />
          </TouchableOpacity>
        ) : null}
        <GroupsPeopleGlyph size={22} color={Colors.text} />
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={styles.headerActions}>
        {trailingActions}
        {createAction}
        <NotificationBellButton
          showNotifs={showNotifs}
          onPress={onToggleNotifs}
          unreadCount={unreadCount}
        />
      </View>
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
  backBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
}));
