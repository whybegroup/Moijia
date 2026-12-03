import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { CustomerInfo } from 'react-native-purchases';
import { useAuth } from './AuthContext';
import {
  addCustomerInfoListener,
  getCustomerInfo,
  identifyRevenueCatUser,
  isAlreadyPurchased,
  isPurchaseCancelled,
  purchasePro as purchaseProRc,
  purchasesErrorMessage,
  restorePurchases as restoreRevenueCatPurchases,
} from '../services/revenueCat';
import { presentCurrentPaywall, presentMoijiaCustomerCenter, type ProPaywallOutcome } from '../services/revenueCatUi';
import { UsersService, type OwnedGroupQuota } from '@moijia/client';
import { queryClient, queryKeys } from '../config/queryClient';

function logBilling(action: string, userId: string, quota: OwnedGroupQuota) {
  const at = (value: Date | string | null | undefined) => {
    if (!value) return 'none';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'none' : date.toISOString();
  };
  console.log(
    `[billing] ${action} ${userId}: plan=${quota.planLabel} tier=${quota.subscriptionTier} price=${quota.priceLabel ?? 'none'} ${quota.periodLabel ?? 'period'}=${at(quota.subscriptionExpiresAt)} started=${at(quota.subscriptionStartedAt)} renewing=${quota.subscriptionWillRenew ?? false} downgrade=${at(quota.plannedDowngradeAt)} grace=${quota.graceStarted}`
  );
}

type PurchasesContextValue = {
  ready: boolean;
  presentPaywall: () => Promise<ProPaywallOutcome>;
  presentCustomerCenter: () => Promise<void>;
  purchasePro: () => Promise<CustomerInfo | null>;
  restorePurchases: () => Promise<CustomerInfo>;
};

const PurchasesContext = createContext<PurchasesContextValue | null>(null);

export function usePurchases(): PurchasesContextValue {
  const ctx = useContext(PurchasesContext);
  if (!ctx) {
    throw new Error('usePurchases must be used within PurchasesProvider');
  }
  return ctx;
}

export const PurchasesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [ready, setReady] = useState(false);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);

  const refreshBilling = useCallback(async (action = 'sync') => {
    if (!user?.uid) return;
    const quota = await UsersService.syncBilling(user.uid);
    logBilling(action, user.uid, quota);
    await queryClient.invalidateQueries({ queryKey: queryKeys.groups._base });
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.quota(user.uid) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(user.uid) });
  }, [user?.uid]);

  const refreshBillingQuiet = useCallback(async (action: string) => {
    try {
      await refreshBilling(action);
    } catch (err) {
      console.warn(`[billing] ${action} failed for ${user?.uid}`, err);
    }
  }, [refreshBilling, user?.uid]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const run = async () => {
      if (!user) {
        console.log('[billing] signed out');
        if (!cancelled) {
          setCustomerInfo(null);
          setReady(false);
        }
        return;
      }

      try {
        console.log(`[billing] sign-in ${user.uid}`);
        const info = await identifyRevenueCatUser(user.uid);
        await refreshBilling('sign-in');
        if (!cancelled) {
          setCustomerInfo(info);
          setReady(true);
        }
      } catch {
        if (!cancelled) {
          setCustomerInfo(null);
          setReady(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, refreshBilling]);

  useEffect(() => {
    return addCustomerInfoListener(() => {
      void refreshBillingQuiet('store update');
    });
  }, [refreshBillingQuiet]);

  useEffect(() => {
    if (!user) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshBillingQuiet('foreground');
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshBillingQuiet('foreground');
    };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisible);
    return () => {
      sub.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshBillingQuiet, user]);

  const presentPaywall = useCallback(async (): Promise<ProPaywallOutcome> => {
    const outcome = await presentCurrentPaywall();
    console.log(`[billing] paywall ${outcome}`);
    if (outcome === 'purchased' || outcome === 'restored') await refreshBilling('paywall');
    return outcome;
  }, [refreshBilling]);

  const presentCustomerCenter = useCallback(async () => {
    console.log('[billing] customer center');
    await presentMoijiaCustomerCenter(() => {
      void refreshBillingQuiet('customer center');
    });
    const info = await getCustomerInfo();
    await refreshBilling('customer center');
    setCustomerInfo(info);
  }, [refreshBilling, refreshBillingQuiet]);

  const purchasePro = useCallback(async (): Promise<CustomerInfo | null> => {
    try {
      const info = await purchaseProRc();
      await refreshBilling('purchase');
      setCustomerInfo(info);
      return info;
    } catch (error) {
      if (isPurchaseCancelled(error)) return null;
      if (isAlreadyPurchased(error)) {
        await refreshBilling('purchase');
        const info = await getCustomerInfo();
        setCustomerInfo(info);
        return info;
      }
      throw new Error(purchasesErrorMessage(error, 'Could not complete purchase.'));
    }
  }, [refreshBilling]);

  const restorePurchases = useCallback(async () => {
    const info = await restoreRevenueCatPurchases();
    await refreshBilling('restore');
    setCustomerInfo(info);
    return info;
  }, [refreshBilling]);

  const value = useMemo<PurchasesContextValue>(
    () => ({
      ready,
      presentPaywall,
      presentCustomerCenter,
      purchasePro,
      restorePurchases,
    }),
    [ready, presentPaywall, presentCustomerCenter, purchasePro, restorePurchases]
  );

  return <PurchasesContext.Provider value={value}>{children}</PurchasesContext.Provider>;
};
