import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CONFIRMED_KEY = 'moijia.confirmedUserId';
const NOTICE_KEY = 'moijia.accountNotice';

export const ACCOUNT_NOT_FOUND = 'Account not found';

let confirmedUserId: string | null = null;
let confirmedLoaded = false;
let suppressMissingLogout = false;
let logoutInFlight = false;
let notice: string | null = null;
let interactiveSignIn = false;

export function markInteractiveSignIn(): void {
  interactiveSignIn = true;
}

export function isInteractiveSignIn(): boolean {
  return interactiveSignIn;
}

export function clearInteractiveSignIn(): void {
  interactiveSignIn = false;
}

export async function loadConfirmedUserId(): Promise<string | null> {
  if (!confirmedLoaded) {
    confirmedUserId = await AsyncStorage.getItem(CONFIRMED_KEY);
    confirmedLoaded = true;
  }
  return confirmedUserId;
}

export async function markAccountConfirmed(userId: string): Promise<void> {
  suppressMissingLogout = false;
  confirmedUserId = userId;
  confirmedLoaded = true;
  await AsyncStorage.setItem(CONFIRMED_KEY, userId);
}

export async function clearConfirmedAccount(): Promise<void> {
  confirmedUserId = null;
  confirmedLoaded = true;
  await AsyncStorage.removeItem(CONFIRMED_KEY);
}

export function suppressMissingAccountLogout(): void {
  suppressMissingLogout = true;
}

export function allowMissingAccountLogout(): void {
  suppressMissingLogout = false;
}

export async function consumeAccountNotice(): Promise<string | null> {
  const memory = notice;
  notice = null;
  const stored = memory ?? (await AsyncStorage.getItem(NOTICE_KEY));
  if (stored) await AsyncStorage.removeItem(NOTICE_KEY);
  return stored;
}

async function rememberNotice(message: string): Promise<void> {
  notice = message;
  await AsyncStorage.setItem(NOTICE_KEY, message);
}

function announceAccountMissing(): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.alert(ACCOUNT_NOT_FOUND);
    return;
  }
  Alert.alert(ACCOUNT_NOT_FOUND);
}

/** Sign out a still-authenticated device whose database account is gone. */
export async function logoutMissingAccount(signOut: () => Promise<void>): Promise<void> {
  if (suppressMissingLogout || logoutInFlight) return;
  logoutInFlight = true;
  try {
    await clearConfirmedAccount();
    await rememberNotice(ACCOUNT_NOT_FOUND);
    announceAccountMissing();
    await signOut();
  } finally {
    logoutInFlight = false;
  }
}
