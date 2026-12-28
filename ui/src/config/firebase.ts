import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  GoogleAuthProvider,
  OAuthProvider,
  EmailAuthProvider,
  signInWithCredential,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  deleteUser as firebaseDeleteUser,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  User,
  type Persistence,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UsersService } from '@moijia/client';
import { markInteractiveSignIn } from '../services/accountSession';
import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

// Enable web browser completion for auth flows
WebBrowser.maybeCompleteAuthSession();

/** Each Firebase registered app has its own appId; native should match GoogleService-Info.plist / google-services.json. */
function resolveFirebaseAppId(): string | undefined {
  switch (Platform.OS) {
    case 'ios':
      return (
        process.env.EXPO_PUBLIC_FIREBASE_APP_ID_IOS ?? process.env.EXPO_PUBLIC_FIREBASE_APP_ID
      );
    case 'android':
      return (
        process.env.EXPO_PUBLIC_FIREBASE_APP_ID_ANDROID ??
        process.env.EXPO_PUBLIC_FIREBASE_APP_ID
      );
    default:
      return process.env.EXPO_PUBLIC_FIREBASE_APP_ID;
  }
}

/** API keys are per Firebase client; match plist / google-services.json for native. */
function resolveFirebaseApiKey(): string | undefined {
  switch (Platform.OS) {
    case 'ios':
      return (
        process.env.EXPO_PUBLIC_FIREBASE_API_KEY_IOS ?? process.env.EXPO_PUBLIC_FIREBASE_API_KEY
      );
    case 'android':
      return (
        process.env.EXPO_PUBLIC_FIREBASE_API_KEY_ANDROID ??
        process.env.EXPO_PUBLIC_FIREBASE_API_KEY
      );
    default:
      return process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  }
}

// Firebase configuration
const firebaseConfig = {
  apiKey: resolveFirebaseApiKey(),
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: resolveFirebaseAppId(),
};

// Initialize Firebase
let app;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

// Initialize Auth with IndexedDB persistence (doesn't rely on sessionStorage)
const initAuth = () => {
  if (Platform.OS === 'web') {
    try {
      const existingAuth = getAuth(app);
      if (existingAuth) {
        return existingAuth;
      }
    } catch {
      // Auth not initialized yet, continue
    }

    try {
      return initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      });
    } catch {
      return getAuth(app);
    }
  }
  // RN-only export (not on firebase/auth types); resolves to @firebase/auth dist/rn via Metro.
  const { getReactNativePersistence } = require('@firebase/auth') as {
    getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
  };
  try {
    return initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return getAuth(app);
  }
};

const auth = initAuth();

/** Apple includes the name and email only on the first consent. A failed Firebase call still consumes them. */
const APPLE_PROFILE_KEY = 'moijia.appleProfile.v1';
const PLACEHOLDER_DISPLAY_NAME = 'User';

type AppleProfile = { name?: string; email?: string };

let pendingAuthDisplayName: string | null = null;
let pendingAuthEmail: string | null = null;
let holdAuthUser = false;
let authListener: ((user: User | null) => void) | null = null;

function emailFromIdentityToken(identityToken: string): string {
  try {
    const segment = identityToken.split('.')[1];
    if (!segment) return '';
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { email?: unknown };
    return typeof payload.email === 'string' ? payload.email.trim() : '';
  } catch {
    return '';
  }
}

function providerEmail(user: User, providerId: string): string {
  return user.providerData.find((entry) => entry.providerId === providerId)?.email?.trim() || '';
}

function isGeneratedAuthName(displayName: string | null | undefined, email: string | null | undefined): boolean {
  const name = displayName?.trim();
  if (!name || name === PLACEHOLDER_DISPLAY_NAME) return true;
  const mail = email?.trim();
  if (!mail) return false;
  return name === mail || name === mail.split('@')[0];
}

export function resolveAuthDisplayName(user: { displayName?: string | null; email?: string | null }): string {
  const chosen = user.displayName?.trim();
  if (chosen && !isGeneratedAuthName(chosen, user.email)) return chosen;
  const pending = pendingAuthDisplayName?.trim();
  if (pending) return pending;
  return user.email?.split('@')[0]?.trim() || pendingAuthEmail?.split('@')[0]?.trim() || PLACEHOLDER_DISPLAY_NAME;
}

export function resolveAuthEmail(user: { email?: string | null }): string | null {
  return user.email?.trim() || pendingAuthEmail?.trim() || null;
}

