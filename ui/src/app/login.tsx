import { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  TextInput,
  Pressable,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signInWithGoogle, signInWithApple, signInWithEmail, signUpWithEmail, sendPasswordReset, needsEmailVerification } from '../config/firebase';
import { googleIosClientId, googleWebClientId } from '../config/googleAuth';
import { signInWithGoogleIdTokenNative } from '../config/googleSignIn';
import { Colors, Fonts, Radius } from '../constants/theme';
import { WEB_APP_MAX_WIDTH } from '../constants/webAppMaxWidth';
import { LegalDocumentModal, type LegalDocumentId } from '../components/LegalDocumentModal';
import { useAppRouter as useRouter } from '../hooks/useAppRouter';
import { createThemedStyles } from '../constants/createThemedStyles';
import { consumeAccountNotice } from '../services/accountSession';

function GoogleLogo({ size = 26 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <Path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <Path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <Path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </Svg>
  );
}

type AuthMode = 'signin' | 'signup';

function authErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const map: Record<string, string> = {
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/email-already-in-use': 'An account with this email already exists. Try signing in instead.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/operation-not-allowed': 'Email/password sign-in is not enabled. Contact support.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled',
    'auth/popup-blocked': 'Pop-up was blocked. Please allow pop-ups for this site.',
    'auth/account-exists-with-different-credential':
      'An account already exists with this email. Sign in with Google or email instead.',
    'auth/missing-email': 'Please enter your email address.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection and try again.',
  };
  return map[code];
}

/** Android Google Sign-In status 10 = DEVELOPER_ERROR (SHA-1 / OAuth client mismatch). */
function nativeGoogleSignInHint(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null || !('code' in err)) return undefined;
  const c = String((err as { code: unknown }).code);
  if (c === '10') {
    return 'Google Sign-In (code 10): (1) Put Firebase\'s google-services.json in android/app/ (Project settings → download; rebuild). (2) Register SHA-1 from android/app/debug.keystore for com.moijia.moijia (ui: npm run android:signing → :app:signingReport, debug). (3) EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = Web client ID from the same project. Use an emulator image with Google Play, not AOSP without Play Store.';
  }
  return undefined;
}

