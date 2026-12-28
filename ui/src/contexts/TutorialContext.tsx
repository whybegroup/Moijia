import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, type Href } from 'expo-router';
import { useAuth } from './AuthContext';
import { useCurrentUserContext } from './CurrentUserContext';
import { needsEmailVerification } from '../config/firebase';
import { useRouter as useExpoRouter } from 'expo-router';
import { resetNavigationLocks } from '../utils/navigationGuard';
import {
  clearTutorialCompleted,
  isTutorialCompleted,
  parseAccountCreatedAt,
  setTutorialCompleted,
  shouldAutoStartTutorial,
} from '../utils/tutorialPrefs';

export type TutorialTargetId =
  | 'tab-groups'
  | 'tab-events'
  | 'tab-polls'
  | 'tab-posts'
  | 'tab-profile'
  | 'groups-add'
  | 'events-add'
  | 'events-calendar'
  | 'polls-add'
  | 'posts-composer'
  | 'profile-settings';

export type TutorialStep = {
  id: string;
  href: Href;
  target: TutorialTargetId;
  title: string;
  body: string;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'groups-tab',
    href: '/(tabs)/groups',
    target: 'tab-groups',
    title: 'This is the Groups tab.',
    body: 'Start here to create or join the people you plan with. The tabs along the bottom switch between the main parts of Moijia.',
  },
  {
    id: 'groups',
    href: '/(tabs)/groups',
    target: 'groups-add',
    title: 'Create or join a group',
    body: 'Use + to start a new group or join with an invite code. Everything else in the app lives inside a group.',
  },
  {
    id: 'to-events',
    href: '/(tabs)/groups',
    target: 'tab-events',
    title: 'Switch to Events tab',
    body: 'Events show plans from every group you belong to, as a list or a calendar.',
  },
  {
    id: 'events-create',
    href: '/(tabs)/events',
    target: 'events-add',
    title: 'Create a new event',
    body: 'Once you are in a group, use + to add an event. Open an event later to RSVP Going, Maybe, or Not going.',
  },
  {
    id: 'events',
    href: '/(tabs)/events',
    target: 'events-calendar',
    title: 'See events as a list or calendar',
    body: 'Use the list for upcoming plans, or the calendar for day, week, and month.',
  },
  {
    id: 'to-polls',
    href: '/(tabs)/events',
    target: 'tab-polls',
    title: 'Switch to Polls tab',
    body: 'Polls is where the group votes on dates, ranks options, and answers questions.',
  },
  {
    id: 'polls',
    href: '/(tabs)/polls',
    target: 'polls-add',
    title: 'Create a new poll',
    body: 'Once you are in a group, use + to create a poll to pick a date, rank options, or collect answers.',
  },
  {
    id: 'to-posts',
    href: '/(tabs)/polls',
    target: 'tab-posts',
    title: 'Switch to Posts tab',
    body: 'Posts is the group feed for updates, photos, files, reactions, and comments.',
  },
  {
    id: 'posts',
    href: '/(tabs)/posts',
    target: 'posts-composer',
    title: 'Create a new post',
    body: 'Choose a group, then write your post with text, photos, and files to share with the group.',
  },
  {
    id: 'to-profile',
    href: '/(tabs)/posts',
    target: 'tab-profile',
    title: 'Switch to Profile tab',
    body: 'Profile holds your account settings, appearance, time zone, and notifications.',
  },
  {
    id: 'profile',
    href: '/(tabs)/profile',
    target: 'profile-settings',
    title: 'Finish your profile',
    body: 'Change your avatar, display name, confirm your time zone, and pick appearance.',
  },
  {
    id: 'to-groups',
    href: '/(tabs)/profile',
    target: 'tab-groups',
    title: 'Back to Groups',
    body: 'Return to Groups when you want to create a group, join with a code, or open a group.',
  },
  {
    id: 'ready',
    href: '/(tabs)/groups',
    target: 'groups-add',
    title: 'You are ready!',
    body: 'Tap + to create or join your first group. After you are in a group, Events, Polls, and Posts will fill in as people use them.',
  },
];

type TutorialContextType = {
  visible: boolean;
  stepIndex: number;
  stepCount: number;
  step: TutorialStep;
  next: () => void;
  back: () => void;
  skip: () => void;
  replay: () => void;
};

const fallbackTutorial: TutorialContextType = {
  visible: false,
  stepIndex: 0,
  stepCount: TUTORIAL_STEPS.length,
  step: TUTORIAL_STEPS[0],
  next: () => {},
  back: () => {},
  skip: () => {},
  replay: () => {},
};

const TutorialContext = createContext<TutorialContextType>(fallbackTutorial);

export function useTutorial(): TutorialContextType {
  return useContext(TutorialContext);
}

function isSignedInAppPath(pathname: string): boolean {
  const normalized = pathname.replace(/^\/\(tabs\)/, '') || '/';
  return /^\/(groups|events|polls|posts|profile)(\/|$)/.test(normalized);
}

function isAuthPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '' ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/verify-email')
  );
}

function isBlockingPath(pathname: string): boolean {
  return (
    pathname.startsWith('/join/') ||
    pathname.startsWith('/event/') ||
    pathname.startsWith('/poll/') ||
    pathname.startsWith('/create-') ||
    pathname.startsWith('/groups/')
  );
}

function tabFromPath(pathname: string): string | null {
  const normalized = pathname.replace(/^\/\(tabs\)/, '') || '/';
  const match = normalized.match(/^\/(groups|events|polls|posts|profile)(?:\/|$)/);
  return match?.[1] ?? null;
}

function tabFromHref(href: Href): string | null {
  const match = String(href).match(/\/(groups|events|polls|posts|profile)(?:\/|$)/);
  return match?.[1] ?? null;
}

function isOnTabRoot(pathname: string, tab: string): boolean {
  const normalized = pathname.replace(/^\/\(tabs\)/, '') || '/';
  return normalized === `/${tab}`;
}

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const { user: firebaseUser, loading: authLoading } = useAuth();
  const { userId, user, loading: userLoading } = useCurrentUserContext();
  const pathname = usePathname();
  const router = useExpoRouter();

  const [visible, setVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const decidedForUser = useRef<string | null>(null);
  const replayRequested = useRef(false);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const navigateIfNeeded = useCallback(
    (href: Href) => {
      const tab = tabFromHref(href);
      if (tab && isOnTabRoot(pathnameRef.current, tab)) return;
      if (tab && tabFromPath(pathnameRef.current) === tab) return;
      resetNavigationLocks();
      router.replace(href);
    },
    [router],
  );

  const signedIn =
    !!firebaseUser && !needsEmailVerification(firebaseUser) && !!userId && !!user;

  const finish = useCallback(async () => {
    setVisible(false);
    setStepIndex(0);
    if (userId) await setTutorialCompleted(userId);
  }, [userId]);

  const goToStep = useCallback(
    (index: number) => {
      const next = Math.max(0, Math.min(index, TUTORIAL_STEPS.length - 1));
      setStepIndex(next);
      navigateIfNeeded(TUTORIAL_STEPS[next].href);
    },
    [navigateIfNeeded],
  );

  const next = useCallback(() => {
    if (stepIndex >= TUTORIAL_STEPS.length - 1) {
      void finish();
      navigateIfNeeded('/(tabs)/groups');
      return;
    }
    goToStep(stepIndex + 1);
  }, [finish, goToStep, navigateIfNeeded, stepIndex]);

  const back = useCallback(() => {
    if (stepIndex <= 0) return;
    goToStep(stepIndex - 1);
  }, [goToStep, stepIndex]);

  const skip = useCallback(() => {
    void finish();
  }, [finish]);

  const replay = useCallback(() => {
    if (!signedIn) return;
    replayRequested.current = true;
    decidedForUser.current = userId;
    setStepIndex(0);
    setVisible(true);
    if (userId) void clearTutorialCompleted(userId);
    navigateIfNeeded('/(tabs)/groups');
  }, [navigateIfNeeded, signedIn, userId]);

  useEffect(() => {
    if (!firebaseUser || !userId) {
      decidedForUser.current = null;
      replayRequested.current = false;
      setVisible(false);
      setStepIndex(0);
    }
  }, [firebaseUser, userId]);

  useEffect(() => {
    if (authLoading || userLoading) return;
    if (!signedIn || !userId || !user || !firebaseUser) return;
    if (replayRequested.current) return;
    if (decidedForUser.current === userId) return;
    if (!isSignedInAppPath(pathname) || isBlockingPath(pathname) || isAuthPath(pathname)) return;

    let cancelled = false;
    void (async () => {
      const completed = await isTutorialCompleted(userId);
      if (cancelled) return;
      decidedForUser.current = userId;
      const createdAtMs = parseAccountCreatedAt(
        user.createdAt,
        firebaseUser.metadata?.creationTime,
      );
      if (shouldAutoStartTutorial({ completed, createdAtMs })) {
        setStepIndex(0);
        setVisible(true);
        navigateIfNeeded('/(tabs)/groups');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    userLoading,
    signedIn,
    firebaseUser,
    userId,
    user,
    pathname,
    navigateIfNeeded,
  ]);

  useEffect(() => {
    if (!visible) return;
    if (!signedIn || isAuthPath(pathname) || isBlockingPath(pathname)) {
      setVisible(false);
    }
  }, [pathname, signedIn, visible]);

  const value = useMemo<TutorialContextType>(
    () => ({
      visible: visible && signedIn && !isAuthPath(pathname),
      stepIndex,
      stepCount: TUTORIAL_STEPS.length,
      step: TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0],
      next,
      back,
      skip,
      replay,
    }),
    [visible, signedIn, pathname, stepIndex, next, back, skip, replay],
  );

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
}