async function rememberAppleProfile(appleUserId: string, incoming: AppleProfile): Promise<AppleProfile> {
  let all: Record<string, AppleProfile> = {};
  try {
    const raw = await AsyncStorage.getItem(APPLE_PROFILE_KEY);
    if (raw) all = JSON.parse(raw) as Record<string, AppleProfile>;
  } catch {
    all = {};
  }
  const prev = all[appleUserId] ?? {};
  const next: AppleProfile = {
    name: incoming.name?.trim() || prev.name,
    email: incoming.email?.trim() || prev.email,
  };
  if (next.name || next.email) {
    all[appleUserId] = next;
    try {
      await AsyncStorage.setItem(APPLE_PROFILE_KEY, JSON.stringify(all));
    } catch {
      // The in-memory copy still covers this sign-in attempt.
    }
  }
  if (next.name) pendingAuthDisplayName = next.name;
  if (next.email) pendingAuthEmail = next.email;
  return next;
}

async function saveAppleAccount(user: User, profile: AppleProfile, emailJustShared: boolean): Promise<void> {
  const name = profile.name?.trim();
  if (name) {
    pendingAuthDisplayName = name;
    if (isGeneratedAuthName(user.displayName, user.email)) {
      await updateProfile(user, { displayName: name });
    }
  }
  const email =
    profile.email?.trim() ||
    user.email?.trim() ||
    providerEmail(user, 'apple.com') ||
    null;
  const displayName = name || resolveAuthDisplayName(user);
  const existing = await UsersService.getUser(user.uid).catch((error: { status?: number }) => {
    if (error?.status === 404) return null;
    throw error;
  });
  if (!existing) {
    await UsersService.syncUser({
      id: user.uid,
      name: displayName,
      displayName,
      email,
    });
    markInteractiveSignIn();
    return;
  }
  const patch: { displayName?: string; name?: string; email?: string } = {};
  if (name && isGeneratedAuthName(existing.displayName, existing.email ?? user.email)) {
    patch.displayName = name;
    patch.name = name;
  }
  const sharedEmail = emailJustShared ? profile.email?.trim() : undefined;
  const nextEmail = sharedEmail || (!existing.email ? email : undefined);
  if (nextEmail && nextEmail !== existing.email) patch.email = nextEmail;
  if (patch.displayName || patch.email) await UsersService.updateUser(user.uid, patch);
  markInteractiveSignIn();
}

async function commitSignedInUser(user: User): Promise<User> {
  const displayName = resolveAuthDisplayName(user);
  const email = resolveAuthEmail(user);
  await UsersService.syncUser({
    id: user.uid,
    name: displayName,
    displayName,
    email,
  });
  markInteractiveSignIn();
  return auth.currentUser ?? user;
}

async function withHeldAuth<T>(run: () => Promise<T>): Promise<T> {
  holdAuthUser = true;
  try {
    const value = await run();
    holdAuthUser = false;
    authListener?.(auth.currentUser);
    return value;
  } catch (error) {
    try {
      await firebaseSignOut(auth);
    } catch {
      // The Firebase call failed before a session existed.
    }
    holdAuthUser = false;
    pendingAuthDisplayName = null;
    pendingAuthEmail = null;
    authListener?.(null);
    throw error;
  }
}

// Google Auth Provider
const googleProvider = new GoogleAuthProvider();

// Configure Google Auth scopes
googleProvider.addScope('profile');
googleProvider.addScope('email');

export { auth, googleProvider, User };

// Auth helper functions
export const signInWithGoogle = async (idToken?: string, accessToken?: string) => {
  return withHeldAuth(async () => {
    if (Platform.OS === 'web') {
      const result = await signInWithPopup(auth, googleProvider);
      return commitSignedInUser(result.user);
    }
    if (!idToken) {
      throw new Error('Missing id token for mobile sign-in');
    }
    const credential = GoogleAuthProvider.credential(idToken, accessToken ?? undefined);
    const result = await signInWithCredential(auth, credential);
    return commitSignedInUser(result.user);
  });
};

function randomNonce(length = 32): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const bytes = Crypto.getRandomBytes(length);
  let nonce = '';
  for (let i = 0; i < length; i++) nonce += chars[bytes[i]! % chars.length];
  return nonce;
}

