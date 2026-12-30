import { View, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { Colors } from '../../../constants/theme';
import { PostsChrome } from '../../../components/PostsChrome';
import { createThemedStyles } from '../../../constants/createThemedStyles';
import { useTutorial } from '../../../contexts/TutorialContext';
import { HomeSubtabPage } from '../../../components/HomeSubtabPager';

export default function PostsTabLayout() {
  const { visible: tutorialVisible } = useTutorial();

  return (
    <View style={styles.root}>
      <HomeSubtabPage tab="posts" swipeEnabled={!tutorialVisible} chrome={<PostsChrome />}>
        <View style={styles.stack}>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: tutorialVisible ? 'none' : 'slide_from_right',
              contentStyle: { flex: 1, backgroundColor: Colors.bg },
            }}
            initialRouteName="index"
          />
        </View>
      </HomeSubtabPage>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: 'transparent' },
  stack: { flex: 1, minHeight: 0 },
}));
