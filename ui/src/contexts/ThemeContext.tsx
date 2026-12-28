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
import { Appearance, AppState, Platform, useColorScheme } from 'react-native';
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
    document.documentElement.style.backgroundColor = Colors.webGutter;
    document.body.style.backgroundColor = Colors.webGutter;
  }
}

function readSystemScheme(scheme: string | null | undefined): ColorSchemeName | null {
  if (scheme === 'dark' || scheme === 'light') return scheme;
  return null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const hookedScheme = useColorScheme();
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName | null>(
    () => readSystemScheme(Appearance.getColorScheme()) ?? readSystemScheme(hookedScheme),
  );
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [ready, setReady] = useState(false);
  const preferenceRef = useRef(preference);
  preferenceRef.current = preference;
  const scheme = resolveScheme(preference, systemScheme ?? hookedScheme);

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
    if (preference === 'system') {
      const resolved = readSystemScheme(Appearance.getColorScheme());
      if (resolved) setSystemScheme(resolved);
    }
  }, [preference]);

  useEffect(() => {
    const sync = (next: string | null | undefined) => {
      if (preferenceRef.current !== 'system') return;
      const resolved = readSystemScheme(next);
      if (resolved) setSystemScheme(resolved);
    };
    sync(Appearance.getColorScheme());
    const appearanceSub = Appearance.addChangeListener(({ colorScheme }) => {
      sync(colorScheme);
    });
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync(Appearance.getColorScheme());
    });
    return () => {
      appearanceSub.remove();
      appSub.remove();
    };
  }, []);

  useEffect(() => {
    if (preference !== 'system') return;
    const resolved = readSystemScheme(hookedScheme);
    if (resolved) setSystemScheme(resolved);
  }, [hookedScheme, preference]);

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
  return children;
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
