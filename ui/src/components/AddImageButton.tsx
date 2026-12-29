import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radius, Shadows } from '../constants/theme';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { createThemedStyles } from '../constants/createThemedStyles';

type AddImageButtonProps = {
  disabled?: boolean;
  busy?: boolean;
  iconOnly?: boolean;
  tile?: boolean;
  /** Dark pill for sitting on top of a photo. */
  overlay?: boolean;
  /** Still images only; drops video wording from the options. */
  photoOnly?: boolean;
  /** Adds a "Remove photo" entry to the options sheet. */
  onRemove?: () => void;
  label?: string;
  triggerIconName?: 'camera-outline' | 'image-outline';
  /** Title for the camera/library/link option sheet */
  optionsModalTitle?: string;
  /** Title for the URL entry modal */
  linkModalTitle?: string;
  onTakePhoto: () => Promise<void> | void;
  onChooseFromLibrary: () => Promise<void> | void;
  onInsertLink: (url: string) => Promise<void> | void;
  /** Return false to keep the options sheet closed (e.g. no group selected). */
  onBeforeOpen?: () => boolean;
};

export function AddImageButton({
  disabled = false,
  busy = false,
  iconOnly = false,
  tile = false,
  overlay = false,
  photoOnly = false,
  onRemove,
  label = 'Add photo',
  triggerIconName = 'camera-outline',
  optionsModalTitle = 'Add photo or video',
  linkModalTitle = 'Insert media link',
  onTakePhoto,
  onChooseFromLibrary,
  onInsertLink,
  onBeforeOpen,
}: AddImageButtonProps) {
  const [showOptions, setShowOptions] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isDisabled = disabled || busy;
  const overlayFill = { width: windowWidth, height: windowHeight };

  const closeAll = () => {
    setShowOptions(false);
    setShowLinkModal(false);
  };

  const openOptions = () => {
    if (onBeforeOpen && !onBeforeOpen()) return;
    setShowOptions(true);
  };

  return (
    <>
      <TouchableOpacity
        style={[
          overlay ? styles.overlayBtn : tile ? styles.tileBtn : iconOnly ? styles.iconBtn : styles.labelBtn,
          isDisabled && !(overlay && busy) && styles.disabled,
        ]}
        onPress={openOptions}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {overlay && busy ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Ionicons name={triggerIconName} size={tile ? 20 : 16} color={overlay ? '#fff' : Colors.textSub} />
        )}
        {tile ? <Text style={styles.tileLabel}>{label}</Text> : !iconOnly ? <Text style={overlay ? styles.overlayLabel : styles.label}>{label}</Text> : null}
      </TouchableOpacity>

      {showOptions ? (
        <Modal
          visible
          transparent
          animationType="fade"
          presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
          onRequestClose={closeAll}
          {...edgeToEdgeModalProps}
        >
          <Pressable style={[styles.overlayRoot, overlayFill]} onPress={closeAll}>
            <Pressable style={styles.card} onPress={() => {}}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>{optionsModalTitle}</Text>
                <TouchableOpacity
                  onPress={closeAll}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={20} color={Colors.textSub} />
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.optionBtn}
                onPress={async () => {
                  closeAll();
                  await onTakePhoto();
                }}
              >
                <Ionicons name="camera-outline" size={16} color={Colors.textSub} />
                <Text style={styles.optionText}>{photoOnly ? 'Take photo' : 'Take photo or video'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.optionBtn}
                onPress={async () => {
                  closeAll();
                  await onChooseFromLibrary();
                }}
              >
                <Ionicons name="folder-open-outline" size={16} color={Colors.textSub} />
                <Text style={styles.optionText}>Choose from library</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.optionBtn}
                onPress={() => {
                  setShowOptions(false);
                  setShowLinkModal(true);
                }}
              >
                <Ionicons name="link-outline" size={16} color={Colors.textSub} />
                <Text style={styles.optionText}>Insert link</Text>
              </TouchableOpacity>
              {onRemove ? (
                <TouchableOpacity
                  style={styles.optionBtn}
                  onPress={() => {
                    closeAll();
                    onRemove();
                  }}
                >
                  <Ionicons name="trash-outline" size={16} color={Colors.notGoing} />
                  <Text style={[styles.optionText, { color: Colors.notGoing }]}>Remove photo</Text>
                </TouchableOpacity>
              ) : null}
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

      {showLinkModal ? (
        <Modal
          visible
          transparent
          animationType="fade"
          presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
          onRequestClose={closeAll}
          {...edgeToEdgeModalProps}
        >
          <Pressable style={[styles.overlayRoot, overlayFill]} onPress={closeAll}>
            <Pressable style={styles.card} onPress={() => {}}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>{linkModalTitle}</Text>
                <TouchableOpacity
                  onPress={closeAll}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={20} color={Colors.textSub} />
                </TouchableOpacity>
              </View>
              <TextInput
                value={linkUrl}
                onChangeText={setLinkUrl}
                placeholder={photoOnly ? 'https://example.com/image.jpg' : 'https://example.com/image.gif or video.mp4'}
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <View style={styles.actions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={closeAll}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.applyBtn, !linkUrl.trim() && styles.disabled]}
                  onPress={async () => {
                    const url = linkUrl.trim();
                    if (!url) return;
                    closeAll();
                    setLinkUrl('');
                    await onInsertLink(url);
                  }}
                  disabled={!linkUrl.trim()}
                >
                  <Text style={styles.applyText}>Apply</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = createThemedStyles(() => ({
  disabled: { opacity: 0.45 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  overlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  overlayLabel: { fontSize: 13, color: '#fff', fontFamily: Fonts.semiBold },
  label: { fontSize: 12, color: Colors.textSub, fontFamily: Fonts.medium },
  tileBtn: {
    width: 80,
    height: 80,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileLabel: {
    fontSize: 11,
    color: Colors.textSub,
    fontFamily: Fonts.medium,
  },
  overlayRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    backgroundColor: Colors.overlay,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    flexGrow: 0,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    padding: 14,
    ...Shadows.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  title: { flex: 1, fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.text },
  closeBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    marginBottom: 8,
  },
  optionText: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.text },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.text,
    backgroundColor: Colors.bg,
    marginBottom: 8,
  },
  actions: { marginTop: 4, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  cancelText: { fontSize: 13, fontFamily: Fonts.medium, color: Colors.textSub },
  applyBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.md, backgroundColor: Colors.accent },
  applyText: { fontSize: 13, fontFamily: Fonts.semiBold, color: '#fff' },
}));
