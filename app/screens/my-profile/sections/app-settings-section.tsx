import { SignInMethodsSection } from './sign-in-methods-section';
import { PerformanceDiagnostics } from '../../../../components/performance-diagnostics';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, RadioButton, SegmentedButtons, Switch, Text, TextInput, useTheme } from 'react-native-paper';
import { BIRTHDAY_REMINDERS_SUPPORTED, requestBirthdayReminderPermission } from '../../../../components/birthday-notifications';
import { useReminderStore } from '../../../../stores/reminder-store';
import { GlobalStyles, Reveal, SectionCard } from '../../../../components';
import type { ThemePreference } from '../../../../constants/theme';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { useAuthStore } from '../../../../stores/auth-store';
import { useThemeStore } from '../../../../stores/theme-store';
import { getFamilyMemberCardStyle } from '../../profile-shared/profile-card-shared';

export type UserProfileTabProps = {
  onSignOut: () => void;
  authLoading: boolean;
};

const styles = StyleSheet.create({
  sectionSubtitle: {
    marginTop: 4,
  },
  editNameRow: {
    gap: 12,
    marginTop: 16,
  },
  editNameInput: {
    width: '100%',
  },
  saveNameButton: {
    alignSelf: 'flex-start',
    borderRadius: 999,
  },
  themeSwitch: {
    marginTop: 16,
  },
  appearanceHint: {
    marginTop: 16,
    borderRadius: 20,
    padding: 16,
  },
  languageChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  signOutButton: {
    marginTop: 16,
  },
  signOutButtonContent: {
    height: 48,
  },
  card: {
    marginBottom: 0,
  },
  dangerActions: {
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 16,
  },
});

