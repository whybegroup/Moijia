import { useLocalSearchParams } from 'expo-router';
import { PollDetailScreen } from '../../../../components/PollDetailScreen';
import { firstSearchParam } from '../../../../utils/navigationReturn';
import { usePollScopeNav } from '../../../../components/pollsScope/PollScopeNavContext';

export default function SearchPollDetailRoute() {
  const params = useLocalSearchParams<{ pollId: string; returnTo?: string | string[] }>();
  const pollId = firstSearchParam(params.pollId);
  const returnTo = firstSearchParam(params.returnTo);
  const pollsTabNav = usePollScopeNav();
  if (!pollId) return null;
  return (
    <PollDetailScreen variant="polls" pollId={pollId} returnToParam={returnTo} pollsTabNav={pollsTabNav} />
  );
}
