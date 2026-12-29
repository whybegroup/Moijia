import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radius } from '../constants/theme';
import { WEB_APP_MAX_WIDTH } from '../constants/webAppMaxWidth';
import { edgeToEdgeModalProps } from './edgeToEdgeModalProps';
import { AppToastMount } from './AppToastMount';
import { LegalDocumentModal, type LegalDocumentId } from './LegalDocumentModal';
import { usePurchases } from '../contexts/PurchasesContext';
import { useCurrentUserContext } from '../contexts/CurrentUserContext';
import { useOwnedGroupQuota } from '../hooks/api/useUsers';
import { isPurchaseCancelled, purchasesErrorMessage } from '../services/revenueCat';
import { createThemedStyles } from '../constants/createThemedStyles';

const SALES_EMAIL = 'sales@moijia.com';

const METRICS = [
  { key: 'groups', label: '# groups', flex: 0.7 },
  { key: 'storage', label: 'Storage', flex: 1.7 },
] as const;

function planRows(proPrice: string) {
  return [
    {
      key: 'free',
      name: 'Free',
      price: '',
      values: [{ amount: '2', note: '' }, { amount: '1 GB', note: '/ group' }],
      highlighted: false,
    },
    {
      key: 'pro',
      name: 'Pro',
      price: proPrice,
      values: [{ amount: '10', note: '' }, { amount: '10 GB', note: '/ group' }],
      highlighted: true,
    },
  ];
}

