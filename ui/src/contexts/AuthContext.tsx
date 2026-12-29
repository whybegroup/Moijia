import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  User,
  getCurrentUser,
  needsEmailVerification,
  onAuthStateChange,
  reloadCurrentUser,
  resolveAuthDisplayName,
  resolveAuthEmail,
  signOut as firebaseSignOut,
} from '../config/firebase';
import { UsersService } from '@moijia/client';
import { queryClient, queryKeys } from '../config/queryClient';
import { logOutRevenueCat } from '../services/revenueCat';
import { isNotFoundError } from '../utils/apiErrors';
import {
  clearConfirmedAccount,
  clearInteractiveSignIn,
  isInteractiveSignIn,
  logoutMissingAccount,
  markAccountConfirmed,
} from '../services/accountSession';

interface AuthContextType {
  user: User | null;
  emailVerified: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  reloadUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  emailVerified: false,
  loading: true,
  signOut: async () => {},
  reloadUser: async () => null,
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const signOutRef = useRef<() => Promise<void>>(async () => {});

  const applyUser = useCallback((next: User | null) => {
    setUser(next);
    setEmailVerified(!!next?.emailVerified);
  }, []);

  const syncUserToDatabase = async (firebaseUser: User) => {
    const displayName = resolveAuthDisplayName(firebaseUser);
    const email = resolveAuthEmail(firebaseUser);
    const interactive = isInteractiveSignIn();
    try {
      let existing;
      try {
        existing = await UsersService.getUser(firebaseUser.uid);
      } catch (error) {
        if (!isNotFoundError(error)) throw error;
        if (!interactive) {
          clearInteractiveSignIn();
          await logoutMissingAccount(() => signOutRef.current());
          return;
        }
        existing = await UsersService.syncUser({
          id: firebaseUser.uid,
          name: displayName,
          displayName,
          email,
        });
      }
      clearInteractiveSignIn();
      await markAccountConfirmed(firebaseUser.uid);
      const saved = existing.displayName?.trim();
      const mail = existing.email ?? email;
      const generated = !saved || saved === 'User' || saved === mail || saved === mail?.split('@')[0];
      const patch: { displayName?: string; name?: string; email?: string } = {};
      if (generated && displayName !== saved && displayName !== 'User') {
        patch.displayName = displayName;
        patch.name = displayName;
      }
      if (email && !existing.email) patch.email = email;
      if (patch.displayName || patch.email) {
        await UsersService.updateUser(firebaseUser.uid, patch);
        await queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(firebaseUser.uid) });
      }
    } catch {
      // Don't block auth flow if database sync fails
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChange((firebaseUser) => {
      applyUser(firebaseUser);
      setLoading(false);
      if (firebaseUser) void syncUserToDatabase(firebaseUser);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const current = getCurrentUser();
      if (!current || !needsEmailVerification(current)) return;
      const next = await reloadCurrentUser();
      if (next) applyUser(next);
    });
    return () => sub.remove();
  }, []);

  const reloadUser = useCallback(async () => {
    const next = await reloadCurrentUser();
    applyUser(next);
    return next;
  }, [applyUser]);

  const signOut = useCallback(async () => {
    await clearConfirmedAccount();
    try {
      await logOutRevenueCat();
    } catch (err) {
      console.warn('[billing] logout failed', err);
    }
    queryClient.clear();
    await firebaseSignOut();
    applyUser(null);
  }, [applyUser]);

  signOutRef.current = signOut;

  const value = {
    user,
    emailVerified,
    loading,
    signOut,
    reloadUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
