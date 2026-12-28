import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radius, getActiveColorScheme } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTheme } from '../contexts/ThemeContext';
import { useTutorial } from '../contexts/TutorialContext';
import { useTutorialTargets, type TutorialRect } from '../contexts/TutorialTargetContext';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';

const HOLE_PAD = 4;
const HOLE_RADIUS = Radius.lg;
const CARD_GAP = 14;
const CARD_MAX_WIDTH = 340;

function padRect(rect: TutorialRect, pad: number): TutorialRect {
  return {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y - pad),
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  };
}

export function FirstTimeTutorial() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { visible, step, stepIndex, stepCount, next, back, skip } = useTutorial();
  const { measure } = useTutorialTargets();
  const overlayRef = useRef<{
    measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
  } | null>(null);
  const [hole, setHole] = useState<TutorialRect | null>(null);
  const [layoutTick, setLayoutTick] = useState(0);
  const measuredStepKey = useRef<string | null>(null);
  const isLast = stepIndex === stepCount - 1;
  const isFirst = stepIndex === 0;
  const scheme = getActiveColorScheme();

  useEffect(() => {
    if (!visible) return;
    const bump = () => setLayoutTick((n) => n + 1);
    const sub = Dimensions.addEventListener('change', bump);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('resize', bump);
    }
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('resize', bump);
      }
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      setHole(null);
      measuredStepKey.current = null;
      return;
    }
    const stepKey = `${stepIndex}:${step.target}`;
    const stepChanged = measuredStepKey.current !== stepKey;
    measuredStepKey.current = stepKey;
    if (stepChanged) setHole(null);
    let cancelled = false;
    let tries = 0;
    let frame = 0;

    const run = async () => {
      const overlay = overlayRef.current;
      if (!overlay) return;
      const origin = await new Promise<{ x: number; y: number }>((resolve) => {
        overlay.measureInWindow((x, y) => resolve({ x, y }));
      });
      const target = await measure(step.target);
      if (cancelled) return;
      if (!target) {
        if (tries < 12) {
          tries += 1;
          setTimeout(() => {
            void run();
          }, 80);
        } else {
          setHole(null);
        }
        return;
      }
      setHole(
        padRect(
          {
            x: target.x - origin.x,
            y: target.y - origin.y,
            width: target.width,
            height: target.height,
          },
          HOLE_PAD,
        ),
      );
    };

    const start = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        void run();
      });
    }, stepChanged ? 60 : 16);

    return () => {
      cancelled = true;
      clearTimeout(start);
      cancelAnimationFrame(frame);
    };
  }, [visible, step.target, stepIndex, measure, windowWidth, windowHeight, layoutTick]);

  const cardStyle = useMemo(() => {
    const cardWidth = Math.min(CARD_MAX_WIDTH, windowWidth - 32);
    if (!hole) {
      return {
        width: cardWidth,
        top: Math.max(insets.top + 24, windowHeight * 0.28),
        left: (windowWidth - cardWidth) / 2,
      };
    }
    const placeBelow = hole.y + hole.height / 2 < windowHeight * 0.55;
    const top = placeBelow
      ? Math.min(hole.y + hole.height + CARD_GAP, windowHeight - 280)
      : Math.max(insets.top + 12, hole.y - 250);
    const left = Math.max(16, Math.min(hole.x + hole.width / 2 - cardWidth / 2, windowWidth - cardWidth - 16));
    return { width: cardWidth, top, left };
  }, [hole, insets.top, windowHeight, windowWidth]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={skip}
      {...edgeToEdgeModalProps}
    >
      <View ref={overlayRef as never} style={styles.overlay} collapsable={false}>
        {hole ? (
          <>
            <View
              pointerEvents="none"
              style={[
                styles.holeCutout,
                {
                  top: hole.y,
                  left: hole.x,
                  width: hole.width,
                  height: hole.height,
                  boxShadow: `0 0 0 9999px ${
                    scheme === 'light' ? 'rgba(0,0,0,0.5)' : Colors.overlay
                  }`,
                },
              ]}
            />
            <Pressable
              onPress={next}
              style={[
                styles.holeHit,
                {
                  top: hole.y,
                  left: hole.x,
                  width: hole.width,
                  height: hole.height,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={step.title}
            />
            <View
              pointerEvents="none"
              style={[
                styles.ring,
                {
                  top: hole.y,
                  left: hole.x,
                  width: hole.width,
                  height: hole.height,
                },
              ]}
            />
          </>
        ) : (
          <View style={styles.dimFill} />
        )}

        <View
          style={[styles.card, scheme === 'light' && styles.cardLight, cardStyle]}
          accessibilityViewIsModal
        >
          <View style={styles.topRow}>
            <Text style={styles.kicker}>
              Step {stepIndex + 1} of {stepCount}
            </Text>
            <Pressable
              onPress={skip}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Skip tutorial"
            >
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
          </View>

          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.body}>{step.body}</Text>

          <View style={styles.dots}>
            {Array.from({ length: stepCount }, (_, i) => (
              <View key={i} style={[styles.dot, i === stepIndex && styles.dotActive]} />
            ))}
          </View>

          <View style={styles.actions}>
            {!isFirst ? (
              <Pressable
                onPress={back}
                style={[styles.actionBtn, styles.actionSecondary]}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Text style={styles.actionSecondaryText}>Back</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={next}
              style={[styles.actionBtn, styles.actionPrimary]}
              accessibilityRole="button"
              accessibilityLabel={isLast ? 'Get started' : 'Next'}
            >
              <Text style={styles.actionPrimaryText}>{isLast ? 'Get started' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = createThemedStyles(() => ({
  overlay: {
    flex: 1,
  },
  holeCutout: {
    position: 'absolute',
    borderRadius: HOLE_RADIUS,
    backgroundColor: 'transparent',
  },
  dimFill: {
    ...({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const),
    backgroundColor: getActiveColorScheme() === 'light' ? 'rgba(0,0,0,0.5)' : Colors.overlay,
  },
  holeHit: {
    position: 'absolute',
    borderRadius: HOLE_RADIUS,
    backgroundColor: 'transparent',
  },
  ring: {
    position: 'absolute',
    borderRadius: HOLE_RADIUS,
    borderWidth: 3,
    borderColor: Colors.text,
    backgroundColor: 'transparent',
  },
  card: {
    position: 'absolute',
    backgroundColor: Colors.surface,
    borderRadius: Radius['2xl'],
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
  },
  cardLight: {
    borderWidth: 2,
    borderColor: Colors.text,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  kicker: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  skip: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: Colors.textSub,
  },
  title: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    lineHeight: 26,
    color: Colors.text,
    marginBottom: 6,
  },
  body: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSub,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    marginBottom: 14,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.borderStrong,
  },
  dotActive: {
    backgroundColor: Colors.accent,
    width: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionPrimary: {
    backgroundColor: Colors.accent,
  },
  actionSecondary: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: getActiveColorScheme() === 'light' ? Colors.text : Colors.border,
  },
  actionPrimaryText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.accentFg,
  },
  actionSecondaryText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.text,
  },
}));
