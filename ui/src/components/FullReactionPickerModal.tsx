import {
  Modal,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COMMENT_REACTION_EMOJIS } from '../constants/commentReactionEmojis';
import { WEB_APP_MAX_WIDTH } from '../constants/webAppMaxWidth';
import { Colors } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { ReactionEmojiGlyph } from './ReactionEmojiGlyph';
import { NavBar } from './ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
  disabled?: boolean;
};

export function FullReactionPickerModal({
  visible,
  onClose,
  onPick,
  disabled,
}: Props) {
  return (
    <Modal
      {...edgeToEdgeModalProps}
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.frame}>
        <SafeAreaView style={styles.page} edges={['top', 'left', 'right', 'bottom']}>
          <NavBar title="Choose a reaction" centerTitle onClose={onClose} />
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.scroll}
            contentContainerStyle={styles.grid}
          >
            {COMMENT_REACTION_EMOJIS.map((emoji, emojiIdx) => (
              <TouchableOpacity
                key={`${emoji}-${emojiIdx}`}
                onPress={() => onPick(emoji)}
                disabled={disabled}
                style={styles.emojiHit}
                accessibilityLabel={`React with ${emoji}`}
              >
                <ReactionEmojiGlyph emoji={emoji} size={28} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = createThemedStyles(() => ({
  frame: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? Colors.webGutter : Colors.bg,
  },
  page: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? WEB_APP_MAX_WIDTH : undefined,
    alignSelf: 'center',
    backgroundColor: Colors.bg,
  },
  scroll: {
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 16,
  },
  emojiHit: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
