import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Screen } from 'react-native-screens';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { usePathname, useRouter, type Href } from 'expo-router';
import {
  TabSlot,
  TabTriggerNavigatorContext,
  type TabsDescriptor,
  type TabsSlotRenderOptions,
} from 'expo-router/ui';
import { Colors } from '../constants/theme';
import { useTutorial } from '../contexts/TutorialContext';
import {
  HOME_SUBTABS,
  HOME_SUBTAB_HREF,
  homeSubtabFromPath,
  isHomeSubtabRootPath,
  type HomeSubtab,
} from '../utils/homeSubtabs';

const SLIDE = { duration: 280, easing: Easing.out(Easing.cubic) };
const SWIPE_DISTANCE = 0.22;
const SWIPE_VELOCITY = 650;
const RUBBER = 0.28;
const HOME_TAB_NAMES = new Set<string>(HOME_SUBTABS.map((tab) => tab.key));

type PagerApi = {
  pagerMode: boolean;
  width: number;
  setWidth: (width: number) => void;
  offset: SharedValue<number>;
  widthSv: SharedValue<number>;
  indexSv: SharedValue<number>;
  activeIndex: number;
  swipeEnabled: boolean;
  setTabSwipeEnabled: (tab: HomeSubtab, enabled: boolean) => void;
  navigateToIndex: (index: number) => void;
};

const PagerContext = createContext<PagerApi | null>(null);
const PageTabContext = createContext<HomeSubtab | null>(null);

export function useHomeSubtabPageTab(): HomeSubtab | null {
  return useContext(PageTabContext);
}

export function HomeSubtabPagerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { visible: tutorialVisible } = useTutorial();
  const pagerMode = isHomeSubtabRootPath(pathname) && !tutorialVisible;
  const active = homeSubtabFromPath(pathname);
  const activeIndex = Math.max(
    0,
    HOME_SUBTABS.findIndex((tab) => tab.key === active)
  );
  const [width, setWidth] = useState(0);
  const [swipeFlags, setSwipeFlags] = useState<Partial<Record<HomeSubtab, boolean>>>({});
  const offset = useSharedValue(0);
  const widthSv = useSharedValue(0);
  const indexSv = useSharedValue(activeIndex);
  const skipRouteAnim = useRef(false);
  const widthRef = useRef(0);
  widthRef.current = width;

  const setTabSwipeEnabled = useCallback((tab: HomeSubtab, enabled: boolean) => {
    setSwipeFlags((prev) => (prev[tab] === enabled ? prev : { ...prev, [tab]: enabled }));
  }, []);

  const navigateToIndex = useCallback(
    (index: number) => {
      const tab = HOME_SUBTABS[index];
      if (!tab) return;
      skipRouteAnim.current = true;
      router.dismissTo(HOME_SUBTAB_HREF[tab.key] as Href);
    },
    [router]
  );

  useEffect(() => {
    indexSv.value = activeIndex;
    widthSv.value = width;
    if (width <= 0) return;
    const target = -activeIndex * width;
    if (skipRouteAnim.current) {
      skipRouteAnim.current = false;
      cancelAnimation(offset);
      offset.value = target;
      return;
    }
    cancelAnimation(offset);
    offset.value = withTiming(target, SLIDE);
  }, [activeIndex, width, offset, indexSv, widthSv]);

  const focusedTab = active ?? 'groups';
  const swipeEnabled = pagerMode && width > 0 && swipeFlags[focusedTab] !== false;

  const api = useMemo<PagerApi>(
    () => ({
      pagerMode,
      width,
      setWidth,
      offset,
      widthSv,
      indexSv,
      activeIndex,
      swipeEnabled,
      setTabSwipeEnabled,
      navigateToIndex,
    }),
    [
      pagerMode,
      width,
      offset,
      widthSv,
      indexSv,
      activeIndex,
      swipeEnabled,
      setTabSwipeEnabled,
      navigateToIndex,
    ]
  );

  return <PagerContext.Provider value={api}>{children}</PagerContext.Provider>;
}

