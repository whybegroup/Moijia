import { StyleSheet } from 'react-native';
import { Colors, Layout } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';

/** Event modal, group modal, and `NavBar` — same bar + close geometry. */
export const modalTopBarStyles = createThemedStyles(() => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: Layout.modalTopBarHeight,
    paddingHorizontal: 20,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    position: 'relative',
  },
  closeButton: {
    width: 40,
    height: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
  },
  /** Toolbar icons (watch / edit / delete) — same vertical bounds as close. */
  trailingIconTap: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
