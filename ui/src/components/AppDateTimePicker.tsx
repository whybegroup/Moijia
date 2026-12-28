import { Platform } from 'react-native';
import DateTimePicker, {
  type AndroidNativeProps,
  type IOSNativeProps,
} from '@react-native-community/datetimepicker';
import { Colors } from '../constants/theme';
import { useTheme } from '../contexts/ThemeContext';

type Props = IOSNativeProps | AndroidNativeProps;

export default function AppDateTimePicker(props: Props) {
  const { scheme } = useTheme();
  if (Platform.OS === 'ios') {
    return <DateTimePicker {...props} themeVariant={scheme} accentColor={Colors.accent} />;
  }
  return <DateTimePicker {...props} />;
}