export const signInWithApple = async () => {
  if (Platform.OS === 'web') {
    return withHeldAuth(async () => {
      const provider = new OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      const result = await signInWithPopup(auth, provider);
      await saveAppleAccount(
        result.user,
        { name: result.user.displayName?.trim(), email: result.user.email ?? undefined },
        false,
      );
      return auth.currentUser ?? result.user;
    });
  }

  if (Platform.OS !== 'ios') {
    throw new Error('Apple Sign-In is only available on iOS and web');
  }

  const rawNonce = randomNonce();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  pendingAuthDisplayName = null;
  const apple = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });
  if (!apple.identityToken) {
    throw new Error('Apple Sign-In did not return an identity token');
  }

  const provider = new OAuthProvider('apple.com');
  const credential = provider.credential({
    idToken: apple.identityToken,
    rawNonce,
  });
  const name = [apple.fullName?.givenName, apple.fullName?.familyName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  const email = apple.email?.trim() || emailFromIdentityToken(apple.identityToken);
  const profile = await rememberAppleProfile(apple.user, { name, email });
  return withHeldAuth(async () => {
    const result = await signInWithCredential(auth, credential);
    await result.user.reload();
    const signedIn = auth.currentUser ?? result.user;
    const sharedEmail = email || providerEmail(signedIn, 'apple.com') || signedIn.email?.trim() || '';
    if (sharedEmail) pendingAuthEmail = sharedEmail;
    await saveAppleAccount(
      signedIn,
      { ...profile, email: sharedEmail || profile.email },
      !!sharedEmail,
    );
    return auth.currentUser ?? result.user;
  });
};

export const signInWithEmail = async (email: string, password: string) => {
  return withHeldAuth(async () => {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return commitSignedInUser(result.user);
  });
};

export const signUpWithEmail = async (email: string, password: string) => {
  return withHeldAuth(async () => {
    const trimmedEmail = email.trim();
    const result = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
    const user = auth.currentUser ?? result.user;
    const displayName = trimmedEmail.split('@')[0] || 'User';
    await updateProfile(user, { displayName });
    auth.useDeviceLanguage();
    try {
      await sendEmailVerification(auth.currentUser ?? user);
    } catch {
      // Verify screen resends if this fails; do not block sign-up.
    }
    return commitSignedInUser(auth.currentUser ?? user);
  });
};

/** Email/password accounts must verify. OAuth (Google/Apple) is already trusted. */
export function needsEmailVerification(user: User | null | undefined): boolean {
  if (!user?.email || user.emailVerified) return false;
  const providers = user.providerData.map((p) => p.providerId);
  const oauthOnly =
    providers.length > 0 &&
    providers.every((id) => id === 'google.com' || id === 'apple.com' || id === 'facebook.com');
  return !oauthOnly;
}

export async function sendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw Object.assign(new Error('Not signed in'), { code: 'auth/no-current-user' });
  }
  auth.useDeviceLanguage();
  await sendEmailVerification(user);
}

export async function reloadCurrentUser(): Promise<User | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  await user.getIdToken(true);
  return auth.currentUser;
}

export const sendPasswordReset = async (email: string) => {
  auth.useDeviceLanguage();
  await sendPasswordResetEmail(auth, email.trim());
};

export const hasPasswordProvider = (user: User | null | undefined): boolean =>
  !!user?.providerData.some((p) => p.providerId === 'password');

const PROVIDER_LABELS: Record<string, string> = {
  password: 'Email',
  'google.com': 'Google',
  'apple.com': 'Apple',
  'facebook.com': 'Facebook',
};

export const signInProviderLabels = (user: User | null | undefined): string => {
  const labels = [...new Set((user?.providerData ?? []).map((p) => PROVIDER_LABELS[p.providerId] ?? p.providerId))];
  return labels.length ? labels.join(', ') : '—';
};

/** Password is managed by an OAuth provider, not Firebase email/password. */
export const oauthPasswordHint = (user: User | null | undefined): string | null => {
  if (!user || hasPasswordProvider(user)) return null;
  const ids = user.providerData.map((p) => p.providerId);
  if (ids.includes('google.com')) {
    return 'You signed in with Google. Manage your password in your Google account.';
  }
  if (ids.includes('apple.com')) {
    return 'You signed in with Apple. There is no password to change here.';
  }
  if (ids.length) {
    return 'This account uses a sign-in provider, so there is no password to change here.';
  }
  return null;
};

export const changePassword = async (currentPassword: string, newPassword: string) => {
  const user = auth.currentUser;
  if (!user?.email) {
    throw Object.assign(new Error('No signed-in email account'), { code: 'auth/missing-email' });
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
};

export const signOut = async () => {
  pendingAuthDisplayName = null;
  pendingAuthEmail = null;
  await firebaseSignOut(auth);
};

export const deleteCurrentUser = async () => {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error('Not signed in'), { code: 'auth/no-current-user' });
  await firebaseDeleteUser(user);
};

export const getCurrentUser = () => auth.currentUser;

export const onAuthStateChange = (callback: (user: User | null) => void) => {
  authListener = callback;
  return onAuthStateChanged(auth, (user) => {
    if (holdAuthUser && user) return;
    callback(user);
  });
};
