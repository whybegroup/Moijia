import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Appearance, AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import {
  Colors,
  getActiveColorScheme,
  setActiveColorScheme,
  type ColorSchemeName,
} from '../constants/theme';
import { refreshThemedStyles } from '../constants/createThemedStyles';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'moijia.appearance';

type ThemeContextValue = {
  preference: ThemePreference;
  scheme: ColorSchemeName;
  setPreference: (preference: ThemePreference) => void;
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function resolveScheme(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
): ColorSchemeName {
  if (preference === 'light' || preference === 'dark') return preference;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

function applyNativeAppearance(preference: ThemePreference) {
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.style.colorScheme =
        preference === 'system' ? 'light dark' : preference;
    }
    return;
  }
  Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
}

function applyResolvedScheme(scheme: ColorSchemeName) {
  setActiveColorScheme(scheme);
  refreshThemedStyles();
  void SystemUI.setBackgroundColorAsync(Colors.bg);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.dataset.theme = scheme;
    document.documentElement.style.backgroundColor = Colors.webGutter;
    document.body.style.backgroundColor = Colors.webGutter;
  }
}

function readSystemScheme(scheme: string | null | undefined): ColorSchemeName | null {
  if (scheme === 'dark' || scheme === 'light') return scheme;
  return null;
}

/** Firefox website appearance and other browser UI settings surface through this query. */
function readBrowserSystemScheme(): ColorSchemeName | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  try {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
  } catch {
    return null;
  }
  return null;
}

function readCurrentSystemScheme(
  appearanceScheme: string | null | undefined,
  hookedScheme: string | null | undefined,
): ColorSchemeName | null {
  if (Platform.OS === 'web') {
    return (
      readBrowserSystemScheme() ??
      readSystemScheme(appearanceScheme) ??
      readSystemScheme(hookedScheme)
    );
  }
  return readSystemScheme(appearanceScheme) ?? readSystemScheme(hookedScheme);
}

function subscribeSystemScheme(onStoreChange: () => void): () => void {
  const appearanceSub = Appearance.addChangeListener(() => {
    onStoreChange();
  });
  const appSub = AppState.addEventListener('change', (state) => {
    if (state === 'active') onStoreChange();
  });
  const onMediaChange = () => {
    onStoreChange();
  };
  let media: MediaQueryList | null = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
    media = window.matchMedia('(prefers-color-scheme: dark)');
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onMediaChange);
    } else {
      media.addListener(onMediaChange);
    }
    window.addEventListener('focus', onMediaChange);
    document.addEventListener('visibilitychange', onMediaChange);
  }
  return () => {
    appearanceSub.remove();
    appSub.remove();
    if (media) {
      if (typeof media.removeEventListener === 'function') {
        media.removeEventListener('change', onMediaChange);
      } else {
        media.removeListener(onMediaChange);
      }
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.removeEventListener('focus', onMediaChange);
      document.removeEventListener('visibilitychange', onMediaChange);
    }
  };
}

function getSystemSchemeSnapshot(): ColorSchemeName {
  return readCurrentSystemScheme(Appearance.getColorScheme(), null) ?? 'light';
}

function getServerSystemSchemeSnapshot(): ColorSchemeName {
  return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSyncExternalStore(
    subscribeSystemScheme,
    getSystemSchemeSnapshot,
    getServerSystemSchemeSnapshot,
  );
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [ready, setReady] = useState(false);
  const scheme = resolveScheme(preference, systemScheme);

  if (getActiveColorScheme() !== scheme) {
    applyResolvedScheme(scheme);
  }

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (cancelled) return;
      if (isThemePreference(stored)) setPreferenceState(stored);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    applyNativeAppearance(preference);
  }, [preference]);

  useEffect(() => {
    applyResolvedScheme(scheme);
  }, [scheme]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({ preference, scheme, setPreference, ready }),
    [preference, scheme, setPreference, ready],
  );

  return (
    <ThemeContext.Provider value={value}>
      <ThemeRenderBoundary>{children}</ThemeRenderBoundary>
    </ThemeContext.Provider>
  );
}

/** Re-renders the tree when scheme/preference change so module-level themed styles apply. */
function ThemeRenderBoundary({ children }: { children: ReactNode }) {
  useTheme();
  return Children.map(children, (child) =>
    isValidElement(child) ? cloneElement(child) : child,
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      preference: 'system',
      scheme: getActiveColorScheme(),
      setPreference: () => {},
      ready: true,
    };
  }
  return ctx;
}