export function HomeSubtabPage({
  tab,
  swipeEnabled,
  chrome,
  children,
}: {
  tab: HomeSubtab;
  swipeEnabled: boolean;
  chrome: ReactNode;
  children: ReactNode;
}) {
  const pager = useContext(PagerContext);
  const pathname = usePathname();
  const focused = homeSubtabFromPath(pathname) === tab;
  const tabIndex = HOME_SUBTABS.findIndex((item) => item.key === tab);

  useEffect(() => {
    pager?.setTabSwipeEnabled(tab, swipeEnabled);
  }, [pager, swipeEnabled, tab]);

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (next > 0) pager?.setWidth(next);
  };

  const pagerMode = !!pager?.pagerMode;
  const widthSv = pager?.widthSv;
  const offset = pager?.offset;
  const indexSv = pager?.indexSv;
  const navigateToIndex = pager?.navigateToIndex;
  const hideChrome = pagerMode && !focused;

  const contentStyle = useAnimatedStyle(() => {
    if (!pagerMode || tabIndex < 0 || !widthSv || !offset || widthSv.value <= 0) {
      return { transform: [{ translateX: 0 }] };
    }
    return {
      transform: [{ translateX: tabIndex * widthSv.value + offset.value }],
    };
  }, [pagerMode, tabIndex, widthSv, offset]);

  const gestureEnabled = pagerMode && !!pager?.swipeEnabled && focused;

  const pan = useMemo(() => {
    return Gesture.Pan()
      .enabled(gestureEnabled)
      .activeOffsetX([-16, 16])
      .failOffsetY([-14, 14])
      .onBegin(() => {
        if (!offset) return;
        cancelAnimation(offset);
      })
      .onUpdate((e) => {
        if (!offset || !widthSv || !indexSv) return;
        const w = widthSv.value;
        if (w <= 0) return;
        const min = -(HOME_SUBTABS.length - 1) * w;
        const max = 0;
        let next = -indexSv.value * w + e.translationX;
        if (next > max) next = max + (next - max) * RUBBER;
        if (next < min) next = min + (next - min) * RUBBER;
        offset.value = next;
      })
      .onEnd((e) => {
        if (!offset || !widthSv || !indexSv || !navigateToIndex) return;
        const w = widthSv.value;
        if (w <= 0) return;
        const current = indexSv.value;
        let target = current;
        const moved = offset.value - -current * w;
        if (moved <= -w * SWIPE_DISTANCE || e.velocityX <= -SWIPE_VELOCITY) {
          target = Math.min(HOME_SUBTABS.length - 1, current + 1);
        } else if (moved >= w * SWIPE_DISTANCE || e.velocityX >= SWIPE_VELOCITY) {
          target = Math.max(0, current - 1);
        }
        offset.value = withTiming(-target * w, SLIDE, (finished) => {
          if (!finished) return;
          if (target !== current) runOnJS(navigateToIndex)(target);
        });
      });
  }, [gestureEnabled, navigateToIndex, offset, widthSv, indexSv]);

  const content = (
    <Animated.View
      onLayout={onLayout}
      style={[
        { flex: 1, backgroundColor: Colors.bg, overflow: 'hidden' },
        pagerMode ? contentStyle : null,
      ]}
    >
      {children}
    </Animated.View>
  );

  return (
    <PageTabContext.Provider value={tab}>
      <View
        style={{
          flex: 1,
          backgroundColor: hideChrome ? 'transparent' : Colors.bg,
        }}
      >
        <View
          pointerEvents={hideChrome ? 'none' : 'auto'}
          style={hideChrome ? { opacity: 0 } : null}
        >
          {chrome}
        </View>
        {pagerMode ? <GestureDetector gesture={pan}>{content}</GestureDetector> : content}
      </View>
    </PageTabContext.Provider>
  );
}

function homeTabName(name: string): HomeSubtab | null {
  const base = name.split('/').filter(Boolean).pop() ?? name;
  return HOME_TAB_NAMES.has(base) ? (base as HomeSubtab) : HOME_TAB_NAMES.has(name) ? (name as HomeSubtab) : null;
}

function HomePagerScreen({
  tab,
  isFocused,
  show,
  pagerMode,
  children,
}: {
  tab: HomeSubtab | null;
  isFocused: boolean;
  show: boolean;
  pagerMode: boolean;
  children: ReactNode;
}) {
  return (
    <Screen
      activityState={show ? 2 : 0}
      pointerEvents={pagerMode && tab && !isFocused ? 'none' : 'auto'}
      style={[
        slotStyles.screen,
        show ? slotStyles.focused : slotStyles.unfocused,
        pagerMode && tab ? slotStyles.pagerScreen : null,
      ]}
    >
      {children}
    </Screen>
  );
}

function renderHomeTabSlot(
  descriptor: TabsDescriptor,
  { isFocused, loaded }: TabsSlotRenderOptions,
  pagerMode: boolean
) {
  const name = descriptor.route.name;
  const tab = homeTabName(name);
  if (!isFocused && !loaded && tab == null) return null;

  const show = isFocused || (pagerMode && tab != null);
  return (
    <HomePagerScreen tab={tab} isFocused={isFocused} show={show} pagerMode={pagerMode}>
      {descriptor.render()}
    </HomePagerScreen>
  );
}

export function HomeSubtabSlot() {
  const pager = useContext(PagerContext);
  const pagerMode = !!pager?.pagerMode;
  const triggerNav = useContext(TabTriggerNavigatorContext);
  useEffect(() => {
    if (!triggerNav) return;
    const loaded = new Set(triggerNav.state.routes.map((route) => route.name));
    for (const tab of HOME_SUBTABS) {
      if (loaded.has(tab.key)) continue;
      triggerNav.navigation.dispatch({
        type: 'PRELOAD',
        payload: { name: tab.key },
        target: triggerNav.state.key,
      });
    }
  }, [triggerNav]);
  const renderFn = useCallback(
    (descriptor: TabsDescriptor, options: TabsSlotRenderOptions) =>
      renderHomeTabSlot(descriptor, options, pagerMode),
    [pagerMode]
  );

  return (
    <TabSlot
      detachInactiveScreens={false}
      renderFn={renderFn}
      style={pagerMode ? slotStyles.pagerContainer : undefined}
    />
  );
}

const slotStyles = {
  screen: {
    flex: 1,
    position: 'relative' as const,
    height: '100%' as const,
  },
  focused: {
    zIndex: 1,
    display: 'flex' as const,
    flexShrink: 0,
    flexGrow: 1,
  },
  unfocused: {
    zIndex: -1,
    display: 'none' as const,
    flexShrink: 1,
    flexGrow: 0,
  },
  pagerScreen: {
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    display: 'flex' as const,
    overflow: 'hidden' as const,
    zIndex: 1,
  },
  pagerContainer: {
    overflow: 'hidden' as const,
  },
};
