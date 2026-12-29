import { Platform } from 'react-native';
import { createThemedStyles } from './createThemedStyles';

export type ColorSchemeName = 'light' | 'dark';

export type ThemeColors = {
  bg: string;
  surface: string;
  border: string;
  borderStrong: string;
  text: string;
  textSub: string;
  textMuted: string;
  accent: string;
  accentFg: string;
  going: string;
  goingBg: string;
  goingBorder: string;
  maybe: string;
  maybeBg: string;
  maybeBorder: string;
  announcement: string;
  announcementBg: string;
  announcementBorder: string;
  announcementFg: string;
  notGoing: string;
  notGoingBg: string;
  todayRed: string;
  overlay: string;
  dangerBg: string;
  dangerBorder: string;
  tabActive: string;
  calStripe: string;
  calStripeLine: string;
  webGutter: string;
};

export const lightColors: ThemeColors = {
  bg:           '#F4F4F5',
  surface:      '#FFFFFF',
  border:       '#EBEBEA',
  borderStrong: '#D4D4D2',
  text:         '#18181B',
  textSub:      '#71717A',
  textMuted:    '#A1A1AA',
  accent:       '#18181B',
  accentFg:     '#FAFAF9',
  going:        '#16A34A',
  goingBg:      '#F0FDF4',
  goingBorder:  '#BBF7D0',
  maybe:        '#D97706',
  maybeBg:      '#FFFBEB',
  maybeBorder:  '#FDE68A',
  announcement: '#1D4ED8',
  announcementBg: '#EFF6FF',
  announcementBorder: '#93C5FD',
  announcementFg: '#1D4ED8',
  notGoing:     '#DC2626',
  notGoingBg:   '#FEF2F2',
  todayRed:     '#EF4444',
  overlay:      'rgba(0,0,0,0.32)',
  dangerBg:     '#FEF2F2',
  dangerBorder: '#FCA5A5',
  tabActive:    '#F0F0EE',
  calStripe:    '#E8E8ED',
  calStripeLine:'#FFFFFF',
  webGutter:    '#E4E4E7',
};

export const darkColors: ThemeColors = {
  bg:           '#09090B',
  surface:      '#18181B',
  border:       '#27272A',
  borderStrong: '#3F3F46',
  text:         '#FAFAFA',
  textSub:      '#A1A1AA',
  textMuted:    '#71717A',
  accent:       '#FAFAFA',
  accentFg:     '#18181B',
  going:        '#4ADE80',
  goingBg:      '#052E16',
  goingBorder:  '#166534',
  maybe:        '#FBBF24',
  maybeBg:      '#422006',
  maybeBorder:  '#854D0E',
  announcement: '#93C5FD',
  announcementBg: '#172554',
  announcementBorder: '#1D4ED8',
  announcementFg: '#93C5FD',
  notGoing:     '#F87171',
  notGoingBg:   '#450A0A',
  todayRed:     '#F87171',
  overlay:      'rgba(0,0,0,0.56)',
  dangerBg:     '#450A0A',
  dangerBorder: '#7F1D1D',
  tabActive:    '#27272A',
  calStripe:    '#27272A',
  calStripeLine:'#3F3F46',
  webGutter:    '#09090B',
};