export default function LoginScreen() {
  const router = useRouter();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const wideViewport = windowWidth / Math.max(windowHeight, 1) > 0.68;
  const [emailMode, setEmailMode] = useState<AuthMode | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentId | null>(null);

  const showError = (msg: string) => {
    setError(msg);
    if (Platform.OS === 'web') window.alert(msg);
    else Alert.alert('Error', msg);
  };

  const openEmail = (mode: AuthMode) => {
    setEmailMode(mode);
    setError('');
    setPassword('');
    setConfirmPassword('');
    setAcceptedTerms(false);
  };

  const closeEmail = () => {
    if (loading) return;
    setEmailMode(null);
    setError('');
  };

  const openLegal = (document: LegalDocumentId) => {
    Keyboard.dismiss();
    setLegalDoc(document);
  };

  useEffect(() => {
    void consumeAccountNotice().then((msg) => {
      if (msg) setError(msg);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android' || (!emailMode && !legalDoc)) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (legalDoc) {
        setLegalDoc(null);
        return true;
      }
      if (loading) return true;
      setEmailMode(null);
      setError('');
      return true;
    });
    return () => sub.remove();
  }, [emailMode, legalDoc, loading]);

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      showError('Please enter your email address.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await sendPasswordReset(trimmedEmail);
      const msg =
        'If an account exists for that email, you will get a reset link shortly. Check spam, and use Continue with Google or Apple if you signed up that way.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Check your email', msg);
    } catch (err: any) {
      showError(authErrorMessage(err?.code) ?? err?.message ?? 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const goAfterAuth = (authed: Parameters<typeof needsEmailVerification>[0]) => {
    setEmailMode(null);
    router.replace(needsEmailVerification(authed) ? '/verify-email' : '/(tabs)/groups');
  };

  const handleEmailAuth = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      showError('Please enter email and password');
      return;
    }
    if (emailMode === 'signup') {
      if (password.length < 6) {
        showError('Password must be at least 6 characters');
        return;
      }
      if (password !== confirmPassword) {
        showError('Passwords do not match');
        return;
      }
      if (!acceptedTerms) {
        setError('Please accept the Terms of Service and Privacy Policy.');
        return;
      }
    }
    setError('');
    setLoading(true);
    try {
      const authed =
        emailMode === 'signup'
          ? await signUpWithEmail(trimmedEmail, password)
          : await signInWithEmail(trimmedEmail, password);
      goAfterAuth(authed);
    } catch (err: any) {
      showError(authErrorMessage(err?.code) ?? err?.message ?? 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    if (Platform.OS === 'web') {
      setOauthProvider('google');
      setLoading(true);
      try {
        const authed = await signInWithGoogle();
        goAfterAuth(authed);
      } catch (err: any) {
        showError(authErrorMessage(err?.code) ?? err?.message ?? 'Failed to sign in');
      } finally {
        setOauthProvider(null);
        setLoading(false);
      }
      return;
    }
    if (!googleWebClientId) {
      showError('Google sign-in is not configured (missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID).');
      return;
    }
    if (Platform.OS === 'ios' && !googleIosClientId) {
      showError('Google sign-in is not configured (missing EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID).');
      return;
    }
    setOauthProvider('google');
    setLoading(true);
    try {
      const tokens = await signInWithGoogleIdTokenNative(googleWebClientId);
      if (!tokens) {
        return;
      }
      await goAfterAuth(await signInWithGoogle(tokens.idToken, tokens.accessToken));
    } catch (err: any) {
      if (err?.code === 'GOOGLE_SIGN_IN_TIMEOUT') {
        showError(
          'Google sign-in timed out. If a Google sheet is still open, dismiss it (swipe down on iOS, or Back on Android), then try again.',
        );
        return;
      }
      const firebaseGoogle =
        err?.code === 'auth/invalid-credential'
          ? 'Google sign-in could not be verified. On Android, register the SHA-1 from android/app/debug.keystore in Firebase for com.moijia.moijia, and use the Web client ID in EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.'
          : undefined;
      showError(
        nativeGoogleSignInHint(err) ??
          firebaseGoogle ??
          authErrorMessage(err?.code) ??
          err?.message ??
          'Failed to sign in',
      );
    } finally {
      setOauthProvider(null);
      setLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (loading) return;
    setError('');
    setOauthProvider('apple');
    setLoading(true);
    try {
      const authed = await signInWithApple();
      goAfterAuth(authed);
    } catch (err: any) {
      if (err?.code === 'ERR_REQUEST_CANCELED') return;
      showError(authErrorMessage(err?.code) ?? err?.message ?? 'Failed to sign in');
    } finally {
      setOauthProvider(null);
      setLoading(false);
    }
  };

  const googleReady =
    Platform.OS === 'web' ||
    (!!googleWebClientId && (Platform.OS !== 'ios' || !!googleIosClientId));
  const appleReady = Platform.OS === 'ios' || Platform.OS === 'web';

  return (
    <View style={styles.container}>
      {emailMode == null ? (
      <>
      <Image
        source={require('../../assets/splash.png')}
        style={[styles.bgImage, wideViewport && styles.bgImageWide]}
        resizeMode={wideViewport ? 'contain' : 'cover'}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
        <View style={styles.signInBlock}>
          <Text style={styles.providerLabel}>Sign in using one of the following methods:</Text>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <View style={styles.providerRow}>
            {appleReady ? (
              <TouchableOpacity
                style={[styles.providerButton, styles.appleProvider, loading && styles.buttonDisabled]}
                onPress={handleAppleSignIn}
                disabled={loading}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Continue with Apple"
              >
                {oauthProvider === 'apple' ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Ionicons name="logo-apple" size={26} color="#fff" />
                )}
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.providerButton, styles.googleProvider, (loading || !googleReady) && styles.buttonDisabled]}
              onPress={handleGoogleSignIn}
              disabled={loading || !googleReady}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
            >
              {oauthProvider === 'google' ? (
                <ActivityIndicator color={Colors.text} />
              ) : (
                <GoogleLogo />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.providerButton, styles.emailProvider, loading && styles.buttonDisabled]}
              onPress={() => openEmail('signin')}
              disabled={loading}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Continue with email"
            >
              <Ionicons name="mail" size={24} color="#18181B" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.actions}>
          <Text style={styles.disclaimer}>
            By continuing, you agree to our{' '}
            <Text
              style={styles.disclaimerLink}
              onPress={() => openLegal('terms')}
              accessibilityRole="link"
            >
              Terms of Service
            </Text>
            {' '}and{' '}
            <Text
              style={styles.disclaimerLink}
              onPress={() => openLegal('privacy')}
              accessibilityRole="link"
            >
              Privacy Policy
            </Text>
            .
          </Text>
        </View>
      </SafeAreaView>
      </>
      ) : (
      <SafeAreaView style={styles.emailSafe} edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.emailHeader}>
          <TouchableOpacity
            onPress={closeEmail}
            disabled={loading}
            hitSlop={12}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={22} color={Colors.text} />
          </TouchableOpacity>
        </View>
        <KeyboardAvoidingView
          style={styles.emailAvoid}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.emailBody}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.emailColumn}>
            <View style={styles.modalBrand}>
              <Image
                source={require('../../assets/favicon.png')}
                style={styles.modalLogo}
                accessibilityLabel="Moijia"
              />
              <Text style={styles.sheetTitle}>
                {emailMode === 'signup' ? 'Sign up' : 'Log in'}
              </Text>
            </View>

              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput
                placeholder="Email"
                placeholderTextColor={Colors.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
                editable={!loading}
              />
              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                placeholder="Password"
                placeholderTextColor={Colors.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                style={styles.input}
                editable={!loading}
              />
              {emailMode === 'signup' && (
                <>
                  <Text style={styles.fieldLabel}>Confirm password</Text>
                  <TextInput
                    placeholder="Confirm password"
                    placeholderTextColor={Colors.textMuted}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry
                    style={styles.input}
                    editable={!loading}
                  />
                </>
              )}

              {emailMode === 'signup' && (
                <View style={styles.termsRow}>
                  <Pressable
                    onPress={() => {
                      setAcceptedTerms((checked) => !checked);
                      setError('');
                    }}
                    disabled={loading}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: acceptedTerms, disabled: loading }}
                    accessibilityLabel="I accept the Terms of Service and Privacy Policy"
                    style={[styles.termsBox, acceptedTerms && styles.termsBoxOn]}
                  >
                    {acceptedTerms ? (
                      <Ionicons name="checkmark" size={14} color={Colors.accentFg} />
                    ) : null}
                  </Pressable>
                  <Text style={styles.termsLabel}>
                    I accept the{' '}
                    <Text
                      style={styles.termsLink}
                      onPress={() => openLegal('terms')}
                      accessibilityRole="link"
                    >
                      Terms of Service
                    </Text>
                    {' '}and{' '}
                    <Text
                      style={styles.termsLink}
                      onPress={() => openLegal('privacy')}
                      accessibilityRole="link"
                    >
                      Privacy Policy
                    </Text>
                    .
                  </Text>
                </View>
              )}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={[styles.emailButton, loading && styles.buttonDisabled]}
                onPress={handleEmailAuth}
                disabled={loading}
                activeOpacity={0.8}
              >
                {loading ? (
                  <ActivityIndicator color={Colors.accentFg} />
                ) : (
                  <Text style={styles.emailButtonText}>
                    {emailMode === 'signup' ? 'Sign up' : 'Log in'}
                  </Text>
                )}
              </TouchableOpacity>

              {emailMode === 'signin' && (
                <TouchableOpacity
                  onPress={handleForgotPassword}
                  disabled={loading}
                  activeOpacity={0.7}
                  style={loading && styles.buttonDisabled}
                >
                  <Text style={styles.inlineLink}>Forgot password?</Text>
                </TouchableOpacity>
              )}

              {emailMode === 'signin' ? (
                <Text style={styles.footerPrompt}>
                  Do not have an account yet?{' '}
                  <Text
                    style={styles.footerLink}
                    onPress={() => openEmail('signup')}
                  >
                    Sign up
                  </Text>
                </Text>
              ) : (
                <Text style={styles.footerPrompt}>
                  Already have an account?{' '}
                  <Text
                    style={styles.footerLink}
                    onPress={() => openEmail('signin')}
                  >
                    Log in
                  </Text>
                </Text>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      )}

      <LegalDocumentModal
        document={legalDoc}
        onClose={() => setLegalDoc(null)}
        onChange={setLegalDoc}
      />
    </View>
  );
}

