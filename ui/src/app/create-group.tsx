import { useState, useRef, useMemo, useCallback, useEffect, useLayoutEffect } from 'react';
import * as Crypto from 'expo-crypto';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useLocalSearchParams, type Href } from 'expo-router';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { useGuardedPress } from '../hooks/useGuardedPress';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { Colors, Fonts, Radius } from '../constants/theme';
import { getDefaultGroupThemeFromName } from '../utils/helpers';
import { NavBar, Field, formSectionTitleStyle, Toggle } from '../components/ui';
import { EventFormPopoverChrome } from '../components/EventFormPopoverChrome';
import { KeyboardSafeScrollView } from '../components/KeyboardSafeScrollView';
import { useClearParentGroup, useCreateGroup, useGroup, useGroupHierarchy, useGroupMemberColor, useUpdateGroup } from '../hooks/api/useGroups';
import { useOwnedGroupQuota } from '../hooks/api/useUsers';
import { useAuth } from '../contexts/AuthContext';
import { GROUP_TIERS, type GroupSizeTier } from '../utils/groupTiers';
import {
  GROUP_CATEGORIES,
  GROUP_CATEGORY_MAX,
  GROUP_KEYWORD_LEN,
  GROUP_KEYWORD_MAX,
  GROUP_LOCATION_MAX,
} from '../constants/groupCategories';
import { addKeywords } from '../utils/keywords';
import { useLocationSuggestions } from '../hooks/useLocationSuggestions';
import { LocationSuggestionCard } from '../components/LocationSuggestionCard';
import { resolvePlaceSuggestionDetails } from '../utils/locationSuggestions';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { GroupCoverHeader } from '../components/GroupCoverHeader';
import { AvatarPickerModal } from '../components/AvatarPickerModal';
import type { PendingAvatarFile } from '../services/pickAndUploadImage';
import { uploadPendingAvatarFile } from '../services/pickAndUploadImage';
import { pickAndUploadGroupCover } from '../services/pickAndUploadImage';
import { isVideoFileUrl } from '../utils/fileKind';
import { AddImageButton } from '../components/AddImageButton';
import { ResolvableImage } from '../components/ResolvableImage';
import { firstSearchParam, parseReturnToParam } from '../utils/navigationReturn';
import { ApiError, GroupInput, GroupUpdate } from '@moijia/client';
import {
  clearTrackedUploads,
  deleteTrackedUploadIfNeeded,
  discardTrackedUploads,
  trackManagedUploadUrl,
} from '../services/managedUploadDelete';
import { confirmDestructive } from '../utils/confirmDestructive';
import { createThemedStyles } from '../constants/createThemedStyles';

const DEFAULT_AVATAR_SEED = 'auto';
const DEFAULT_REQUIRE_APPROVAL = true;
const DESC_MAX_LENGTH = 500;

const SIZE_OPTIONS: GroupSizeTier[] = ['small', 'medium', 'large'];

function groupSizeInput(tier: GroupSizeTier): GroupInput.sizeTier {
  if (tier === 'large') return GroupInput.sizeTier.LARGE;
  if (tier === 'small') return GroupInput.sizeTier.SMALL;
  return GroupInput.sizeTier.MEDIUM;
}

function serializeGroupForm(args: {
  name: string;
  desc: string;
  seed: string;
  thumbnail: string | null;
  coverPhotos: string[];
  requireApprovalToJoin: boolean;
  sizeTier: GroupSizeTier | null;
  parentInviteCode: string;
  location: string;
  locationName: string;
  locationAddress: string;
  latitude: number | null;
  longitude: number | null;
  category: string;
  keywords: string[];
  keywordInput: string;
  isPublic: boolean;
}): string {
  return JSON.stringify({
    name: args.name,
    desc: args.desc,
    seed: args.seed,
    thumbnail: args.thumbnail,
    coverPhotos: args.coverPhotos,
    requireApprovalToJoin: args.requireApprovalToJoin,
    sizeTier: args.sizeTier,
    parentInviteCode: args.parentInviteCode,
    location: args.location,
    locationName: args.locationName,
    locationAddress: args.locationAddress,
    latitude: args.latitude,
    longitude: args.longitude,
    category: args.category,
    keywords: args.keywords,
    keywordInput: args.keywordInput,
    isPublic: args.isPublic,
  });
}


