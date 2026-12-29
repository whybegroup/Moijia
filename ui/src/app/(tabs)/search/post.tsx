import { useLocalSearchParams } from 'expo-router';
import { GroupForumView } from '../../../components/GroupForumView';
import { firstSearchParam } from '../../../utils/navigationReturn';

export default function SearchPostRoute() {
  const params = useLocalSearchParams<{
    groupId?: string | string[];
    postId?: string | string[];
  }>();
  const groupId = firstSearchParam(params.groupId);
  const focusPostId = firstSearchParam(params.postId);
  if (!groupId) return null;
  return <GroupForumView groupId={groupId} focusPostId={focusPostId ?? undefined} />;
}
