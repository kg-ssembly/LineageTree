import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { CachedImage, SectionCard } from '../../../../../components';
import { swipeDirection } from '../../../../../components/memories';
import { useI18n } from '../../../../../hooks/use-i18n';
import { useReducedMotion } from '../../../../../hooks/use-reduced-motion';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

export type JournalPrompt = { id: string; personId?: string; text: string; photoUrl?: string };

type JournalCardProps = {
  prompt: JournalPrompt | undefined;
  promptIndex?: number;
  promptCount?: number;
  canAddMemory: boolean;
  canCyclePrompt: boolean;
  /** Shown when the prompt has someone to save a voice answer to. */
  canRecordAnswer?: boolean;
  onAddMemory: () => void;
  onRecordAnswer?: () => void;
  onAnotherPrompt: () => void;
  onPreviousPrompt?: () => void;
};

/** The home hero: one writing prompt and one memory action. Swipe sideways for another prompt. */
export function JournalCard({ prompt, promptIndex = 0, promptCount = 1, canAddMemory, canCyclePrompt, canRecordAnswer, onAddMemory, onRecordAnswer, onAnotherPrompt, onPreviousPrompt }: JournalCardProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const offset = useRef(new Animated.Value(0)).current;
  const latest = useRef({ onAnotherPrompt, onPreviousPrompt, canCyclePrompt, reducedMotion });
  latest.current = { onAnotherPrompt, onPreviousPrompt, canCyclePrompt, reducedMotion };

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => latest.current.canCyclePrompt && Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderMove: (_event, gesture) => { if (!latest.current.reducedMotion) offset.setValue(gesture.dx * 0.6); },
    onPanResponderRelease: (_event, gesture) => {
      const direction = swipeDirection(gesture.dx, gesture.dy, gesture.vx);
      if (direction === 1) latest.current.onAnotherPrompt();
      if (direction === -1) (latest.current.onPreviousPrompt ?? latest.current.onAnotherPrompt)();
      if (latest.current.reducedMotion) { offset.setValue(0); return; }
      if (direction !== 0) offset.setValue(-direction * 40);
      Animated.spring(offset, { toValue: 0, useNativeDriver: Platform.OS !== 'web', friction: 8 }).start();
    },
    onPanResponderTerminate: () => { offset.setValue(0); },
  }), [offset]);

  return (
    <SectionCard elevation={0} backgroundColor={theme.colors.primaryContainer} style={styles.card}>
      <View style={styles.headerRow}>
        <Text variant="labelLarge" style={{ flex: 1 }}>{t(K.dashboard.ourJournal)}</Text>
        {canCyclePrompt ? (
          <>
            <IconButton icon="chevron-left" size={20} style={styles.navButton} accessibilityLabel={t(K.memoryReact.previousPrompt)} onPress={onPreviousPrompt ?? onAnotherPrompt} />
            <Text variant="labelMedium" style={{ color: theme.colors.onPrimaryContainer }} accessibilityLabel={t(K.memoryReact.albumCounter, { index: promptIndex + 1, count: promptCount })}>{promptIndex + 1}/{promptCount}</Text>
            <IconButton icon="chevron-right" size={20} style={styles.navButton} accessibilityLabel={t(K.memoryReact.nextPrompt)} onPress={onAnotherPrompt} />
          </>
        ) : null}
      </View>
      <Animated.View {...responder.panHandlers} style={{ gap: 14, transform: [{ translateX: offset }], ...(Platform.OS === 'web' ? ({ touchAction: 'pan-y', cursor: canCyclePrompt ? 'grab' : undefined, userSelect: 'none' } as any) : null) }}>
        <Text variant="headlineMedium" accessibilityLiveRegion="polite" style={{ color: theme.colors.onPrimaryContainer }}>{prompt?.text ?? t(K.dashboard.storyOnlyYouCanTell)}</Text>
        <Text style={{ color: theme.colors.onPrimaryContainer }}>{t(K.dashboard.journalInvitation)}</Text>
        {prompt?.photoUrl ? <CachedImage uri={prompt.photoUrl} style={styles.promptPhoto} /> : null}
        {canCyclePrompt ? <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer, opacity: 0.75 }}>{t(K.memoryReact.swipeHint)}</Text> : null}
      </Animated.View>
      <View style={styles.spacer} />
      <View style={styles.actions}>
        {canAddMemory ? <Button mode="contained" icon="feather" onPress={onAddMemory}>{t(K.dashboard.addAMemory)}</Button> : null}
        {canRecordAnswer && onRecordAnswer ? <Button mode="contained-tonal" icon="microphone" onPress={onRecordAnswer}>{t(K.memoryReact.recordAnswer)}</Button> : null}
        {canCyclePrompt ? <Button icon="refresh" onPress={onAnotherPrompt}>{t(K.dashboard.anotherPrompt)}</Button> : null}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 24, gap: 14, flexGrow: 1, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  navButton: { margin: 0 },
  promptPhoto: { width: '100%', height: 150, borderRadius: 12 },
  spacer: { flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
