import { useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ScrollView,
  type TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { usePathname, type Href } from 'expo-router';
import { KeyboardFormRoot, KeyboardSafeScrollView } from './KeyboardSafeScrollView';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { Colors, Fonts, Radius } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTheme } from '../contexts/ThemeContext';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { useGuardedPress } from '../hooks/useGuardedPress';
import { useGroups, useJoinByInviteCode, useOwnedGroupQuota } from '../hooks/api';
import { showJoinGroupToast } from '../utils/joinGroupToast';
import { withReturnTo } from '../utils/navigationReturn';
import { NoGroupForActionModal } from './NoGroupForActionModal';

const webInputNoFocusRing = {
  outlineWidth: 0,
  outlineStyle: 'none',
} as unknown as TextStyle;

type SheetStep = 'root' | 'group' | 'join';

type Props = {
  visible: boolean;
  onClose: () => void;
};

function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim();
  const joinMatch = trimmed.match(/\/join\/([^/?#]+)/i);
  if (joinMatch?.[1]) return joinMatch[1];
  return trimmed;
}

export function CreateActionSheet({ visible, onClose }: Props) {
  useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { userId } = useCurrentUserContext();
  const { data: groups = [] } = useGroups(userId ?? '', true);
  const { data: groupQuota, refetch: refetchQuota } = useOwnedGroupQuota(userId ?? '');
  const joinByCode = useJoinByInviteCode();
  const [step, setStep] = useState<SheetStep>('root');
  const [inviteCode, setInviteCode] = useState('');
  const [noGroupFor, setNoGroupFor] = useState<'event' | 'poll' | null>(null);
  const menuScrollRef = useRef<ScrollView>(null);

  const eventEligibleGroupCount = useMemo(
    () =>
      groups.filter(
        (g) => !g.deletedAt && (g.membershipStatus === 'member' || g.membershipStatus === 'admin'),
      ).length,
    [groups],
  );

  const close = () => {
    setStep('root');
    setInviteCode('');
    onClose();
  };

  const scrollInviteIntoView = () => {
    if (Platform.OS === 'web') return;
    requestAnimationFrame(() => {
      menuScrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const goNewEvent = () => {
    if (eventEligibleGroupCount === 0) {
      close();
      setNoGroupFor('event');
      return;
    }
    close();
    router.push(withReturnTo('/create-event', pathname));
  };

  const goNewPoll = () => {
    if (eventEligibleGroupCount === 0) {
      close();
      setNoGroupFor('poll');
      return;
    }
    close();
    router.push(withReturnTo('/create-poll', pathname));
  };

  const goNewGroup = async () => {
    let quota = groupQuota;
    if (!quota && userId) {
      quota = (await refetchQuota()).data;
    }
    if (quota?.createLimitMessage) {
      close();
      const message = quota.createLimitMessage;
      setTimeout(() => {
        if (Platform.OS === 'web') {
          window.alert(`Group limit reached\n\n${message}`);
          return;
        }
        Alert.alert('Group limit reached', message);
      }, 50);
      return;
    }
    close();
    router.push(withReturnTo('/create-group', pathname));
  };

  const onNewGroup = useGuardedPress(goNewGroup);
  const onNewEvent = useGuardedPress(goNewEvent);
  const onNewPoll = useGuardedPress(goNewPoll);

  const onJoinSubmit = useGuardedPress(
    () => {
      const code = normalizeInviteCode(inviteCode);
      if (!userId?.trim() || !code) return;
      joinByCode.mutate(
        { inviteCode: code, userId },
        {
          onSuccess: (data: {
            groupId?: string;
            groupName?: string;
            status?: string;
            alreadyMember?: boolean;
          }) => {
            setInviteCode('');
            showJoinGroupToast(data);
            close();
            if (data.groupId) {
              router.replace(`/(tabs)/groups/${data.groupId}` as Href);
            }
          },
          onError: (e: { body?: { error?: string }; message?: string }) => {
            const msg = e?.body?.error ?? e?.message ?? 'Invalid invite code';
            Toast.show({ type: 'error', text1: msg });
          },
        },
      );
    },
    { disabled: joinByCode.isPending, cooldownMs: 800 },
  );

  const title = step === 'root' ? 'Create' : step === 'group' ? 'Group' : 'Join group';
  const canGoBack = step !== 'root';

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
        onRequestClose={close}
        {...edgeToEdgeModalProps}
      >
        <View style={styles.menuOverlay}>
          {/* Sibling backdrop so clicks inside the card (e.g. the text input on web) don't dismiss. */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="none"
            accessible={false}
          />
          <KeyboardFormRoot style={styles.menuRoot} pointerEvents="box-none">
            <View style={styles.menuCardOuter} pointerEvents="box-none">
              <View style={styles.menuCard}>
              <View style={styles.menuHeader}>
                <View style={styles.menuHeaderLeft}>
                  {canGoBack ? (
                    <TouchableOpacity
                      onPress={() => setStep(step === 'join' ? 'group' : 'root')}
                      style={styles.menuBack}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel="Back"
                    >
                      <Ionicons name="chevron-back" size={22} color={Colors.text} />
                    </TouchableOpacity>
                  ) : null}
                  <Text style={styles.menuTitle}>{title}</Text>
                </View>
                <TouchableOpacity
                  onPress={close}
                  style={styles.menuClose}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={22} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>
              <KeyboardSafeScrollView
                ref={menuScrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.menuScroll}
              >
                {step === 'root' ? (
                  <>
                    <SheetRow
                      icon="people-outline"
                      title="Group"
                      subtitle="Create or join a group"
                      onPress={() => setStep('group')}
                    />
                    <SheetRow
                      icon="calendar-outline"
                      title="Event"
                      subtitle="Plan something with a group"
                      onPress={onNewEvent}
                    />
                    <SheetRow
                      icon="bar-chart-outline"
                      title="Poll"
                      subtitle="Ask the group to vote"
                      onPress={onNewPoll}
                      last
                    />
                  </>
                ) : null}

                {step === 'group' ? (
                  <>
                    <SheetRow
                      icon="add-circle-outline"
                      title="Create"
                      subtitle="Start a group others can join"
                      onPress={onNewGroup}
                    />
                    <SheetRow
                      icon="enter-outline"
                      title="Join"
                      subtitle="Enter a group invite code"
                      onPress={() => setStep('join')}
                      last
                    />
                  </>
                ) : null}

                {step === 'join' ? (
                  <>
                    <Text style={styles.inviteHeading}>Join with invite code</Text>
                    <Text style={styles.inviteDesc}>Got an invite link or code? Enter it here.</Text>
                    <View style={styles.inviteRow}>
                      <TextInput
                        value={inviteCode}
                        onChangeText={setInviteCode}
                        onFocus={scrollInviteIntoView}
                        placeholder="Enter invite code"
                        placeholderTextColor={Colors.textMuted}
                        style={[styles.inviteInput, Platform.OS === 'web' && webInputNoFocusRing]}
                        autoCapitalize="characters"
                        autoFocus
                      />
                      <TouchableOpacity
                        onPress={onJoinSubmit}
                        style={[
                          styles.inviteJoinBtn,
                          { opacity: normalizeInviteCode(inviteCode) && userId ? 1 : 0.4 },
                        ]}
                        disabled={!normalizeInviteCode(inviteCode) || !userId || joinByCode.isPending}
                      >
                        <Text style={styles.inviteJoinBtnText}>
                          {joinByCode.isPending ? 'Joining…' : 'Join'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}
              </KeyboardSafeScrollView>
              </View>
            </View>
          </KeyboardFormRoot>
        </View>
      </Modal>

      <NoGroupForActionModal
        visible={noGroupFor !== null}
        variant={noGroupFor === 'poll' ? 'poll' : 'event'}
        onDismiss={() => setNoGroupFor(null)}
      />
    </>
  );
}

function SheetRow({
  icon,
  title,
  subtitle,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.menuRow, last && styles.menuRowLast]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.menuRowIcon}>
        <Ionicons name={icon} size={22} color={Colors.text} />
      </View>
      <View style={styles.menuRowText}>
        <Text style={styles.menuRowTitle}>{title}</Text>
        <Text style={styles.menuRowSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = createThemedStyles(() => ({
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  menuRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuCardOuter: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '88%',
    flexGrow: 0,
    paddingHorizontal: 20,
    zIndex: 1,
  },
  menuCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: 1,
    borderColor: Colors.border,
    width: '100%',
    flexGrow: 0,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  menuTitle: { fontSize: 18, fontFamily: Fonts.extraBold, color: Colors.text },
  menuBack: { padding: 4, marginLeft: -4 },
  menuClose: { padding: 4 },
  menuScroll: { padding: 16, paddingBottom: 24 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  menuRowLast: {
    borderBottomWidth: 0,
  },
  menuRowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: { flex: 1, minWidth: 0 },
  menuRowTitle: { fontSize: 16, fontFamily: Fonts.semiBold, color: Colors.text },
  menuRowSubtitle: { fontSize: 13, fontFamily: Fonts.regular, color: Colors.textMuted, marginTop: 2 },
  inviteHeading: { fontSize: 14, fontFamily: Fonts.bold, color: Colors.text, marginBottom: 4 },
  inviteDesc: { fontSize: 13, color: Colors.textMuted, fontFamily: Fonts.regular, marginBottom: 12 },
  inviteRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  inviteInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    fontSize: 14,
    color: Colors.text,
    fontFamily: Fonts.regular,
  },
  inviteJoinBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
  },
  inviteJoinBtnText: { fontSize: 14, fontFamily: Fonts.semiBold, color: Colors.accentFg },
}));
