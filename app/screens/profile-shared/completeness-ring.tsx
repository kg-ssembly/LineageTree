import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { ringSegments, type CompletenessField } from '../../../components/profile-completeness';
import { useI18n } from '../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../i18n/keys';
import { pointerEvents } from '../../../constants/pointer-events';

const SIZE = 92;
const THICKNESS = 9;
const RADIUS = SIZE / 2 - THICKNESS / 2 - 1;
// Each segment lies along the ring, with a small gap between them.
const SEGMENT_LENGTH = (2 * Math.PI * RADIUS) / 6 - 8;

const NEXT_LABEL = {
  birthDate: K.completeness.nextBirthDate,
  birthPlace: K.completeness.nextBirthPlace,
  story: K.completeness.nextStory,
  photo: K.completeness.nextPhoto,
  parents: K.completeness.nextParents,
  family: K.completeness.nextFamily,
} as const;

/**
 * A ring that fills as the profile is completed. When the person can edit, tapping
 * it goes straight to the next missing detail.
 */
export function CompletenessRing({ checks, progress, next, textColor, subtextColor, onPress }: {
  checks: readonly boolean[];
  progress: number;
  next: CompletenessField | null;
  textColor: string;
  subtextColor: string;
  onPress?: (field: CompletenessField) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const nextLabel = next ? t(NEXT_LABEL[next]) : t(K.completeness.complete);
  const pressable = Boolean(next && onPress);
  return (
    <Pressable
      disabled={!pressable}
      onPress={() => { if (next) onPress?.(next); }}
      accessibilityRole={pressable ? 'button' : 'progressbar'}
      accessibilityLabel={t(K.completeness.ringLabel, { percent })}
      accessibilityHint={pressable ? t(K.completeness.ringHint, { next: nextLabel }) : undefined}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.wrap, pressable && (pressed || hovered) ? { opacity: 0.85, transform: [{ scale: 0.98 }] } : null]}
    >
      <View style={styles.ring}>
        {ringSegments(checks).map((segment) => (
          <View
            key={segment.field}
            style={[
              styles.segment,
              {
                backgroundColor: segment.done || segment.field === next ? theme.colors.primary : textColor,
                opacity: segment.done ? 1 : segment.field === next ? 0.45 : 0.18,
                transform: [{ rotate: `${segment.angle}deg` }, { translateY: -RADIUS }],
              },
            ]}
          />
        ))}
        <View style={[styles.center, pointerEvents.none]}>
          <Text variant="titleLarge" style={{ color: textColor, fontWeight: '700' }}>{percent}%</Text>
        </View>
      </View>
      <Text variant="labelSmall" numberOfLines={2} style={[styles.caption, { color: pressable ? theme.colors.primary : subtextColor }]}>
        {pressable ? `${nextLabel} ›` : nextLabel}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', width: 120, gap: 4, flexShrink: 0 },
  ring: { width: SIZE, height: SIZE },
  segment: {
    position: 'absolute',
    left: SIZE / 2 - SEGMENT_LENGTH / 2,
    top: SIZE / 2 - THICKNESS / 2,
    width: SEGMENT_LENGTH,
    height: THICKNESS,
    borderRadius: THICKNESS / 2,
  },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  caption: { textAlign: 'center' },
});
