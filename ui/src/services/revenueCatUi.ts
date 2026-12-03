import { Linking, Platform } from 'react-native';
import Purchases, { type CustomerInfo } from 'react-native-purchases';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import { getCustomerInfo, getProOffering } from './revenueCat';

export type ProPaywallOutcome = 'purchased' | 'restored' | 'already_pro' | 'cancelled' | 'unavailable';

function outcomeFromPaywallResult(result: PAYWALL_RESULT): ProPaywallOutcome {
  switch (result) {
    case PAYWALL_RESULT.NOT_PRESENTED:
      return 'already_pro';
    case PAYWALL_RESULT.PURCHASED:
      return 'purchased';
    case PAYWALL_RESULT.RESTORED:
      return 'restored';
    case PAYWALL_RESULT.CANCELLED:
      return 'cancelled';
    default:
      return 'unavailable';
  }
}

/** Dashboard paywall for pro_subscription. */
export async function presentCurrentPaywall(): Promise<ProPaywallOutcome> {
  try {
    const offering = await getProOffering().catch(() => null);
    const result = await RevenueCatUI.presentPaywall({
      offering: offering ?? undefined,
      displayCloseButton: true,
    });
    return outcomeFromPaywallResult(result);
  } catch {
    return 'unavailable';
  }
}

const IOS_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';
const ANDROID_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions';

async function openStoreSubscriptions(managementURL?: string | null): Promise<void> {
  if (managementURL) {
    await Linking.openURL(managementURL);
    return;
  }
  if (Platform.OS === 'ios') {
    await Linking.openURL(IOS_SUBSCRIPTIONS_URL);
    return;
  }
  if (Platform.OS === 'android') {
    await Linking.openURL(ANDROID_SUBSCRIPTIONS_URL);
    return;
  }
  throw new Error('Manage this subscription from the store or device where it was purchased.');
}

function hasActiveStoreSubscription(info: CustomerInfo | null): boolean {
  if (!info) return false;
  if (info.managementURL) return true;
  if (info.activeSubscriptions.length > 0) return true;
  return Object.keys(info.entitlements.active).length > 0;
}

export async function presentMoijiaCustomerCenter(onCustomerInfo?: (info: CustomerInfo) => void): Promise<void> {
  const info = await getCustomerInfo().catch(() => null);
  if (info) onCustomerInfo?.(info);

  // Customer Center only helps when there is something to manage. Without a subscription it
  // often resolves with no UI, so skip straight to the store sheet / subscriptions page.
  if (hasActiveStoreSubscription(info) && (Platform.OS === 'ios' || Platform.OS === 'android')) {
    try {
      await RevenueCatUI.presentCustomerCenter({
        callbacks: {
          onRestoreCompleted: ({ customerInfo }) => {
            onCustomerInfo?.(customerInfo);
          },
        },
      });
      return;
    } catch {
      // Fall through to the platform subscription settings.
    }
  }

  if (Platform.OS === 'ios') {
    try {
      await Purchases.showManageSubscriptions();
      return;
    } catch {
      // Fall through to the App Store subscriptions URL.
    }
  }

  await openStoreSubscriptions(info?.managementURL);
}
