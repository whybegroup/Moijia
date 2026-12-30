import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { Colors } from '../../../constants/theme';
import { EventScopeChrome } from '../../../components/eventsScope/EventScopeChrome';
import { EventsTabNavBridge } from '../../../components/eventsScope/EventsTabNavBridge';
import { EventScopeNavProvider, useEventScopeNav } from '../../../components/eventsScope/EventScopeNavContext';
import { useEventSubpage } from '../../../components/eventsScope/useEventSubpage';
import { useEventsTabParentNavigation } from '../../../components/eventsScope/useEventsTabParentNavigation';
import { createThemedStyles } from '../../../constants/createThemedStyles';
import { useTutorial } from '../../../contexts/TutorialContext';
import { useClearHomeStackOnRoot } from '../../../hooks/useClearHomeStackOnRoot';
import { ALL_EVENTS_HREF } from '../../../utils/tabBreadcrumbNav';
import { isHomeSubtabRoot } from '../../../utils/homeSubtabs';
import { popOrFallback } from '../../../utils/scopedNav';
import { HomeSubtabPage } from '../../../components/HomeSubtabPager';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';

function EventsTabLayoutInner() {
  const pathname = usePathname();
  const router = useRouter();
  const subpage = useEventSubpage();
  const { optimisticAllEvents, setOptimisticAllEvents, fromEventId, viewMode } = useEventScopeNav();
  const { visible: tutorialVisible } = useTutorial();

  useClearHomeStackOnRoot(isHomeSubtabRoot(pathname, 'events'), ALL_EVENTS_HREF);
  useEventsTabParentNavigation();

  useEffect(() => {
    if (subpage.kind !== 'all-events') {
      setOptimisticAllEvents(false);
    }
  }, [subpage.kind, setOptimisticAllEvents]);

  return (
    <View style={styles.root}>
      <HomeSubtabPage
        tab="events"
        swipeEnabled={viewMode !== 'calendar' && !tutorialVisible}
        chrome={
          <>
            <EventsTabNavBridge />
            <EventScopeChrome
              subpage={optimisticAllEvents ? { kind: 'all-events' } : subpage}
              fromEventId={fromEventId}
              onBack={
                !optimisticAllEvents && subpage.kind !== 'all-events'
                  ? () => popOrFallback(router, ALL_EVENTS_HREF)
                  : undefined
              }
            />
          </>
        }
      >
        <View style={styles.stack}>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: tutorialVisible ? 'none' : 'slide_from_right',
              contentStyle: { flex: 1, backgroundColor: Colors.bg },
            }}
          />
        </View>
      </HomeSubtabPage>
    </View>
  );
}

export default function EventsTabLayout() {
  return (
    <EventScopeNavProvider>
      <EventsTabLayoutInner />
    </EventScopeNavProvider>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: 'transparent' },
  stack: { flex: 1, minHeight: 0 },
}));