export default function CreateGroupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTo?: string | string[]; editId?: string | string[] }>();
  const editId = firstSearchParam(params.editId);
  const isEditing = !!editId;
  const groupReturnTo = parseReturnToParam(firstSearchParam(params.returnTo));
  const { user } = useAuth();
  const { userId: currentUserId } = useCurrentUserContext();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup(editId ?? '', currentUserId ?? '');
  const clearParent = useClearParentGroup(editId ?? '', currentUserId ?? '');
  const { data: hierarchy } = useGroupHierarchy(editId ?? '', currentUserId ?? '', {
    enabled: isEditing && !!currentUserId,
  });
  const actorIdForQuota = (currentUserId ?? user?.uid ?? '').trim();
  const { data: groupQuota, refetch: refetchQuota } = useOwnedGroupQuota(actorIdForQuota);
  const isEnterprise = groupQuota?.canChooseGroupSize === true;
  const { data: editingGroup } = useGroup(editId ?? '', currentUserId ?? '', { enabled: isEditing });
  const [newGroupId] = useState(() => Crypto.randomUUID());
  const groupId = editId ?? newGroupId;
  const hydratedEditRef = useRef(false);

  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftSeed, setDraftSeed] = useState('');
  const [draftThumbnail, setDraftThumbnail] = useState<string | null>(null);
  const [draftCoverPhotos, setDraftCoverPhotos] = useState<string[]>([]);
  const [coverPhotoBusy, setCoverPhotoBusy] = useState(false);
  const sessionUploadsRef = useRef(new Set<string>());
  const { data: memberColorData } = useGroupMemberColor(editId ?? '', currentUserId ?? '');
  const [requireApprovalToJoin, setRequireApprovalToJoin] = useState(DEFAULT_REQUIRE_APPROVAL);
  const [draftLocation, setDraftLocation] = useState('');
  const [draftLocationPicked, setDraftLocationPicked] = useState(false);
  const [draftLocationName, setDraftLocationName] = useState('');
  const [draftLocationAddress, setDraftLocationAddress] = useState('');
  const [draftLatitude, setDraftLatitude] = useState<number | null>(null);
  const [draftLongitude, setDraftLongitude] = useState<number | null>(null);
  const [draftCategory, setDraftCategory] = useState('');
  const [draftKeywords, setDraftKeywords] = useState<string[]>([]);
  const [draftKeywordInput, setDraftKeywordInput] = useState('');
  const [draftIsPublic, setDraftIsPublic] = useState(false);
  const [draftSize, setDraftSize] = useState<GroupSizeTier>('medium');
  const [draftParentInviteCode, setDraftParentInviteCode] = useState('');
  const [formBaselineSerialized, setFormBaselineSerialized] = useState<string | null>(null);
  const valid = !!draftName.trim();
  const savePending = createGroup.isPending || updateGroup.isPending;
  const saveBlocked = !valid || savePending || coverPhotoBusy;

  useEffect(() => {
    if (!isEditing || !editingGroup || hydratedEditRef.current) return;
    setDraftName(editingGroup.name ?? '');
    setDraftDesc(editingGroup.desc ?? '');
    setDraftSeed(editingGroup.avatarSeed ?? editingGroup.name ?? '');
    setDraftThumbnail(editingGroup.thumbnail ?? null);
    setDraftCoverPhotos(editingGroup.coverPhotos ?? []);
    setRequireApprovalToJoin(
      editingGroup.requireApprovalToJoin == null
        ? DEFAULT_REQUIRE_APPROVAL
        : !!editingGroup.requireApprovalToJoin
    );
    setDraftLocation(editingGroup.location ?? '');
    setDraftLocationPicked(!!(editingGroup.locationName || editingGroup.locationAddress));
    setDraftLocationName(editingGroup.locationName ?? '');
    setDraftLocationAddress(editingGroup.locationAddress ?? '');
    setDraftLatitude(editingGroup.latitude ?? null);
    setDraftLongitude(editingGroup.longitude ?? null);
    setDraftCategory(editingGroup.category ?? '');
    setDraftKeywords(editingGroup.keywords ?? []);
    setDraftKeywordInput('');
    setDraftIsPublic(!!editingGroup.isPublic);
    if (editingGroup.sizeTier === 'small' || editingGroup.sizeTier === 'medium' || editingGroup.sizeTier === 'large') {
      setDraftSize(editingGroup.sizeTier);
    }
    hydratedEditRef.current = true;
    setFormBaselineSerialized(null);
  }, [editingGroup, isEditing]);

  const currentFormSerialized = useMemo(
    () =>
      serializeGroupForm({
        name: draftName,
        desc: draftDesc,
        seed: draftSeed,
        thumbnail: draftThumbnail,
        coverPhotos: draftCoverPhotos,
        requireApprovalToJoin,
        sizeTier: draftSize,
        parentInviteCode: draftParentInviteCode.trim(),
        location: draftLocation,
        locationName: draftLocationName,
        locationAddress: draftLocationAddress,
        latitude: draftLatitude,
        longitude: draftLongitude,
        category: draftCategory,
        keywords: draftKeywords,
        keywordInput: draftKeywordInput,
        isPublic: draftIsPublic,
      }),
    [
      draftName,
      draftDesc,
      draftSeed,
      draftThumbnail,
      draftCoverPhotos,
      requireApprovalToJoin,
      draftSize,
      draftParentInviteCode,
      draftLocation,
      draftLocationName,
      draftLocationAddress,
      draftLatitude,
      draftLongitude,
      draftCategory,
      draftKeywords,
      draftKeywordInput,
      draftIsPublic,
    ]
  );

  useLayoutEffect(() => {
    if (formBaselineSerialized != null) return;
    if (isEditing && !hydratedEditRef.current) return;
    setFormBaselineSerialized(currentFormSerialized);
  }, [formBaselineSerialized, currentFormSerialized, isEditing]);

  const createFormDirty = useMemo(() => {
    if (formBaselineSerialized == null) return false;
    return currentFormSerialized !== formBaselineSerialized;
  }, [formBaselineSerialized, currentFormSerialized]);

  const {
    suggestions: locationSuggestions,
    suggesting: locationSuggesting,
    suggestionError: locationSuggestionError,
    panelOpen: locationSuggestionPanelOpen,
    clearSuggestions: clearLocationSuggestions,
  } = useLocationSuggestions(draftLocation);

  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const pendingAvatarFileRef = useRef<PendingAvatarFile | null>(null);
  const createAvatarSnapshotRef = useRef<{ thumbnail: string | null; seed: string } | null>(null);

  const openAvatarPicker = () => {
    createAvatarSnapshotRef.current = { thumbnail: draftThumbnail, seed: draftSeed };
    setShowAvatarPicker(true);
  };

  const closeAvatarPicker = () => {
    const snap = createAvatarSnapshotRef.current;
    if (snap) {
      setDraftThumbnail(snap.thumbnail);
      setDraftSeed(snap.seed);
    }
    const p = pendingAvatarFileRef.current;
    if (p?.kind === 'web') URL.revokeObjectURL(p.objectUrl);
    pendingAvatarFileRef.current = null;
    setShowAvatarPicker(false);
  };

  const saveAvatarPicker = () => {
    // Don't restore snapshot - keep the changes
    setShowAvatarPicker(false);
  };

  // The first photo is the cover; any others are kept from groups that had several.
  const replaceCover = (url: string) => {
    const prev = draftCoverPhotos[0];
    if (prev && prev !== url) deleteTrackedUploadIfNeeded(user?.uid, sessionUploadsRef.current, prev);
    setDraftCoverPhotos((list) => [url, ...list.slice(1).filter((u) => u !== url)]);
  };

  const uploadCover = async (source: 'library' | 'camera') => {
    if (!user?.uid || coverPhotoBusy) return;
    setCoverPhotoBusy(true);
    try {
      const url = await pickAndUploadGroupCover(user.uid, source, { groupId });
      if (url) {
        trackManagedUploadUrl(sessionUploadsRef.current, url);
        replaceCover(url);
      }
    } finally {
      setCoverPhotoBusy(false);
    }
  };

  const setCoverFromLink = (url: string) => {
    const clean = url.trim();
    if (!clean) return;
    if (isVideoFileUrl(clean)) {
      Toast.show({ type: 'error', text1: 'Please use an image link for the cover photo' });
      return;
    }
    replaceCover(clean);
  };

  const removeDraftCoverPhoto = (url: string) => {
    setDraftCoverPhotos((prev) => prev.filter((u) => u !== url));
    deleteTrackedUploadIfNeeded(user?.uid, sessionUploadsRef.current, url);
  };

  const handleBack = useCallback(() => {
    if (Platform.OS !== 'web' && router.canGoBack()) {
      router.back();
      return;
    }
    if (groupReturnTo) {
      router.replace(groupReturnTo as Href);
      return;
    }
    router.push('/(tabs)/groups');
  }, [router, groupReturnTo]);

  const requestClose = useCallback(() => {
    const leave = () => {
      discardTrackedUploads(user?.uid, sessionUploadsRef.current);
      handleBack();
    };
    if (!createFormDirty) {
      leave();
      return;
    }
    const message = 'Discard your changes?';
    if (Platform.OS === 'web') {
      if (window.confirm(message)) leave();
      return;
    }
    Alert.alert('Discard changes?', message, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  }, [createFormDirty, handleBack, user?.uid]);

  const guardedRequestClose = useGuardedPress(requestClose);

  const handleSubmit = useGuardedPress(async () => {
    if (!valid || !user) return;
    const actorId = (currentUserId ?? user.uid ?? '').trim();
    if (!actorId) {
      Alert.alert('Error', 'Missing user id. Please sign in again and retry.');
      return;
    }
    const keywords = addKeywords(draftKeywords, draftKeywordInput);

    try {
      let thumbnail = draftThumbnail;
      if (pendingAvatarFileRef.current) {
        const p = pendingAvatarFileRef.current;
        thumbnail = await uploadPendingAvatarFile(user.uid, p, { groupId });
        if (p.kind === 'web') URL.revokeObjectURL(p.objectUrl);
        pendingAvatarFileRef.current = null;
        setDraftThumbnail(thumbnail);
      }

      if (isEditing && editId) {
        await updateGroup.mutateAsync({
          name: draftName.trim(),
          desc: draftDesc.trim(),
          thumbnail,
          coverPhotos: draftCoverPhotos,
          avatarSeed: draftSeed || draftName.trim() || undefined,
          requireApprovalToJoin,
          location: draftLocation.trim() || null,
          locationName: draftLocation.trim() && draftLocationPicked ? draftLocationName.trim() || null : null,
          locationAddress: draftLocation.trim() && draftLocationPicked ? draftLocationAddress.trim() || null : null,
          latitude: draftLocation.trim() ? draftLatitude : null,
          longitude: draftLocation.trim() ? draftLongitude : null,
          category: draftCategory.trim() || null,
          keywords,
          isPublic: draftIsPublic,
          ...(isEnterprise ? { sizeTier: groupSizeInput(draftSize) as GroupUpdate.sizeTier } : {}),
          ...(draftParentInviteCode.trim()
            ? { parentInviteCode: draftParentInviteCode.trim() }
            : {}),
          updatedBy: actorId,
        });
        clearTrackedUploads(sessionUploadsRef.current);
        Toast.show({ type: 'success', text1: 'Group updated' });
        handleBack();
        return;
      }

      const quota = groupQuota ?? (await refetchQuota()).data;
      if (quota?.createLimitMessage) {
        Alert.alert('Group limit reached', quota.createLimitMessage);
        return;
      }

      await createGroup.mutateAsync({
        id: groupId,
        name: draftName.trim(),
        desc: draftDesc.trim(),
        thumbnail,
        coverPhotos: draftCoverPhotos,
        ownerId: actorId,
        avatarSeed: draftSeed || draftName.trim() || undefined,
        createdBy: actorId,
        adminIds: [actorId],
        memberIds: [actorId],
        requireApprovalToJoin,
        location: draftLocation.trim() || null,
        locationName: draftLocation.trim() && draftLocationPicked ? draftLocationName.trim() || null : null,
        locationAddress: draftLocation.trim() && draftLocationPicked ? draftLocationAddress.trim() || null : null,
        latitude: draftLocation.trim() ? draftLatitude : null,
        longitude: draftLocation.trim() ? draftLongitude : null,
        category: draftCategory.trim() || null,
        keywords,
        isPublic: draftIsPublic,
        ...(isEnterprise ? { sizeTier: groupSizeInput(draftSize) } : {}),
        ...(draftParentInviteCode.trim()
          ? { parentInviteCode: draftParentInviteCode.trim() }
          : {}),
      });

      clearTrackedUploads(sessionUploadsRef.current);
      handleBack();
    } catch (e) {
      let message = isEditing
        ? 'Failed to update group. Please try again.'
        : 'Failed to create group. Please try again.';
      if (e instanceof ApiError) {
        const body = e.body as { error?: string; message?: string } | undefined;
        message = (body?.error || body?.message || e.message || message).trim() || message;
      } else if (e instanceof Error && e.message) {
        message = e.message;
      }
      Alert.alert('Error', message);
    }
  }, { disabled: saveBlocked || !user });

  const coverUrl = draftCoverPhotos[0] ?? null;
  const extraPhotos = draftCoverPhotos.slice(1);
  const canEditCover = !isEditing || editingGroup?.membershipStatus === 'admin';
  const themeName = draftName.trim() || 'Group';
  const themeHex = memberColorData?.colorHex || getDefaultGroupThemeFromName(themeName);
  const navTitle = isEditing ? 'Edit Group' : 'New Group';

  return (
    <>
      <EventFormPopoverChrome onClose={guardedRequestClose}>
        <View style={styles.inner}>
          <NavBar
            title={navTitle}
            onClose={guardedRequestClose}
            right={
              <TouchableOpacity
                onPress={() => void handleSubmit()}
                disabled={saveBlocked}
                style={[styles.headerBtn, saveBlocked && styles.headerBtnDis]}
              >
                {savePending ? (
                  <ActivityIndicator size="small" color={Colors.accentFg} />
                ) : (
                  <Text style={[styles.headerBtnText, !valid && { color: Colors.textMuted }]} numberOfLines={1}>
                    {isEditing ? 'Save' : 'Create'}
                  </Text>
                )}
              </TouchableOpacity>
            }
          />

          <KeyboardSafeScrollView
            contentContainerStyle={{ paddingBottom: 100, width: '100%', alignSelf: 'stretch' }}
            showsVerticalScrollIndicator={false}
          >
            <GroupCoverHeader
              coverUrl={coverUrl}
              themeHex={themeHex}
              name={themeName}
              seed={draftSeed || DEFAULT_AVATAR_SEED}
              thumbnail={draftThumbnail}
              onPressAvatar={openAvatarPicker}
              coverActions={
                canEditCover ? (
                  <AddImageButton
                    overlay
                    photoOnly
                    label={coverPhotoBusy ? 'Uploading…' : coverUrl ? 'Change cover' : 'Add cover photo'}
                    optionsModalTitle="Cover photo"
                    linkModalTitle="Insert image link"
                    busy={coverPhotoBusy}
                    disabled={savePending}
                    onTakePhoto={() => uploadCover('camera')}
                    onChooseFromLibrary={() => uploadCover('library')}
                    onInsertLink={setCoverFromLink}
                    onRemove={coverUrl ? () => removeDraftCoverPhoto(coverUrl) : undefined}
                  />
                ) : undefined
              }
            />

            <View style={styles.formBody}>
              <Field label="Group name" required>
                <TextInput
                  value={draftName}
                  onChangeText={(text) => {
                    setDraftName(text);
                    if (text) {
                      setDraftSeed(text);
                    } else {
                      setDraftSeed(DEFAULT_AVATAR_SEED);
                    }
                  }}
                  placeholder="e.g. Weekend hikers"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.input}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </Field>

              <Field label="Description">
                <View style={styles.descBox}>
                  <TextInput
                    value={draftDesc}
                    onChangeText={setDraftDesc}
                    placeholder="What is this group about?"
                    placeholderTextColor={Colors.textMuted}
                    multiline
                    numberOfLines={5}
                    maxLength={DESC_MAX_LENGTH}
                    style={styles.descInput}
                  />
                  <View style={styles.descToolbar}>
                    <Text style={{ fontSize: 11, color: Colors.textMuted }}>
                      {draftDesc.length}/{DESC_MAX_LENGTH}
                    </Text>
                  </View>
                </View>
              </Field>

              <Field label="Location">
                <View style={styles.locationInputWrap}>
                  <TextInput
                    value={draftLocation}
                    onChangeText={(text) => {
                      setDraftLocation(text);
                      setDraftLocationPicked(false);
                      setDraftLocationName('');
                      setDraftLocationAddress('');
                      setDraftLatitude(null);
                      setDraftLongitude(null);
                    }}
                    placeholder="Optional city or place"
                    placeholderTextColor={Colors.textMuted}
                    style={[styles.input, draftLocation.length > 0 && styles.locationInputWithClear]}
                    maxLength={GROUP_LOCATION_MAX}
                    autoCapitalize="words"
                  />
                  {draftLocation.length > 0 ? (
                    <TouchableOpacity
                      style={styles.locationClearBtn}
                      onPress={() => {
                        setDraftLocation('');
                        setDraftLocationPicked(false);
                        setDraftLocationName('');
                        setDraftLocationAddress('');
                        setDraftLatitude(null);
                        setDraftLongitude(null);
                        clearLocationSuggestions();
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityLabel="Clear location"
                    >
                      <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>
                {locationSuggestionPanelOpen ? (
                  <LocationSuggestionCard
                    typed={draftLocation}
                    suggestions={locationSuggestions}
                    suggesting={locationSuggesting}
                    suggestionError={locationSuggestionError}
                    showAsEntered={!draftLocationPicked}
                    onPickAsEntered={(typed) => {
                      setDraftLocation(typed);
                      setDraftLocationPicked(false);
                      setDraftLocationName('');
                      setDraftLocationAddress('');
                      setDraftLatitude(null);
                      setDraftLongitude(null);
                      clearLocationSuggestions();
                    }}
                    onPickSuggestion={(s) => {
                      void (async () => {
                        const resolved = await resolvePlaceSuggestionDetails(s);
                        setDraftLocation(resolved.label.slice(0, GROUP_LOCATION_MAX));
                        setDraftLocationPicked(true);
                        setDraftLocationName(resolved.name);
                        setDraftLocationAddress(resolved.address);
                        setDraftLatitude(resolved.latitude ?? null);
                        setDraftLongitude(resolved.longitude ?? null);
                        clearLocationSuggestions();
                      })();
                    }}
                  />
                ) : null}
              </Field>

              <Field label="Category">
                <ScrollView
                  horizontal
                  nestedScrollEnabled
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.categoryRow}
                >
                  {GROUP_CATEGORIES.map((category) => {
                    const selected = draftCategory.trim().toLowerCase() === category.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={category}
                        onPress={() => setDraftCategory(selected ? '' : category)}
                        style={[styles.sizeChip, selected && styles.sizeChipSelected]}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text style={[styles.sizeChipText, selected && styles.sizeChipTextSelected]}>
                          {category}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TextInput
                  value={draftCategory}
                  onChangeText={setDraftCategory}
                  placeholder="Or enter your own category"
                  placeholderTextColor={Colors.textMuted}
                  style={[styles.input, { marginTop: 10 }]}
                  maxLength={GROUP_CATEGORY_MAX}
                  autoCapitalize="words"
                />
              </Field>

              {canEditCover && extraPhotos.length > 0 ? (
                <View style={styles.photosSection}>
                  <Text style={formSectionTitleStyle}>Other photos · {extraPhotos.length}</Text>
                  <Text style={styles.photosHint}>Tap a photo to use it as the cover.</Text>
                  <View style={styles.photosCard}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 8, padding: 10 }}
                    >
                      {extraPhotos.map((uri, i) => (
                        <View key={`${uri}-${i}`} style={{ position: 'relative' }}>
                          <TouchableOpacity
                            onPress={() =>
                              setDraftCoverPhotos((prev) => prev.map((u, idx) => (idx === 0 ? uri : idx === i + 1 ? prev[0] : u)))
                            }
                            activeOpacity={0.9}
                            accessibilityRole="button"
                            accessibilityLabel="Use as cover photo"
                          >
                            <ResolvableImage
                              storedUrl={uri}
                              style={{ width: 80, height: 80, borderRadius: Radius.lg }}
                              resizeMode="cover"
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() =>
                              confirmDestructive('Delete photo?', 'This photo will be deleted when you save.', () =>
                                removeDraftCoverPhoto(uri)
                              )
                            }
                            style={styles.removeThumb}
                            accessibilityRole="button"
                            accessibilityLabel="Delete photo"
                          >
                            <Ionicons name="close" size={11} color={Colors.accentFg} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </ScrollView>
                  </View>
                </View>
              ) : null}

              {isEnterprise ? (
                <Field label="Group size">
                  <View style={styles.sizeRow}>
                    {SIZE_OPTIONS.map((tier) => {
                      const selected = draftSize === tier;
                      return (
                        <TouchableOpacity
                          key={tier}
                          onPress={() => setDraftSize(tier)}
                          style={[styles.sizeChip, selected && styles.sizeChipSelected]}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                        >
                          <Text style={[styles.sizeChipText, selected && styles.sizeChipTextSelected]}>
                            {GROUP_TIERS[tier].label} · {GROUP_TIERS[tier].gb} GB
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </Field>
              ) : null}

              <Field label="Parent group">
                {isEditing && (hierarchy?.parent || hierarchy?.pendingParent) ? (
                  <View style={styles.parentStatus}>
                    <Text style={styles.parentStatusText}>
                      {hierarchy.parent
                        ? `Current parent: ${hierarchy.parent.name}`
                        : `Pending parent: ${hierarchy.pendingParent?.name}`}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        clearParent.mutate(undefined, {
                          onSuccess: () => {
                            setDraftParentInviteCode('');
                            Toast.show({
                              type: 'success',
                              text1: hierarchy.parent ? 'Parent group removed' : 'Parent request cancelled',
                            });
                          },
                          onError: () => {
                            Toast.show({ type: 'error', text1: 'Could not update parent group' });
                          },
                        });
                      }}
                      disabled={clearParent.isPending}
                    >
                      <Text style={styles.parentClearText}>
                        {hierarchy.parent ? 'Remove' : 'Cancel'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
                <TextInput
                  value={draftParentInviteCode}
                  onChangeText={setDraftParentInviteCode}
                  placeholder="Parent group invite code"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.input}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                <Text style={styles.parentHint}>
                  The parent group’s owner or admins must approve this request.
                </Text>
              </Field>

              <Field label="Keywords">
                {draftKeywords.length > 0 ? (
                  <View style={styles.keywordChips}>
                    {draftKeywords.map((keyword) => (
                      <View key={keyword.toLowerCase()} style={styles.keywordChip}>
                        <Text style={styles.keywordChipText}>{keyword}</Text>
                        <TouchableOpacity
                          onPress={() =>
                            setDraftKeywords((prev) => prev.filter((item) => item.toLowerCase() !== keyword.toLowerCase()))
                          }
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove keyword ${keyword}`}
                        >
                          <Ionicons name="close" size={14} color={Colors.textSub} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                ) : null}
                {draftKeywords.length < GROUP_KEYWORD_MAX ? (
                  <TextInput
                    value={draftKeywordInput}
                    onChangeText={(text) => {
                      if (text.includes(',')) {
                        setDraftKeywords((prev) => addKeywords(prev, text));
                        setDraftKeywordInput('');
                        return;
                      }
                      setDraftKeywordInput(text.slice(0, GROUP_KEYWORD_LEN));
                    }}
                    onSubmitEditing={() => {
                      setDraftKeywords((prev) => addKeywords(prev, draftKeywordInput));
                      setDraftKeywordInput('');
                    }}
                    placeholder="Add a keyword"
                    placeholderTextColor={Colors.textMuted}
                    style={styles.input}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    blurOnSubmit={false}
                  />
                ) : null}
                <Text style={styles.parentHint}>
                  Up to {GROUP_KEYWORD_MAX} keywords to help people find this group. {draftKeywords.length}/
                  {GROUP_KEYWORD_MAX}
                </Text>
              </Field>

              <Field label="Settings">
                <View style={styles.settingsCard}>
                  <Toggle
                    value={draftIsPublic}
                    onChange={setDraftIsPublic}
                    label="Public group"
                  />
                  <Toggle
                    value={requireApprovalToJoin}
                    onChange={setRequireApprovalToJoin}
                    label="Require approval to join"
                    style={{ borderBottomWidth: 0 }}
                  />
                </View>
              </Field>

              <TouchableOpacity
                onPress={() => void handleSubmit()}
                style={[styles.submitBtn, saveBlocked && { backgroundColor: Colors.border }]}
                disabled={saveBlocked}
              >
                {savePending ? (
                  <ActivityIndicator color={Colors.accentFg} />
                ) : (
                  <Text style={[styles.submitBtnText, !valid && { color: Colors.textMuted }]} numberOfLines={1}>
                    {isEditing ? 'Save group' : 'Create group'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardSafeScrollView>
        </View>
      </EventFormPopoverChrome>

      <AvatarPickerModal
        variant="group"
        visible={showAvatarPicker}
        onRequestClose={closeAvatarPicker}
        onAfterSave={saveAvatarPicker}
        seed={draftSeed}
        onSeedChange={setDraftSeed}
        thumbnail={draftThumbnail}
        onThumbnailChange={setDraftThumbnail}
        userId={user?.uid ?? ''}
        deferFileUpload
        pendingAvatarFileRef={pendingAvatarFileRef}
        groupId={groupId}
        onSave={async () => {
          // Changes already applied to draft state via onSeedChange/onThumbnailChange
        }}
      />
    </>
  );
}

const styles = createThemedStyles(() => ({
  inner: { flex: 1, backgroundColor: Colors.bg },
  headerBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    flexShrink: 0,
  },
  headerBtnDis: { backgroundColor: Colors.border },
  headerBtnText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.accentFg },
  formBody: { padding: 20 },
  input: {
    padding: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    fontSize: 14,
    color: Colors.text,
    fontFamily: Fonts.regular,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as object) : null),
  },
  locationInputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  locationInputWithClear: {
    paddingRight: 36,
  },
  locationClearBtn: {
    position: 'absolute',
    right: 10,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  parentStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },
  parentStatusText: { flex: 1, fontSize: 13, fontFamily: Fonts.medium, color: Colors.text },
  parentClearText: { fontSize: 13, fontFamily: Fonts.semiBold, color: Colors.textSub },
  parentHint: { marginTop: 6, fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  descBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  descInput: {
    padding: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: Colors.text,
    fontFamily: Fonts.regular,
    minHeight: 100,
    textAlignVertical: 'top',
    backgroundColor: 'transparent',
    borderWidth: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as object) : null),
  },
  descToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    padding: 8,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  photosSection: { marginTop: 0, marginBottom: 18 },
  photosCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  photosHint: { marginBottom: 8, fontSize: 12, fontFamily: Fonts.regular, color: Colors.textMuted },
  removeThumb: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.text,
    borderWidth: 2,
    borderColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 },
  sizeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  sizeChipSelected: { borderColor: Colors.accent, backgroundColor: Colors.accent },
  sizeChipText: { fontSize: 13, fontFamily: Fonts.medium, color: Colors.text },
  sizeChipTextSelected: { color: Colors.accentFg },
  keywordChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  keywordChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  keywordChipText: { fontSize: 13, fontFamily: Fonts.medium, color: Colors.text },
  settingsCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 16,
  },
  submitBtn: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    minHeight: 48,
  },
  submitBtnText: {
    fontSize: 15,
    fontFamily: Fonts.bold,
    color: Colors.accentFg,
    textAlign: 'center',
  },
}));
