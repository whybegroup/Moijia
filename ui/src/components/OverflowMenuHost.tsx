import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { usePathname } from 'expo-router';
import { Colors, Shadows } from '../constants/theme';
import { useTheme } from '../contexts/ThemeContext';
import {
  layoutPopover,
  type PopoverAlign,
  type PopoverPlacement,
} from '../utils/popoverLayout';
import { createThemedStyles } from '../constants/createThemedStyles';

export type OverflowMenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type OverflowMenuShowArgs = {
  id: object;
  anchor: OverflowMenuAnchor;
  width?: number;
  placement?: PopoverPlacement;
  align?: PopoverAlign;
  wrapInCard?: boolean;
  gap?: number;
  onClose: () => void;
  content: ReactNode;
};

type OverflowMenuEntry = {
  id: object;
  left: number;
  top: number;
  width?: number;
  ready: boolean;
  wrapInCard: boolean;
  placement: PopoverPlacement;
  align: PopoverAlign;
  gap: number;
  originX: number;
  originY: number;
  originW: number;
  originH: number;
  anchor: OverflowMenuAnchor;
  onClose: () => void;
  content: ReactNode;
};

type OverflowMenuHostValue = {
  show: (args: OverflowMenuShowArgs) => void;
  hide: (id: object) => void;
  toggle: (args: OverflowMenuShowArgs) => void;
};

type Measurable = View & {
  measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

const OverflowMenuHostContext = createContext<OverflowMenuHostValue | null>(null);

export function useOverflowMenuHost() {
  return useContext(OverflowMenuHostContext);
}

const FrozenSubtree = memo(function FrozenSubtree({ children }: { children: ReactNode }) {
  useTheme();
  return Children.map(children, (child) =>
    isValidElement(child) ? cloneElement(child) : child,
  );
});

function defaultsFromArgs(args: OverflowMenuShowArgs) {
  return {
    placement: args.placement ?? 'below',
    align: args.align ?? 'end',
    wrapInCard: args.wrapInCard ?? true,
    gap: args.gap ?? 0,
  };
}

/** Renders overflow menus above native screens without an RN Modal. */
export function OverflowMenuHostProvider({ children }: { children: ReactNode }) {
  const rootRef = useRef<View>(null);
  const [entry, setEntry] = useState<OverflowMenuEntry | null>(null);
  const pathname = usePathname();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const pathnameRef = useRef(pathname);
  const entryRef = useRef(entry);
  entryRef.current = entry;

  const place = useCallback((args: OverflowMenuShowArgs, next: OverflowMenuEntry | null) => {
    if (!next) {
      setEntry(null);
      return;
    }
    const { placement, align, wrapInCard, gap } = defaultsFromArgs(args);
    const node = rootRef.current as Measurable | null;
    const apply = (ox: number, oy: number, ow: number, oh: number) => {
      const canPlaceNow = args.width != null && placement === 'below';
      const pos = canPlaceNow
        ? layoutPopover({
            originX: ox,
            originY: oy,
            originW: ow,
            originH: oh,
            anchor: args.anchor,
            menuW: args.width!,
            menuH: 0,
            placement,
            align,
            gap,
          })
        : { left: 0, top: 0 };
      setEntry({
        ...next,
        ...pos,
        width: args.width,
        ready: canPlaceNow,
        wrapInCard,
        placement,
        align,
        gap,
        originX: ox,
        originY: oy,
        originW: ow,
        originH: oh,
        anchor: args.anchor,
      });
    };
    if (!node?.measureInWindow) {
      apply(0, 0, windowWidth, windowHeight);
      return;
    }
    node.measureInWindow((ox, oy, ow, oh) => apply(ox, oy, ow, oh));
  }, [windowHeight, windowWidth]);

  const entryIdRef = useRef<object | null>(null);
  entryIdRef.current = entry?.id ?? null;

  const show = useCallback(
    (args: OverflowMenuShowArgs) => {
      place(args, {
        id: args.id,
        left: 0,
        top: 0,
        onClose: args.onClose,
        content: args.content,
        ready: false,
        wrapInCard: args.wrapInCard ?? true,
        placement: args.placement ?? 'below',
        align: args.align ?? 'end',
        gap: args.gap ?? 0,
        originX: 0,
        originY: 0,
        originW: 0,
        originH: 0,
        anchor: args.anchor,
      });
    },
    [place]
  );

  const hide = useCallback((id: object) => {
    setEntry((prev) => (prev?.id === id ? null : prev));
  }, []);

  const toggle = useCallback(
    (args: OverflowMenuShowArgs) => {
      if (entryIdRef.current === args.id) {
        setEntry(null);
        return;
      }
      show(args);
    },
    [show]
  );

  const onPopoverLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setEntry((prev) => {
      if (!prev) return prev;
      if (width < 1 || height < 1) return prev;
      if (prev.ready && prev.placement === 'below' && prev.width != null) return prev;
      const pos = layoutPopover({
        originX: prev.originX,
        originY: prev.originY,
        originW: prev.originW,
        originH: prev.originH,
        anchor: prev.anchor,
        menuW: width,
        menuH: height,
        placement: prev.placement,
        align: prev.align,
        gap: prev.gap,
      });
      if (
        prev.ready &&
        prev.left === pos.left &&
        prev.top === pos.top &&
        prev.width === width
      ) {
        return prev;
      }
      return { ...prev, ...pos, width, ready: true };
    });
  }, []);

  const value = useMemo(() => ({ show, hide, toggle }), [hide, show, toggle]);

  useEffect(() => {
    if (pathnameRef.current === pathname) return;
    pathnameRef.current = pathname;
    const current = entryRef.current;
    if (!current) return;
    current.onClose();
    setEntry(null);
  }, [pathname]);

  if (Platform.OS === 'web') {
    return <OverflowMenuHostContext.Provider value={value}>{children}</OverflowMenuHostContext.Provider>;
  }

  const menu =
    entry == null ? null : (
      <Pressable
        collapsable={false}
        style={[styles.layer, { width: windowWidth, height: windowHeight }]}
        onPress={entry.onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss menu"
      >
        <Pressable
          style={[
            entry.wrapInCard ? styles.popover : styles.popoverBare,
            {
              maxWidth: entry.originW > 0 ? entry.originW : undefined,
              ...(entry.ready
                ? { left: entry.left, top: entry.top }
                : { left: -10000, top: 0 }),
              ...(entry.width != null && entry.wrapInCard ? { width: entry.width } : null),
            },
          ]}
          pointerEvents={entry.ready ? 'auto' : 'none'}
          onPress={() => {}}
          onLayout={onPopoverLayout}
        >
          {entry.wrapInCard ? <View style={styles.card}>{entry.content}</View> : entry.content}
        </Pressable>
      </Pressable>
    );

  return (
    <OverflowMenuHostContext.Provider value={value}>
      <View ref={rootRef} collapsable={false} style={styles.root}>
        <FrozenSubtree>{children}</FrozenSubtree>
        {Platform.OS === 'ios' ? (
          menu ? <FullWindowOverlay>{menu}</FullWindowOverlay> : null
        ) : (
          menu
        )}
      </View>
    </OverflowMenuHostContext.Provider>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1 },
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100000,
    elevation: 100000,
  },
  popover: {
    position: 'absolute',
    zIndex: 20,
    elevation: 20,
    borderRadius: 16,
    ...Shadows.lg,
  },
  popoverBare: {
    position: 'absolute',
    zIndex: 20,
    elevation: 20,
    alignSelf: 'flex-start',
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
    width: '100%',
  },
}));
