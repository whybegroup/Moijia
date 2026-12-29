import { useEffect } from 'react';
import { useNavigation, type Href } from 'expo-router';
import { useAppRouter as useRouter } from './useAppRouter';

/** When a Home list root is focused, drop any inner screens still under it. */
export function useClearHomeStackOnRoot(isRoot: boolean, rootHref: Href) {
  const navigation = useNavigation();
  const router = useRouter();

  useEffect(() => {
    if (!isRoot) return;
    const state = navigation.getState();
    if (!state || typeof state.index !== 'number' || state.index <= 0) return;
    router.dismissTo(rootHref);
  }, [isRoot, rootHref, navigation, router]);
}
