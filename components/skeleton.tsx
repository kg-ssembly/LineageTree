import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { skeletonWidths } from './skeleton-layout';

const PulseContext = createContext<Animated.Value | null>(null);

/**
 * Grey shapes in the layout of the screen that is loading, gently pulsing together.
 * With reduced motion on they stay still. Screen readers hear one "loading" label.
 */
export function SkeletonGroup({ label, children, style }: { label: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reducedMotion) { pulse.setValue(0.7); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.55, duration: 750, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reducedMotion]);
  return (
    <PulseContext.Provider value={pulse}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={style}>
        {children}
      </View>
    </PulseContext.Provider>
  );
}

export function SkeletonBlock({ width = '100%', height = 14, radius = 8, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const pulse = useContext(PulseContext);
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: theme.colors.surfaceVariant, opacity: pulse ?? 0.7 }, style]}
    />
  );
}

function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }, style]}>{children}</View>;
}

/** Rows with a round avatar and two lines: member lists. */
export function ListSkeleton({ label, rows = 6 }: { label: string; rows?: number }) {
  const widths = skeletonWidths(rows, 7);
  return (
    <SkeletonGroup label={label} style={styles.stack}>
      {widths.map((width, index) => (
        <Card key={index} style={styles.row}>
          <SkeletonBlock width={44} height={44} radius={22} />
          <View style={styles.lines}>
            <SkeletonBlock width={`${width}%`} height={14} />
            <SkeletonBlock width={`${Math.max(25, width - 30)}%`} height={10} />
          </View>
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** Activity cards: a title, a line of text and a button. */
export function FeedSkeleton({ label, items = 3 }: { label: string; items?: number }) {
  const widths = skeletonWidths(items, 3);
  return (
    <SkeletonGroup label={label} style={styles.stack}>
      {widths.map((width, index) => (
        <Card key={index} style={styles.feedCard}>
          <SkeletonBlock width="38%" height={14} />
          <SkeletonBlock width={`${width}%`} height={11} />
          <SkeletonBlock width={120} height={34} radius={17} style={{ marginTop: 6 }} />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

/** A profile: header with portrait, tabs, then the summary card. */
export function ProfileSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} style={[styles.page, styles.stack]}>
      <Card style={styles.row}>
        <SkeletonBlock width={72} height={72} radius={36} />
        <View style={styles.lines}>
          <SkeletonBlock width="30%" height={10} />
          <SkeletonBlock width="55%" height={22} />
          <SkeletonBlock width="25%" height={10} />
        </View>
      </Card>
      <Card style={[styles.row, { justifyContent: 'space-between' }]}>
        {[0, 1, 2, 3, 4].map((index) => <SkeletonBlock key={index} width="16%" height={26} radius={13} />)}
      </Card>
      <Card style={styles.feedCard}>
        <SkeletonBlock width="20%" height={12} />
        <SkeletonBlock width="40%" height={20} />
        <SkeletonBlock width="100%" height={8} radius={4} />
        <View style={[styles.row, { paddingHorizontal: 0 }]}>
          {[0, 1, 2].map((index) => <SkeletonBlock key={index} height={64} radius={14} style={{ flex: 1 }} />)}
        </View>
      </Card>
    </SkeletonGroup>
  );
}

/** Home: greeting, the main card beside a smaller one, then the album row. */
export function HomeSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} style={[styles.page, styles.stack]}>
      <SkeletonBlock width="22%" height={10} />
      <SkeletonBlock width="34%" height={28} />
      <View style={styles.heroRow}>
        <Card style={[styles.feedCard, { flex: 2, minWidth: 260, minHeight: 200 }]}>
          <SkeletonBlock width="25%" height={12} />
          <SkeletonBlock width="70%" height={22} />
          <SkeletonBlock width="90%" height={11} />
          <SkeletonBlock width={150} height={36} radius={18} style={{ marginTop: 'auto' }} />
        </Card>
        <Card style={[styles.feedCard, { flex: 1, minWidth: 200, minHeight: 200 }]}>
          <SkeletonBlock width="50%" height={14} />
          <SkeletonBlock width="80%" height={11} />
        </Card>
      </View>
      <SkeletonBlock width="28%" height={18} />
      <View style={styles.albumRow}>
        {[0, 1, 2, 3].map((index) => <SkeletonBlock key={index} height={110} radius={16} style={{ flex: 1 }} />)}
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1080, alignSelf: 'center', padding: 16 },
  stack: { gap: 12 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lines: { flex: 1, gap: 8 },
  feedCard: { gap: 10 },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  albumRow: { flexDirection: 'row', gap: 10 },
});
