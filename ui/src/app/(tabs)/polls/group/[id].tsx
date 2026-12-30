import { useLocalSearchParams } from 'expo-router';
import { EventGroupDetailView } from '../../../../components/EventGroupDetailView';
import { firstSearchParam } from '../../../../utils/navigationReturn';

export default function PollsTabGroupDetailRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const groupId = firstSearchParam(params.id);
  if (!groupId) return null;
  return <EventGroupDetailView groupId={groupId} />;
}
