import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { CachedImage, SectionCard } from '../../../../../components';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

export type JournalPrompt = { id: string; personId?: string; text: string; photoUrl?: string };

type JournalCardProps = {
  prompt: JournalPrompt | undefined;
  canAddMemory: boolean;
  canCyclePrompt: boolean;
  onAddMemory: () => void;
  onAnotherPrompt: () => void;
};

/** The home hero: one writing prompt and one memory action. */
export function JournalCard({ prompt, canAddMemory, canCyclePrompt, onAddMemory, onAnotherPrompt }: JournalCardProps) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <SectionCard elevation={0} backgroundColor={theme.colors.primaryContainer} style={styles.card}>
      <Text variant="labelLarge">{t(K.dashboard.ourJournal)}</Text>
      <Text variant="headlineMedium" style={{ color: theme.colors.onPrimaryContainer }}>{prompt?.text ?? t(K.dashboard.storyOnlyYouCanTell)}</Text>
      <Text style={{ color: theme.colors.onPrimaryContainer }}>{t(K.dashboard.journalInvitation)}</Text>
      {prompt?.photoUrl ? <CachedImage uri={prompt.photoUrl} style={styles.promptPhoto} /> : null}
      <View style={styles.spacer} />
      <View style={styles.actions}>
        {canAddMemory ? <Button mode="contained" icon="feather" onPress={onAddMemory}>{t(K.dashboard.addAMemory)}</Button> : null}
        {canCyclePrompt ? <Button icon="refresh" onPress={onAnotherPrompt}>{t(K.dashboard.anotherPrompt)}</Button> : null}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 24, gap: 14, flexGrow: 1 },
  promptPhoto: { width: '100%', height: 150, borderRadius: 12 },
  spacer: { flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
