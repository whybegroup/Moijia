import { View } from 'react-native';
import { Colors } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';

export function PublicSearchScreen() {
  return <View style={styles.root} />;
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: Colors.bg },
}));
