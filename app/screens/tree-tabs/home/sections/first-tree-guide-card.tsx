import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { SectionCard } from '../../../../../components';
import type { PersonRecord } from '../../../../../components/dto/person';
import type { GuideStep } from '../../../../../components/first-tree-guide';
import { formatPersonNameShort } from '../../../../../components/person-formatting';
import { useI18n } from '../../../../../hooks/use-i18n';
import { useReducedMotion } from '../../../../../hooks/use-reduced-motion';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

/**
 * Guided first-tree builder: one card at a time, your parents first, then each
 * parent's parents. Adding goes through the normal add-person form, so approvals
 * and permissions work as everywhere else.
 */
export function FirstTreeGuideCard({ step, child, filled, total, onAdd, onSkip, onNotNow }: {
  step: GuideStep;
  child: PersonRecord | null;
  filled: number;
  total: number;
  onAdd: () => void;
  onSkip: () => void;
  onNotNow: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const enter = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;

  // Each new card slides in from the right.
  useEffect(() => {
    if (reducedMotion) { enter.setValue(1); return; }
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, useNativeDriver: false, friction: 8, tension: 60 }).start();
  }, [enter, reducedMotion, step.key]);

  const name = child ? child.firstName?.trim() || formatPersonNameShort(child) : '';
  const title = step.kind === 'parent'
    ? t(step.parentsSoFar === 0 ? K.firstTree.firstParentTitle : K.firstTree.secondParentTitle)
    : t(step.parentsSoFar === 0 ? K.firstTree.grandparentTitle : K.firstTree.otherGrandparentTitle, { name });
  const body = step.kind === 'parent' ? t(K.firstTree.parentBody) : t(K.firstTree.grandparentBody, { name });
  const addLabel = step.kind === 'parent' ? t(K.firstTree.addParent) : t(K.firstTree.addParentOf, { name });

  return (
    <SectionCard elevation={0} backgroundColor={theme.colors.primaryContainer} style={styles.card}>
      <View style={styles.header}>
        <Text variant="labelLarge" style={{ color: theme.colors.onPrimaryContainer }}>{t(K.firstTree.eyebrow)}</Text>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.firstTree.progress, { filled, total })}</Text>
      </View>
      <View style={styles.dots} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: filled }} accessibilityLabel={t(K.firstTree.progress, { filled, total })}>
        {Array.from({ length: total }, (_, index) => (
          <View key={index} style={[styles.dot, { backgroundColor: theme.colors.primary, opacity: index < filled ? 1 : index === filled ? 0.5 : 0.2, width: index === filled ? 22 : 8 }]} />
        ))}
      </View>
      <Animated.View
        style={{
          gap: 10,
          opacity: enter,
          transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }],
        }}
      >
        <Text variant="headlineSmall" accessibilityRole="header" style={{ color: theme.colors.onPrimaryContainer }}>{title}</Text>
        <Text style={{ color: theme.colors.onPrimaryContainer }}>{body}</Text>
        <View style={styles.actions}>
          <Button mode="contained" icon="account-plus-outline" onPress={onAdd}>{addLabel}</Button>
          <Button mode="text" onPress={onSkip}>{t(K.firstTree.skip)}</Button>
          <Button mode="text" onPress={onNotNow} textColor={theme.colors.onSurfaceVariant}>{t(K.firstTree.notNow)}</Button>
        </View>
      </Animated.View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 24, gap: 12, flexGrow: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { height: 8, borderRadius: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 4 },
});
