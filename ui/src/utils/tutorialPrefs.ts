import AsyncStorage from '@react-native-async-storage/async-storage';

/** Accounts newer than this are treated as first-time users. */
export const FIRST_TIME_ACCOUNT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const STORAGE_PREFIX = '@moijia/tutorialCompleted/v1/';

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function parseAccountCreatedAt(
  createdAt?: string | Date | null,
  firebaseCreationTime?: string | null,
): number | null {
  const raw = createdAt ?? firebaseCreationTime;
  if (raw == null || raw === '') return null;
  const ms = raw instanceof Date ? raw.getTime() : new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function isNewAccount(createdAtMs: number | null, nowMs = Date.now()): boolean {
  if (createdAtMs == null) return false;
  return nowMs - createdAtMs < FIRST_TIME_ACCOUNT_WINDOW_MS;
}

/**
 * First-time user: new account, and this user has not finished or skipped the tutorial
 * on this device.
 */
export function shouldAutoStartTutorial(opts: {
  completed: boolean;
  createdAtMs: number | null;
  nowMs?: number;
}): boolean {
  if (opts.completed) return false;
  return isNewAccount(opts.createdAtMs, opts.nowMs);
}

export async function isTutorialCompleted(userId: string): Promise<boolean> {
  const raw = await AsyncStorage.getItem(storageKey(userId));
  return raw === '1';
}

export async function setTutorialCompleted(userId: string): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), '1');
}

export async function clearTutorialCompleted(userId: string): Promise<void> {
  await AsyncStorage.removeItem(storageKey(userId));
}
