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

function EventsTabLayoutInner() {
  const pathname = usePathname();
  const subpage = useEventSubpage();
  const { optimisticAllEvents, setOptimisticAllEvents, fromEventId } = useEventScopeNav();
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
      <EventsTabNavBridge />
      <EventScopeChrome 
        subpage={optimisticAllEvents ? { kind: 'all-events' } : subpage} 
        fromEventId={fromEventId}
      />
      <View style={styles.stack}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: tutorialVisible ? 'none' : 'slide_from_right',
            contentStyle: { flex: 1, backgroundColor: Colors.bg },
          }}
        />
      </View>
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
  root: { flex: 1, backgroundColor: Colors.bg },
  stack: { flex: 1, minHeight: 0 },
}));
