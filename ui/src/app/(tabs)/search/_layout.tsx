import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../../constants/theme';
import { SearchTopHeader } from '../../../components/SearchTopHeader';
import { NotificationBellButton } from '../../../components/NotificationBellButton';
import { NotificationsPanelModal } from '../../../components/NotificationsPanelModal';
import { createThemedStyles } from '../../../constants/createThemedStyles';
import { useTutorial } from '../../../contexts/TutorialContext';
import { useCurrentUserContext } from '../../../contexts/CurrentUserContext';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';
import { useGroups, useNotifications, useAllGroupMemberColors } from '../../../hooks/api';
import { HOME_SUBTAB_HREF, normalizeTabPath } from '../../../utils/homeSubtabs';
import { readSearchSession, searchHref } from '../../../utils/searchReturn';
import { firstSearchParam } from '../../../utils/navigationReturn';
import { groupIdFromPathname } from '../../../components/groupScope/groupIdFromPathname';
import { GroupScopeChrome } from '../../../components/groupScope/GroupScopeChrome';
import { GroupScopeNavProvider } from '../../../components/groupScope/GroupScopeNavContext';
import { EventScopeChrome } from '../../../components/eventsScope/EventScopeChrome';
import { EventScopeNavProvider } from '../../../components/eventsScope/EventScopeNavContext';
import { PollScopeChrome } from '../../../components/pollsScope/PollScopeChrome';
import { PollScopeNavProvider } from '../../../components/pollsScope/PollScopeNavContext';

function SearchLayoutInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{
    eventId?: string | string[];
    pollId?: string | string[];
    groupId?: string | string[];
  }>();
  const { visible: tutorialVisible } = useTutorial();
  const { userId: currentUserId } = useCurrentUserContext();
  const { data: allGroups = [] } = useGroups(currentUserId ?? '', true);
  const { data: notifs = [], isLoading: notifsLoading } = useNotifications(currentUserId || '');
  const { data: groupColors = {} } = useAllGroupMemberColors(currentUserId || '');
  const [showNotifs, setShowNotifs] = useState(false);
  const unreadNotifCount = useMemo(() => notifs.filter((n) => !n.read).length, [notifs]);

  const normalized = normalizeTabPath(pathname);
  const onIndex = normalized === '/search';
  const groupId = onIndex
    ? null
    : groupIdFromPathname(pathname) ?? firstSearchParam(params.groupId) ?? null;
  const eventId = normalized.startsWith('/search/events/')
    ? firstSearchParam(params.eventId) ?? normalized.split('/')[3] ?? null
    : null;
  const pollId = normalized.startsWith('/search/polls/')
    ? firstSearchParam(params.pollId) ?? normalized.split('/')[3] ?? null
    : null;

  const goBackToSearch = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    const session = readSearchSession();
    router.replace(searchHref(session.query, session.tab));
  };

  useEffect(() => {
    if (onIndex || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [onIndex, router]);

  return (
    <View style={styles.root}>
      {onIndex ? (
        <View style={[styles.chrome, { paddingTop: insets.top }]}>
          <SearchTopHeader
            onBack={() => {
              if (router.canGoBack()) router.back();
              else router.dismissTo(HOME_SUBTAB_HREF.groups);
            }}
            trailing={
              <NotificationBellButton
                showNotifs={showNotifs}
                onPress={() => setShowNotifs((p) => !p)}
                unreadCount={unreadNotifCount}
              />
            }
          />
        </View>
      ) : null}
      {groupId ? <GroupScopeChrome groupId={groupId} onBack={goBackToSearch} /> : null}
      {eventId ? <EventScopeChrome subpage={{ kind: 'event-detail', eventId }} onBack={goBackToSearch} /> : null}
      {pollId ? <PollScopeChrome pollId={pollId} onBack={goBackToSearch} /> : null}
      <View style={styles.stack}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: tutorialVisible ? 'none' : 'slide_from_right',
            contentStyle: { flex: 1, backgroundColor: Colors.bg },
            gestureEnabled: true,
          }}
        />
      </View>
      {onIndex ? (
        <NotificationsPanelModal
          visible={showNotifs}
          onClose={() => setShowNotifs(false)}
          userId={currentUserId || ''}
          notifications={notifs}
          isLoading={notifsLoading}
          groups={allGroups.map((g) => ({ id: g.id, name: g.name }))}
          groupColors={groupColors}
        />
      ) : null}
    </View>
  );
}

export default function SearchLayout() {
  return (
    <GroupScopeNavProvider>
      <EventScopeNavProvider>
        <PollScopeNavProvider>
          <SearchLayoutInner />
        </PollScopeNavProvider>
      </EventScopeNavProvider>
    </GroupScopeNavProvider>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.bg },
  chrome: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: Colors.bg,
  },
  stack: { flex: 1, minHeight: 0 },
}));
