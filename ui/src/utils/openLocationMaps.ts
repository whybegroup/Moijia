import { Linking, Platform } from 'react-native';

function encodedQuery(rawQuery: string): string | null {
  const query = rawQuery.trim();
  if (!query) return null;
  return encodeURIComponent(query);
}

export async function openLocationInMaps(rawQuery: string): Promise<void> {
  const encoded = encodedQuery(rawQuery);
  if (!encoded) return;
  const googleWebUrl = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  if (Platform.OS === 'web') {
    await Linking.openURL(googleWebUrl);
    return;
  }
  if (Platform.OS === 'ios') {
    try {
      await Linking.openURL(`http://maps.apple.com/?q=${encoded}`);
      return;
    } catch {
      await Linking.openURL(googleWebUrl);
      return;
    }
  }
  try {
    await Linking.openURL(`geo:0,0?q=${encoded}`);
  } catch {
    await Linking.openURL(googleWebUrl);
  }
}

export async function openLocationInGoogleMaps(rawQuery: string): Promise<void> {
  const encoded = encodedQuery(rawQuery);
  if (!encoded) return;
  const googleWebUrl = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  if (Platform.OS === 'web') {
    await Linking.openURL(googleWebUrl);
    return;
  }
  const googleSchemeUrl = `comgooglemaps://?q=${encoded}`;
  try {
    const canOpenGoogleScheme = await Linking.canOpenURL(googleSchemeUrl);
    await Linking.openURL(canOpenGoogleScheme ? googleSchemeUrl : googleWebUrl);
  } catch {
    await Linking.openURL(googleWebUrl);
  }
}