export function AppSettingsSection({ onSignOut, authLoading }: UserProfileTabProps) {
  const theme = useTheme();
  const birthdayRemindersEnabled = useReminderStore((state) => state.birthdayRemindersEnabled);
  const setBirthdayRemindersEnabled = useReminderStore((state) => state.setBirthdayRemindersEnabled);
  const [reminderPermissionDenied, setReminderPermissionDenied] = useState(false);
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const [savingLanguage, setSavingLanguage] = useState(false);
  const { language, languages, setLanguage, t } = useI18n();
  const { user, updateDisplayName, updatePreferredLanguage, accountBusy, accountError, clearAccountFeedback, deleteAccount } = useAuthStore();
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const [editName, setEditName] = useState(user?.displayName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  useEffect(() => {
    setEditName(user?.displayName ?? '');
  }, [user?.displayName]);

  const isDirty = editName.trim() !== (user?.displayName ?? '').trim();
  const handleSaveName = async () => {
    if (!editName.trim()) {
      setNameError(t(K.settings.displayNameEmpty));
      return;
    }

    setNameError(null);
    setSavingName(true);
    try {
      await updateDisplayName(editName.trim());
    } catch {
      setNameError(t(K.settings.failedToUpdateName));
    } finally {
      setSavingName(false);
    }
  };

  const handleLanguageChange = async (nextLanguage: typeof language) => {
    setSavingLanguage(true); setLanguageError('');
    try { await updatePreferredLanguage(nextLanguage); await setLanguage(nextLanguage); setLanguagePickerVisible(false); }
    catch { setLanguageError(t(K.myProfile.languageCouldNotBeSavedPlease)); }
    finally { setSavingLanguage(false); }
  };

  const handleBirthdayRemindersChange = async (next: boolean) => {
    setReminderPermissionDenied(false);
    if (next && !(await requestBirthdayReminderPermission())) {
      setReminderPermissionDenied(true);
      return;
    }
    await setBirthdayRemindersEnabled(next);
  };

  return (
    <>
      <Reveal delay={80}>
        <SectionCard variant="tree" style={[getFamilyMemberCardStyle(theme), styles.card]}>
        <Text variant="headlineSmall" style={{ color: theme.colors.onSurface }}>{t(K.myProfile.accountName)}</Text>
        <Text variant="bodySmall" style={[styles.sectionSubtitle, { color: theme.colors.onSurfaceVariant }]}>
          {t(K.settings.changeDisplayName)}
        </Text>
        <View style={styles.editNameRow}>
          <TextInput
            label={t(K.settings.displayName)}
            value={editName}
            onChangeText={(value) => {
              setEditName(value);
              setNameError(null);
            }}
            mode="outlined"
            style={styles.editNameInput}
            error={!!nameError}
            disabled={savingName}
          />
          <Button mode="contained" icon="content-save-outline" onPress={handleSaveName} disabled={savingName || !isDirty} style={styles.saveNameButton}>
            {t(K.common.saveChanges)}
          </Button>
        </View>
        {nameError ? <Text variant="bodySmall" style={{ color: theme.colors.error, marginTop: 4 }}>{nameError}</Text> : null}
        </SectionCard>
      </Reveal>

      <Reveal delay={100}>
        <SectionCard variant="tree" style={[getFamilyMemberCardStyle(theme), styles.card]}>
        <Text variant="headlineSmall" style={{ color: theme.colors.onSurface }}>{t(K.settings.appearance)}</Text>
        <Text variant="bodySmall" style={[styles.sectionSubtitle, { color: theme.colors.onSurfaceVariant }]}>
          {t(K.settings.switchLightDarkModes)}
        </Text>
        <SegmentedButtons
          key={`appearance-${theme.dark ? 'dark' : 'light'}-${preference}`}
          value={preference}
          onValueChange={(value) => setPreference(value as ThemePreference)}
          buttons={[
            { value: 'light', label: t(K.common.light), icon: 'white-balance-sunny' },
            { value: 'dark', label: t(K.common.dark), icon: 'weather-night' },
          ]}
          style={styles.themeSwitch}
        />

        </SectionCard>
      </Reveal>

      <Reveal delay={120}>
        <SectionCard variant="tree" style={[getFamilyMemberCardStyle(theme), styles.card]}>
        <Text variant="headlineSmall" style={{ color: theme.colors.onSurface }}>{t(K.settings.appLanguage)}</Text>
        <Text variant="bodySmall" style={[styles.sectionSubtitle, { color: theme.colors.onSurfaceVariant }]}>
          {t(K.settings.chooseLanguage)}
        </Text>
        <Button mode="outlined" icon="translate" style={{ marginTop: 16, alignSelf: 'flex-start' }} onPress={() => setLanguagePickerVisible(true)}>{languages.find(option => option.code === language)?.nativeName}</Button>
        <Portal><Dialog visible={languagePickerVisible} onDismiss={() => { if (!savingLanguage) setLanguagePickerVisible(false); }} style={[GlobalStyles.dialogChrome.dialog, { maxWidth: 480, maxHeight: '80%', backgroundColor: theme.colors.surface }]}>
          <Dialog.Title>{t(K.settings.appLanguage)}</Dialog.Title>
          <Dialog.ScrollArea style={GlobalStyles.dialogChrome.scrollArea}><ScrollView>{languages.map(option => <RadioButton.Item key={option.code} label={option.nativeName} value={option.code} status={option.code === language ? 'checked' : 'unchecked'} disabled={savingLanguage} onPress={() => void handleLanguageChange(option.code)} />)}</ScrollView></Dialog.ScrollArea>
          {languageError ? <Dialog.Content><Text style={{ color: theme.colors.error }}>{languageError}</Text></Dialog.Content> : null}
          <Dialog.Actions><Button disabled={savingLanguage} onPress={() => setLanguagePickerVisible(false)}>{t(K.common.close)}</Button></Dialog.Actions>
        </Dialog></Portal>
        </SectionCard>
      </Reveal>

      <Reveal delay={130}>
        <SectionCard variant="tree" style={[getFamilyMemberCardStyle(theme), styles.card]}>
          <Text variant="headlineSmall" style={{ color: theme.colors.onSurface }}>{t(K.reminders.settingTitle)}</Text>
          <Text variant="bodySmall" style={[styles.sectionSubtitle, { color: theme.colors.onSurfaceVariant }]}>
            {t(BIRTHDAY_REMINDERS_SUPPORTED ? K.reminders.settingSummary : K.reminders.settingWebSummary)}
          </Text>
          {BIRTHDAY_REMINDERS_SUPPORTED ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 12 }}>
              <Text variant="bodyLarge" style={{ flex: 1 }}>{t(K.reminders.toggleLabel)}</Text>
              <Switch
                value={birthdayRemindersEnabled}
                accessibilityLabel={t(K.reminders.toggleLabel)}
                onValueChange={(next) => { void handleBirthdayRemindersChange(next); }}
              />
            </View>
          ) : null}
          {reminderPermissionDenied ? <HelperText type="error" visible>{t(K.reminders.permissionDenied)}</HelperText> : null}
        </SectionCard>
      </Reveal>

      <SignInMethodsSection />

      <PerformanceDiagnostics />

      <Reveal delay={140}>
        <SectionCard variant="tree" style={[getFamilyMemberCardStyle(theme), styles.card, { borderColor: theme.colors.error }]}>
          <Text variant="headlineSmall" style={{ color: theme.colors.error }}>{t(K.myProfile.deleteAccount)}</Text>
          <Text variant="bodySmall" style={[styles.sectionSubtitle, { color: theme.colors.onSurfaceVariant }]}>
            {t(K.myProfile.permanentlyRemoveAnUnusedLoginAnd)}
          </Text>
          <View style={styles.dangerActions}>
            <Button
              mode="outlined"
              icon="delete-forever-outline"
              textColor={theme.colors.error}
              disabled={accountBusy}
              onPress={() => {
                clearAccountFeedback();
                setDeleteConfirmation('');
                setDeleteDialogVisible(true);
              }}
            >
              {t(K.myProfile.deleteMyAccount)}
            </Button>
          </View>
        </SectionCard>
      </Reveal>

      <Portal>
        <Dialog
          visible={deleteDialogVisible}
          onDismiss={() => { if (!accountBusy) setDeleteDialogVisible(false); }}
          style={[GlobalStyles.dialogChrome.dialog, { maxWidth: 480, backgroundColor: theme.colors.surface }]}
        >
          <Dialog.Title>{t(K.myProfile.permanentlyDeleteAccount)}</Dialog.Title>
          <Dialog.Content style={{ gap: 12 }}>
            <Text>{t(K.myProfile.thisCannotBeUndoneTypeDelete)}</Text>
            <TextInput
              mode="outlined"
              label={t(K.myProfile.typeDelete)}
              autoCapitalize="characters"
              value={deleteConfirmation}
              onChangeText={(value) => { setDeleteConfirmation(value); clearAccountFeedback(); }}
              disabled={accountBusy}
            />
            {accountError ? <Text style={{ color: theme.colors.error }}>{accountError}</Text> : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button disabled={accountBusy} onPress={() => setDeleteDialogVisible(false)}>{t(K.common.cancel)}</Button>
            <Button
              mode="contained"
              buttonColor={theme.colors.error}
              loading={accountBusy}
              disabled={accountBusy || deleteConfirmation.trim().toUpperCase() !== 'DELETE'}
              onPress={() => { void deleteAccount().catch(() => {}); }}
            >
              {t(K.myProfile.deletePermanently)}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Button mode="outlined" icon="logout" onPress={onSignOut} disabled={authLoading || accountBusy} contentStyle={styles.signOutButtonContent} style={styles.signOutButton} buttonColor={theme.colors.surface} textColor={theme.colors.primary}>
        {t(K.common.logOut)}
      </Button>
    </>
  );
}
