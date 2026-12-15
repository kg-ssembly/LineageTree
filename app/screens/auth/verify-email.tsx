import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { ScreenBackground, SectionCard } from '../../../components';
import { useI18n } from '../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../i18n/keys';
import { needsEmailVerification } from '../../../providers/account-security';
import { useAuthStore } from '../../../stores/auth-store';

const RESEND_COOLDOWN_SECONDS = 60;

/** Shown instead of the app until an email and password account verifies its address. */
export default function VerifyEmailScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const firebaseUser = useAuthStore((state) => state.firebaseUser);
  const verifyAccountEmail = useAuthStore((state) => state.verifyAccountEmail);
  const checkEmailVerification = useAuthStore((state) => state.checkEmailVerification);
  const signOut = useAuthStore((state) => state.signOut);
  const accountError = useAuthStore((state) => state.accountError);
  const [busy, setBusy] = useState<'check' | 'resend' | 'signOut' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!resendAt) return undefined;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= resendAt) setResendAt(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  const secondsLeft = resendAt ? Math.max(0, Math.ceil((resendAt - now) / 1000)) : 0;

  const check = async () => {
    setBusy('check'); setMessage(null);
    try {
      await checkEmailVerification();
      // The navigator leaves this screen by itself once the account is verified.
      if (needsEmailVerification(useAuthStore.getState().firebaseUser)) setMessage(t(K.verifyEmail.notYet));
    } catch {
      // The store shows its own account error.
    } finally { setBusy(null); }
  };

  const resend = async () => {
    setBusy('resend'); setMessage(null);
    try {
      await verifyAccountEmail();
      setMessage(t(K.verifyEmail.sent));
      setNow(Date.now());
      setResendAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch {
      // The store shows its own account error, for example after too many requests.
    } finally { setBusy(null); }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackground />
      <ScrollView contentContainerStyle={styles.page}>
        <SectionCard style={styles.card}>
          <Text variant="headlineSmall" accessibilityRole="header">{t(K.verifyEmail.title)}</Text>
          <Text variant="bodyLarge">{t(K.verifyEmail.body, { email: firebaseUser?.email ?? '' })}</Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.verifyEmail.why)}</Text>
          {message ? <Text variant="bodyMedium" accessibilityLiveRegion="polite" style={{ color: theme.colors.primary }}>{message}</Text> : null}
          {accountError ? <Text variant="bodyMedium" accessibilityRole="alert" style={{ color: theme.colors.error }}>{accountError}</Text> : null}
          <View style={styles.actions}>
            <Button mode="contained" icon="check" onPress={() => { void check(); }} loading={busy === 'check'} disabled={busy !== null}>
              {t(K.verifyEmail.verified)}
            </Button>
            <Button mode="outlined" icon="email-fast-outline" onPress={() => { void resend(); }} loading={busy === 'resend'} disabled={busy !== null || secondsLeft > 0}>
              {secondsLeft > 0 ? t(K.verifyEmail.resendIn, { seconds: String(secondsLeft) }) : t(K.verifyEmail.resend)}
            </Button>
            <Button mode="text" onPress={() => { setBusy('signOut'); void signOut().finally(() => setBusy(null)); }} disabled={busy !== null}>
              {t(K.verifyEmail.signOut)}
            </Button>
          </View>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.verifyEmail.useAnother)}</Text>
        </SectionCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 20, alignItems: 'center' },
  card: { width: '100%', maxWidth: 520, gap: 14, padding: 24 },
  actions: { gap: 10, marginTop: 4 },
});
