import { useEffect, useState, useRef } from 'react';
import type { User } from '@moijia/client';
import { useAuth } from '../contexts/AuthContext';
import { useUser } from './api';
import { isNotFoundError } from '../utils/apiErrors';
import {
  loadConfirmedUserId,
  logoutMissingAccount,
  markAccountConfirmed,
} from '../services/accountSession';

/**
 * Hook to get the current user in the database.
 * A restored session must not recreate a deleted account.
 */
export const useCurrentUser = () => {
  const { user: firebaseUser, loading: authLoading, signOut } = useAuth();
  const [userId, setUserId] = useState<string | null>(null);
  const lastUserRef = useRef<User | null>(null);

  const { data: dbUser, isLoading: dbLoading, error, isError } = useUser(userId || '');
  const accountMissing = !!userId && isError && isNotFoundError(error);

  if (dbUser && !accountMissing) lastUserRef.current = dbUser;
  if (accountMissing) lastUserRef.current = null;
  const user = accountMissing ? null : (dbUser ?? (userId ? lastUserRef.current : null));

  useEffect(() => {
    if (authLoading || !firebaseUser) {
      setUserId(null);
      lastUserRef.current = null;
      return;
    }

    const uid = firebaseUser.uid;
    if (userId !== uid) {
      setUserId(uid);
    }
  }, [firebaseUser, authLoading, userId]);

  useEffect(() => {
    if (!dbUser || accountMissing) return;
    void markAccountConfirmed(dbUser.id);
  }, [dbUser, accountMissing]);

  useEffect(() => {
    if (!accountMissing || !userId) return;
    void (async () => {
      const known = await loadConfirmedUserId();
      if (known === userId) await logoutMissingAccount(signOut);
    })();
  }, [accountMissing, userId, signOut]);

  return {
    userId,
    user,
    firebaseUser,
    loading: authLoading || dbLoading,
  };
};