export function StoragePaywall({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { purchasePro, restorePurchases } = usePurchases();
  const { userId } = useCurrentUserContext();
  const { data: quota } = useOwnedGroupQuota(userId ?? '');
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');
  const [legalDoc, setLegalDoc] = useState<LegalDocumentId | null>(null);

  const confirm = async () => {
    if (purchasing) return;
    setPurchasing(true);
    setError('');
    try {
      const info = await purchasePro();
      if (!info) return;
      Toast.show({ type: 'success', text1: 'You are on Pro' });
      onClose();
    } catch (e) {
      if (isPurchaseCancelled(e)) return;
      setError(purchasesErrorMessage(e, 'Could not start Pro.'));
    } finally {
      setPurchasing(false);
    }
  };

  const restore = async () => {
    if (restoring) return;
    setRestoring(true);
    setError('');
    try {
      await restorePurchases();
      Toast.show({ type: 'success', text1: 'Purchases restored' });
      onClose();
    } catch (e) {
      setError(purchasesErrorMessage(e, 'Could not restore purchases.'));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Modal {...edgeToEdgeModalProps} visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.safe, { height: windowHeight, paddingTop: insets.top }]}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.kicker}>MOIJIA PRO</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 16 }]}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.blurb}>
              A monthly plan for the groups you own. Pro follows this account on every device. Upgrading your plan
              removes ads.
            </Text>
            <View style={styles.compare}>
              <View style={styles.compareHead}>
                <View style={styles.planCol} />
                {METRICS.map((metric) => (
                  <View key={metric.key} style={[styles.metricCol, { flex: metric.flex }]}>
                    <Text style={styles.metricLabel}>{metric.label}</Text>
                  </View>
                ))}
              </View>
              {planRows(quota?.proPriceLabel ?? '').map((plan) => (
                <View key={plan.key} style={[styles.planRow, plan.highlighted && styles.planRowPro]}>
                  <View style={styles.planCol}>
                    <Text style={styles.planName}>{plan.name}</Text>
                    {plan.price ? <Text style={styles.planPrice}>{plan.price}</Text> : null}
                  </View>
                  {plan.values.map((value, index) => (
                    <View
                      key={METRICS[index].key}
                      style={[styles.metricCol, styles.metricDivider, { flex: METRICS[index].flex }]}
                    >
                      <Text style={styles.metricValue}>
                        {value.amount}
                        {value.note ? <Text style={styles.metricNote}> {value.note}</Text> : null}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <TouchableOpacity
              style={[styles.cta, purchasing && styles.ctaDisabled]}
              onPress={() => void confirm()}
              disabled={purchasing}
              accessibilityRole="button"
            >
              {purchasing ? (
                <ActivityIndicator color={Colors.accentFg} />
              ) : (
                <Text style={styles.ctaText}>Subscribe · {quota?.proPriceLabel ?? ''}</Text>
              )}
            </TouchableOpacity>
            <View style={styles.links}>
              <TouchableOpacity onPress={() => void restore()} disabled={restoring}>
                <Text style={styles.link}>{restoring ? 'Restoring…' : 'Restore purchases'}</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.legal}>
              Payment is charged to your Apple or Google account. Pro renews each month until you cancel in the store
              settings. After Pro expires, groups stay for half of that billing period. Then only the top two groups you own in your group list are kept. The others are
              permanently deleted, and kept groups are trimmed to 1 GB.
            </Text>
            <Text style={styles.legal}>
              For even more group and storage options, contact us at{' '}
              <Text selectable style={styles.legalEmail}>
                {SALES_EMAIL}
              </Text>
              .
            </Text>
            <View style={styles.legalLinks}>
              <TouchableOpacity
                onPress={() => setLegalDoc('privacy')}
                accessibilityRole="link"
                accessibilityLabel="Privacy Policy"
              >
                <Text style={styles.legalLink}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>·</Text>
              <TouchableOpacity
                onPress={() => setLegalDoc('terms')}
                accessibilityRole="link"
                accessibilityLabel="Terms of Service"
              >
                <Text style={styles.legalLink}>Terms of Service</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
        <AppToastMount />
        <LegalDocumentModal
          document={legalDoc}
          onClose={() => setLegalDoc(null)}
          onChange={setLegalDoc}
        />
      </View>
    </Modal>
  );
}

const styles = createThemedStyles(() => ({
  safe: { backgroundColor: Colors.bg, alignItems: 'center', overflow: 'hidden' },
  sheet: { flex: 1, width: '100%', maxWidth: WEB_APP_MAX_WIDTH, paddingHorizontal: 24 },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 4,
  },
  kicker: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    letterSpacing: 0.8,
  },
  blurb: { marginTop: 12, fontSize: 15, lineHeight: 21, fontFamily: Fonts.regular, color: Colors.textSub },
  compare: { marginTop: 20, gap: 8 },
  compareHead: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 14 },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  planRowPro: { borderWidth: 1, borderColor: Colors.accent },
  planCol: { flex: 1.15, paddingRight: 8 },
  metricCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  metricDivider: { borderLeftWidth: 1, borderLeftColor: Colors.borderStrong },
  metricLabel: {
    width: '100%',
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: Colors.textMuted,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  planName: { fontSize: 15, fontFamily: Fonts.semiBold, color: Colors.text },
  planPrice: { marginTop: 2, fontSize: 12, fontFamily: Fonts.medium, color: Colors.textSub },
  metricValue: {
    width: '100%',
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: Colors.text,
    textAlign: 'center',
  },
  metricNote: { fontFamily: Fonts.regular, fontSize: 13 },
  error: { marginTop: 16, color: Colors.notGoing, fontFamily: Fonts.medium, fontSize: 14 },
  cta: {
    marginTop: 20,
    backgroundColor: Colors.accent,
    borderRadius: Radius.lg,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: { color: Colors.accentFg, fontFamily: Fonts.semiBold, fontSize: 16 },
  links: { marginTop: 16, flexDirection: 'row', alignItems: 'center' },
  link: { fontSize: 14, fontFamily: Fonts.medium, color: Colors.textSub },
  legalLinks: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  legalLink: {
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: Colors.textSub,
    textDecorationLine: 'underline',
  },
  legalDot: { fontSize: 14, fontFamily: Fonts.regular, color: Colors.textMuted },
  legal: { marginTop: 14, fontSize: 12, lineHeight: 17, fontFamily: Fonts.regular, color: Colors.textMuted },
  legalEmail: {
    color: Colors.textSub,
    ...(Platform.OS === 'web' ? ({ userSelect: 'text' } as object) : {}),
  },
}));
