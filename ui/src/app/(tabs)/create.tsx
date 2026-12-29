import { Redirect } from 'expo-router';

/** Create is an action button, not a destination. */
export default function CreateTabScreen() {
  return <Redirect href="/(tabs)/groups" />;
}
