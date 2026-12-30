import { Pressable, Text, View } from 'react-native';
import { usePathname, type Href } from 'expo-router';
import { Colors, Fonts } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { useTheme } from '../contexts/ThemeContext';
import { TutorialAnchor } from '../contexts/TutorialTargetContext';
import type { TutorialTargetId } from '../contexts/TutorialContext';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import {
  HOME_SUBTABS,
  HOME_SUBTAB_HREF,
  homeSubtabFromPath,
  isHomeSubtabRoot,
  isHomeSubtabRootPath,
  type HomeSubtab,
} from '../utils/homeSubtabs';
import { useHomeSubtabPageTab } from './HomeSubtabPager';

const SUBTAB_TUTORIAL_ID: Record<HomeSubtab, TutorialTargetId> = {
  groups: 'subtab-groups',
  events: 'subtab-events',
  polls: 'subtab-polls',
  posts: 'subtab-posts',
};

export function HomeSubtabBar() {
  useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const pageTab = useHomeSubtabPageTab();
  const active = pageTab ?? homeSubtabFromPath(pathname) ?? 'groups';

  const onPress = (tab: HomeSubtab) => {
    if (tab === active && isHomeSubtabRoot(pathname, tab)) return;
    router.dismissTo(HOME_SUBTAB_HREF[tab] as Href);
  };

  if (!isHomeSubtabRootPath(pathname)) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {HOME_SUBTABS.map((tab) => {
          const focused = tab.key === active;
          return (
            <TutorialAnchor
              key={tab.key}
              id={SUBTAB_TUTORIAL_ID[tab.key]}
              style={styles.anchor}
            >
              <Pressable
                onPress={() => onPress(tab.key)}
                style={[styles.tab, focused && styles.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.label}
              >
                <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
                  {tab.label}
                </Text>
              </Pressable>
            </TutorialAnchor>
          );
        })}
      </View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  wrap: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 8,
    paddingBottom: 8,
    paddingTop: 8,
    gap: 4,
  },
  anchor: {
    flex: 1,
  },
  tab: {
    minHeight: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabActive: {
    backgroundColor: Colors.tabActive,
  },
  label: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: Colors.textMuted,
  },
  labelActive: {
    fontFamily: Fonts.bold,
    color: Colors.text,
  },
}));