const styles = createThemedStyles(() => ({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#FAFAF9',
  },
  bgImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    ...(Platform.OS === 'web' ? ({ objectFit: 'cover', objectPosition: 'center center' } as object) : null),
  },
  bgImageWide: Platform.OS === 'web' ? ({ objectFit: 'contain' } as object) : {},
  safe: {
    flex: 1,
  },
  signInBlock: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: 42,
    paddingHorizontal: 28,
    gap: 20,
  },
  actions: {
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  emailSafe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  emailHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailAvoid: {
    flex: 1,
  },
  emailBody: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  emailColumn: {
    width: '100%',
    maxWidth: WEB_APP_MAX_WIDTH,
    alignSelf: 'center',
    gap: 10,
  },
  modalBrand: {
    alignItems: 'center',
    marginBottom: 24,
    gap: 8,
  },
  modalLogo: {
    width: 64,
    height: 64,
  },
  modalWordmark: {
    fontSize: 22,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
    letterSpacing: -0.4,
  },
  sheetTitle: {
    fontSize: 28,
    fontFamily: Fonts.extraBold,
    color: Colors.text,
    textAlign: 'center',
    letterSpacing: -0.6,
    marginTop: 4,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 6,
  },
  termsBox: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  termsBoxOn: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  termsLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.regular,
    color: Colors.textSub,
  },
  termsLink: {
    fontFamily: Fonts.medium,
    color: '#2d668b',
    textDecorationLine: 'underline',
  },
  fieldLabel: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: Colors.text,
    marginTop: 4,
  },
  input: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    fontSize: 16,
    color: Colors.text,
    fontFamily: Fonts.regular,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' as any, outlineWidth: 0 } as any) : {}),
  },
  errorText: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: Colors.notGoing,
  },
  emailButton: {
    paddingVertical: 16,
    borderRadius: Radius.lg,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    marginTop: 8,
  },
  emailButtonText: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: Colors.accentFg,
  },
  inlineLink: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: '#2d668b',
    textAlign: 'center',
    marginTop: 8,
  },
  footerPrompt: {
    paddingTop: 4,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: Colors.text,
    textAlign: 'center',
  },
  footerLink: {
    fontFamily: Fonts.semiBold,
    color: '#2d668b',
  },
  providerLabel: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.medium,
    color: '#71717A',
    textAlign: 'center',
  },
  providerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  providerButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appleProvider: {
    backgroundColor: '#000',
  },
  googleProvider: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  emailProvider: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  disclaimer: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 18,
  },
  disclaimerLink: {
    fontFamily: Fonts.medium,
    color: '#2d668b',
    textDecorationLine: 'underline',
  },
}));
