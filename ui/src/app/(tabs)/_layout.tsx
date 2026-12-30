import { useRef, useState } from 'react';
import { usePathname, type Href } from 'expo-router';
import { Tabs, TabList, TabTrigger } from 'expo-router/ui';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { useCurrentUserContext } from '../../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../../hooks/useAppRouter';
import { UserAvatar } from '../../components/UserAvatar';
import { createThemedStyles } from '../../constants/createThemedStyles';
import { TutorialAnchor } from '../../contexts/TutorialTargetContext';
import { CreateActionSheet } from '../../components/CreateActionSheet';
import {
  HomeSubtabPagerProvider,
  HomeSubtabSlot,
} from '../../components/HomeSubtabPager';
import {
  HOME_SUBTAB_HREF,
  homeSubtabFromPath,
  isHomePath,
  isHomeSubtabRoot,
  isProfilePath,
  rememberScreenBeforeSearch,
} from '../../utils/homeSubtabs';

const SAME_TAB_PRESS_MS = 450;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  useTheme();
  const { user: me } = useCurrentUserContext();
  const pathname = usePathname();
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);

  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const routerRef = useRef(router);
  routerRef.current = router;
  const lastHomeSubtabRef = useRef(homeSubtabFromPath(pathname) ?? 'groups');
  const lastSameTabPressAt = useRef(0);

  const currentSubtab = homeSubtabFromPath(pathname);
  if (currentSubtab) lastHomeSubtabRef.current = currentSubtab;
  rememberScreenBeforeSearch(pathname);

  const homeFocused = isHomePath(pathname);
  const profileFocused = isProfilePath(pathname);

  const onHomePress = () => {
    const now = Date.now();
    if (now - lastSameTabPressAt.current < SAME_TAB_PRESS_MS) return;
    lastSameTabPressAt.current = now;

    const subtab = homeSubtabFromPath(pathnameRef.current) ?? lastHomeSubtabRef.current;
    const rootHref = HOME_SUBTAB_HREF[subtab];

    if (!isHomePath(pathnameRef.current)) {
      routerRef.current.dismissTo(rootHref);
      return;
    }

    if (isHomeSubtabRoot(pathnameRef.current, subtab)) return;
    routerRef.current.dismissTo(rootHref);
  };

  const onProfilePress = () => {
    const now = Date.now();
    if (now - lastSameTabPressAt.current < SAME_TAB_PRESS_MS) return;
    lastSameTabPressAt.current = now;

    if (!isProfilePath(pathnameRef.current)) {
      routerRef.current.replace('/(tabs)/profile' as Href);
    }
  };

  return (
    <>
      <HomeSubtabPagerProvider>
      <View style={{ flex: 1 }}>
      <Tabs style={{ flex: 1, flexDirection: 'column' }}>
        <HomeSubtabSlot />
        <TabList style={{ display: 'none' }}>
          <TabTrigger name="groups" href="/groups" />
          <TabTrigger name="events" href="/events" />
          <TabTrigger name="polls" href="/polls" />
          <TabTrigger name="posts" href="/posts" />
          <TabTrigger name="search" href="/search" />
          <TabTrigger name="create" href="/create" />
          <TabTrigger name="profile" href="/profile" />
        </TabList>
          <View
            style={[
              styles.tabBar,
              {
                height: 56 + insets.bottom,
                paddingBottom: insets.bottom,
              },
            ]}
          >
            <TutorialAnchor id="tab-home" style={styles.tabSlot}>
              <Pressable
                onPress={() => onHomePress()}
                style={styles.tabBtn}
                accessibilityRole="tab"
                accessibilityState={{ selected: homeFocused }}
                accessibilityLabel="Home"
              >
                <View style={[styles.iconWrap, homeFocused && styles.iconWrapActive]}>
                  <Ionicons
                    name={homeFocused ? 'home' : 'home-outline'}
                    size={20}
                    color={homeFocused ? Colors.text : Colors.textMuted}
                  />
                </View>
                <Text
                  style={[styles.tabBarLabelText, homeFocused && styles.tabBarLabelTextFocused]}
                  numberOfLines={1}
                >
                  Home
                </Text>
              </Pressable>
            </TutorialAnchor>

            <TutorialAnchor id="tab-create" style={styles.tabSlot}>
              <Pressable
                onPress={() => setCreateOpen(true)}
                style={styles.tabBtn}
                accessibilityRole="button"
                accessibilityLabel="Create"
              >
                <View style={styles.createBtn}>
                  <Ionicons name="add" size={28} color={Colors.accentFg} />
                </View>
              </Pressable>
            </TutorialAnchor>

            <TutorialAnchor id="tab-profile" style={styles.tabSlot}>
              <Pressable
                onPress={() => onProfilePress()}
                style={styles.tabBtn}
                accessibilityRole="tab"
                accessibilityState={{ selected: profileFocused }}
                accessibilityLabel="Profile"
              >
                {me ? (
                  <View style={[styles.avatarWrap, profileFocused && styles.iconWrapActive]}>
                    <UserAvatar
                      seed={me.displayName || me.name}
                      thumbnail={me.thumbnail}
                      backgroundColor={me.avatarSeed ? [me.avatarSeed] : undefined}
                      size={26}
                      style={styles.avatarImg}
                    />
                  </View>
                ) : (
                  <View style={[styles.iconWrap, profileFocused && styles.iconWrapActive]}>
                    <Ionicons
                      name="person-outline"
                      size={20}
                      color={profileFocused ? Colors.text : Colors.textMuted}
                    />
                  </View>
                )}
                <Text
                  style={[styles.tabBarLabelText, profileFocused && styles.tabBarLabelTextFocused]}
                  numberOfLines={1}
                >
                  Profile
                </Text>
              </Pressable>
            </TutorialAnchor>
          </View>
      </Tabs>
      </View>
      </HomeSubtabPagerProvider>
      <CreateActionSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}

const styles = createThemedStyles(() => ({
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  tabSlot: {
    flex: 1,
    alignSelf: 'stretch',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 40,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: Colors.tabActive },
  avatarWrap: {
    width: 26,
    height: 26,
    minWidth: 26,
    minHeight: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 26, height: 26, minWidth: 26, minHeight: 26, borderRadius: 13 },
  createBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarLabelText: {
    fontSize: 10,
    fontFamily: Fonts.regular,
    textAlign: 'center',
    marginTop: 2,
    color: Colors.textMuted,
  },
  tabBarLabelTextFocused: {
    fontFamily: Fonts.bold,
    color: Colors.text,
  },
}));