function detectInitialColorScheme(): ColorSchemeName {
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

let activeScheme: ColorSchemeName = detectInitialColorScheme();
let activeColors: ThemeColors = activeScheme === 'dark' ? darkColors : lightColors;

export function getActiveColorScheme(): ColorSchemeName {
  return activeScheme;
}

export function getThemeColors(scheme: ColorSchemeName = activeScheme): ThemeColors {
  return scheme === 'dark' ? darkColors : lightColors;
}

export function setActiveColorScheme(scheme: ColorSchemeName): void {
  activeScheme = scheme;
  activeColors = getThemeColors(scheme);
}

/** Live palette. Reads always resolve against the current light/dark scheme. */
export const Colors: ThemeColors = new Proxy({} as ThemeColors, {
  get(_target, prop: string | symbol) {
    if (typeof prop !== 'string') return undefined;
    return activeColors[prop as keyof ThemeColors];
  },
  ownKeys() {
    return Reflect.ownKeys(activeColors);
  },
  getOwnPropertyDescriptor(_target, prop) {
    if (typeof prop !== 'string' || !(prop in activeColors)) return undefined;
    return {
      enumerable: true,
      configurable: true,
      value: activeColors[prop as keyof ThemeColors],
    };
  },
});

// Group palettes
export const GroupPalettes = [
  { row:'#FFF0F6', cal:'#F9A8D4', text:'#9D174D', dot:'#EC4899', label:'#FCE4EE' },
  { row:'#EFF6FF', cal:'#93C5FD', text:'#1E40AF', dot:'#3B82F6', label:'#DBEAFE' },
  { row:'#F0FDF4', cal:'#86EFAC', text:'#14532D', dot:'#22C55E', label:'#DCFCE7' },
  { row:'#FFFBEB', cal:'#FCD34D', text:'#78350F', dot:'#F59E0B', label:'#FEF3C7' },
  { row:'#F5F3FF', cal:'#C4B5FD', text:'#4C1D95', dot:'#8B5CF6', label:'#EDE9FE' },
];

// ── Typography ────────────────────────────────────────────────────────────────
export const Fonts = {
  regular:    'DMSans_400Regular',
  medium:     'DMSans_500Medium',
  semiBold:   'DMSans_700Bold',
  bold:       'DMSans_700Bold',
  extraBold:  'DMSans_700Bold',
};

export const TextStyles = createThemedStyles(() => ({
  h1:      { fontFamily: 'DMSans_700Bold', fontSize: 22, color: Colors.text, lineHeight: 28 },
  h2:      { fontFamily: 'DMSans_700Bold',       fontSize: 18, color: Colors.text, lineHeight: 24 },
  h3:      { fontFamily: 'DMSans_700Bold',       fontSize: 16, color: Colors.text, lineHeight: 22 },
  body:    { fontFamily: 'DMSans_400Regular',    fontSize: 14, color: Colors.text, lineHeight: 20 },
  bodySm:  { fontFamily: 'DMSans_400Regular',    fontSize: 13, color: Colors.text, lineHeight: 18 },
  caption: { fontFamily: 'DMSans_400Regular',    fontSize: 12, color: Colors.textMuted, lineHeight: 16 },
  label:   { fontFamily: 'DMSans_600SemiBold',   fontSize: 12, color: Colors.textSub },
  mono:    { fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace', fontSize: 14 },
}));

// ── Spacing ───────────────────────────────────────────────────────────────────
export const Spacing = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  20,
  xxl: 28,
};

/** Tab chrome: top bar height matches 12px vertical padding + 34px controls (icon buttons). */
export const Layout = {
  tabHeaderMinHeight: Spacing.md * 2 + 34,
  /** Modal NavBar / event detail header; tightened to reduce vertical chrome. */
  modalTopBarHeight: 60,
};

// ── Border Radius ─────────────────────────────────────────────────────────────
export const Radius = {
  sm:   6,
  md:   8,
  lg:   12,
  xl:   16,
  '2xl':20,
  full: 9999,
};

// ── Shadows ───────────────────────────────────────────────────────────────────
export const Shadows = {
  xs: Platform.select({
    ios:     { shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:2 },
    android: { elevation: 1 },
    web:     { boxShadow:'0 1px 2px rgba(0,0,0,0.05)' },
  }),
  sm: Platform.select({
    ios:     { shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.08, shadowRadius:3 },
    android: { elevation: 2 },
    web:     { boxShadow:'0 1px 3px rgba(0,0,0,0.08)' },
  }),
  md: Platform.select({
    ios:     { shadowColor:'#000', shadowOffset:{width:0,height:4}, shadowOpacity:0.08, shadowRadius:12 },
    android: { elevation: 4 },
    web:     { boxShadow:'0 4px 12px rgba(0,0,0,0.08)' },
  }),
  lg: Platform.select({
    ios:     { shadowColor:'#000', shadowOffset:{width:0,height:10}, shadowOpacity:0.10, shadowRadius:24 },
    android: { elevation: 8 },
    web:     { boxShadow:'0 10px 24px rgba(0,0,0,0.10)' },
  }),
};
