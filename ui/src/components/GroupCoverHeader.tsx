import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Shadows } from '../constants/theme';
import { createThemedStyles } from '../constants/createThemedStyles';
import { getGroupColor, groupAvatarBorderRadius, groupColorWithOpacity } from '../utils/helpers';
import { GroupAvatar } from './GroupAvatar';
import { ResolvableImage } from './ResolvableImage';

const AVATAR_SIZE = 84;
const AVATAR_RING = 3;
const AVATAR_OVERHANG = 22;
const INSET = 20;

type GroupCoverHeaderProps = {
  coverUrl?: string | null;
  themeHex: string;
  name: string;
  seed?: string | null;
  thumbnail?: string | null;
  onPressCover?: () => void;
  /** Shows an edit badge on the avatar. */
  onPressAvatar?: () => void;
  /** Controls pinned to the bottom-right of the cover. */
  coverActions?: ReactNode;
};

/** Full-width group cover photo with the avatar overlapping its bottom-left corner. */
export function GroupCoverHeader({
  coverUrl,
  themeHex,
  name,
  seed,
  thumbnail,
  onPressCover,
  onPressAvatar,
  coverActions,
}: GroupCoverHeaderProps) {
  const { width } = useWindowDimensions();
  const coverHeight = Math.round(Math.min(260, Math.max(160, width * 0.5)));
  const palette = getGroupColor(themeHex);
  const radius = groupAvatarBorderRadius(AVATAR_SIZE);

  const cover = coverUrl ? (
    <ResolvableImage key={coverUrl} storedUrl={coverUrl} style={styles.coverImage} resizeMode="cover" />
  ) : null;

  const avatar = (
    <View style={[styles.avatarRing, { borderRadius: radius + AVATAR_RING }]}>
      <View style={[styles.avatarClip, { borderRadius: radius, backgroundColor: palette.row }]}>
        <GroupAvatar seed={seed ?? undefined} thumbnail={thumbnail} name={name} size={AVATAR_SIZE} />
      </View>
    </View>
  );

  return (
    <View>
      <View style={[styles.cover, { height: coverHeight, backgroundColor: groupColorWithOpacity(themeHex, 0.28) }]}>
        {cover && onPressCover ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onPressCover}
            accessibilityRole="button"
            accessibilityLabel="View cover photo"
          >
            {cover}
          </Pressable>
        ) : (
          cover
        )}
      </View>
      <View style={styles.avatarRow} pointerEvents="box-none">
        {onPressAvatar ? (
          <TouchableOpacity
            onPress={onPressAvatar}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Choose group avatar"
          >
            {avatar}
            <View style={styles.avatarBadge}>
              <Ionicons name="pencil" size={13} color={Colors.accentFg} />
            </View>
          </TouchableOpacity>
        ) : (
          avatar
        )}
        {coverActions ? <View style={styles.coverActions}>{coverActions}</View> : null}
      </View>
    </View>
  );
}

const styles = createThemedStyles(() => ({
  cover: { width: '100%', overflow: 'hidden' },
  coverImage: { width: '100%', height: '100%' },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: INSET,
    marginTop: -(AVATAR_SIZE + AVATAR_RING * 2 - AVATAR_OVERHANG),
  },
  avatarRing: {
    padding: AVATAR_RING,
    backgroundColor: Colors.bg,
    ...Shadows.md,
  },
  avatarClip: { width: AVATAR_SIZE, height: AVATAR_SIZE, overflow: 'hidden' },
  avatarBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.bg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverActions: { marginBottom: AVATAR_OVERHANG + 12 },
}));
