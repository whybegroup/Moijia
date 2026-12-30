import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { Colors } from '../../../constants/theme';
import { PollScopeChrome } from '../../../components/pollsScope/PollScopeChrome';
import { PollsTabNavBridge } from '../../../components/pollsScope/PollsTabNavBridge';
import { PollScopeNavProvider, usePollScopeNav } from '../../../components/pollsScope/PollScopeNavContext';
import { pollIdFromPollsTabPathname } from '../../../components/pollsScope/pollIdFromPathname';
import { usePollsTabParentNavigation } from '../../../components/pollsScope/usePollsTabParentNavigation';
import { GroupScopeChrome } from '../../../components/groupScope/GroupScopeChrome';
import { GroupScopeNavProvider } from '../../../components/groupScope/GroupScopeNavContext';
import { groupIdFromPathname } from '../../../components/groupScope/groupIdFromPathname';
import { createThemedStyles } from '../../../constants/createThemedStyles';
import { useTutorial } from '../../../contexts/TutorialContext';
import { useClearHomeStackOnRoot } from '../../../hooks/useClearHomeStackOnRoot';
import { ALL_POLLS_HREF } from '../../../utils/tabBreadcrumbNav';
import { isHomeSubtabRoot } from '../../../utils/homeSubtabs';
import { popOrFallback } from '../../../utils/scopedNav';
import { HomeSubtabPage } from '../../../components/HomeSubtabPager';
import { useAppRouter as useRouter } from '../../../hooks/useAppRouter';

function PollsTabLayoutInner() {
  const pathname = usePathname();
  const router = useRouter();
  const pathnamePollId = pollIdFromPollsTabPathname(pathname);
  const pathnameGroupId = groupIdFromPathname(pathname);
  const { optimisticAllPolls, setOptimisticAllPolls } = usePollScopeNav();
  const { visible: tutorialVisible } = useTutorial();
  const chromePollId = optimisticAllPolls ? null : pathnamePollId;
  const chromeGroupId = optimisticAllPolls ? null : pathnameGroupId;

  useClearHomeStackOnRoot(isHomeSubtabRoot(pathname, 'polls'), ALL_POLLS_HREF);
  usePollsTabParentNavigation();

  useEffect(() => {
    if (pathnamePollId) {
      setOptimisticAllPolls(false);
    }
  }, [pathnamePollId, setOptimisticAllPolls]);

  return (
    <View style={styles.root}>
      <HomeSubtabPage
        tab="polls"
        swipeEnabled={!tutorialVisible}
        chrome={
          <>
            <PollsTabNavBridge />
            {chromeGroupId ? (
              <GroupScopeChrome
                groupId={chromeGroupId}
                onBack={() => popOrFallback(router, ALL_POLLS_HREF)}
              />
            ) : (
              <PollScopeChrome
                pollId={chromePollId}
                onBack={
                  chromePollId ? () => popOrFallback(router, ALL_POLLS_HREF) : undefined
                }
              />
            )}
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

export default function PollsTabLayout() {
  return (
    <PollScopeNavProvider>
      <GroupScopeNavProvider>
        <PollsTabLayoutInner />
      </GroupScopeNavProvider>
    </PollScopeNavProvider>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: 'transparent' },
  stack: { flex: 1, minHeight: 0 },
}));
