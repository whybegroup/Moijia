import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import Toast from 'react-native-toast-message';
import { Colors, Fonts, Radius, Shadows } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { openLocationInGoogleMaps, openLocationInMaps } from '../utils/openLocationMaps';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';

type Props = {
  visible: boolean;
  query: string;
  onClose: () => void;
};

export function LocationActionsSheet({ visible, query, onClose }: Props) {
  const value = query.trim();

  const run = (action: () => Promise<void>) => {
    onClose();
    void action().catch(() => {
      Toast.show({ type: 'error', text1: 'Could not open maps' });
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      {...edgeToEdgeModalProps}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={styles.card}>
          <Text style={styles.title} numberOfLines={2}>
            {value || 'Location'}
          </Text>
          <TouchableOpacity
            style={styles.row}
            onPress={() => run(() => openLocationInMaps(value))}
            accessibilityRole="button"
            accessibilityLabel="Open in maps"
          >
            <Ionicons name="map-outline" size={20} color={Colors.text} />
            <Text style={styles.label}>Open in maps</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.row}
            onPress={() => run(() => openLocationInGoogleMaps(value))}
            accessibilityRole="button"
            accessibilityLabel="Open in Google Maps"
          >
            <Ionicons name="navigate-outline" size={20} color={Colors.text} />
            <Text style={styles.label}>Open in Google Maps</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.row}
            onPress={() => {
              onClose();
              void Clipboard.setStringAsync(value)
                .then(() => Toast.show({ type: 'success', text1: 'Address copied' }))
                .catch(() => Toast.show({ type: 'error', text1: 'Could not copy address' }));
            }}
            accessibilityRole="button"
            accessibilityLabel="Copy address"
          >
            <Ionicons name="copy-outline" size={20} color={Colors.text} />
            <Text style={styles.label}>Copy address</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.row, styles.rowLast]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Ionicons name="close-outline" size={20} color={Colors.notGoing} />
            <Text style={styles.cancelLabel}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = createThemedStyles(() => ({
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shadows.lg,
  },
  title: {
    fontSize: 15,
    fontFamily: Fonts.medium,
    color: Colors.textSub,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  rowLast: { borderBottomWidth: 0 },
  label: { fontSize: 15, fontFamily: Fonts.medium, color: Colors.text, flex: 1 },
  cancelLabel: { fontSize: 15, fontFamily: Fonts.medium, color: Colors.notGoing, flex: 1 },
}));
