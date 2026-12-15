import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { celebrationUpdate, type CelebrationRecord, type MilestoneId } from './celebrations';
import { hapticSuccess } from './haptics';
import { useI18n } from '../hooks/use-i18n';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { I18N_KEYS as K } from '../i18n/keys';
import { useTreeStore } from '../stores/tree-store';
import { shadow } from '../constants/shadow';
import { pointerEvents } from '../constants/pointer-events';

const STORAGE_KEY = 'lineagetree-celebrations';
const SHOW_MS = 5200;

const MESSAGE: Record<MilestoneId, string> = {
  'people-10': K.celebrate.people10,
  'people-25': K.celebrate.people25,
  'people-50': K.celebrate.people50,
  'first-photo': K.celebrate.firstPhoto,
  'first-voice': K.celebrate.firstVoice,
};
const ICON: Record<MilestoneId, string> = {
  'people-10': 'sprout',
  'people-25': 'tree-outline',
  'people-50': 'forest',
  'first-photo': 'image-filter-hdr',
  'first-voice': 'microphone-outline',
};
const SPARKS = ['#F2B84B', '#7FB069', '#E07A5F', '#81B29A', '#F4D35E', '#5B8E7D'];

/** A photo seen anywhere is certain; "none" is only certain once everyone is loaded. */
function knownIfLoaded(found: boolean, everyoneLoaded: boolean) {
  return found ? true : everyoneLoaded ? false : null;
}

async function readRecord(id: string): Promise<CelebrationRecord | null> {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}') as Record<string, CelebrationRecord>;
    return all[id] ?? null;
  } catch { return null; }
}

async function writeRecord(id: string, record: CelebrationRecord) {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}') as Record<string, CelebrationRecord>;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [id]: record }));
  } catch { /* a celebration is never worth an error */ }
}

/**
 * Watches the open tree and shows a short, friendly toast when it reaches 10, 25 or
 * 50 people or gets its first photo or voice memory. Reduced motion: no sparkles
 * or sliding, just the message.
 */
export function CelebrationToast() {
  const theme = useTheme();
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const userId = useTreeStore((state) => state.currentUserId);
  const treeId = useTreeStore((state) => state.selectedTreeId);
  const treeDataTreeId = useTreeStore((state) => state.treeDataTreeId);
  const tree = useTreeStore((state) => state.trees.find((entry) => entry.id === state.selectedTreeId) ?? null);
  const people = useTreeStore((state) => state.people);
  const total = useTreeStore((state) => state.graphTotalPeople);
  const complete = useTreeStore((state) => state.graphComplete);
  const loading = useTreeStore((state) => state.loadingTreeData);
  const [queue, setQueue] = useState<MilestoneId[]>([]);
  const busy = useRef(false);

  const ready = Boolean(userId && treeId && treeDataTreeId === treeId && !loading && total > 0);
  // Photos and voice memories are only known for sure once everyone in the tree is loaded.
  const everyoneLoaded = complete || (total > 0 && people.length >= total);
  const facts = useMemo(() => ({
    people: ready ? total : null,
    hasPhoto: ready ? knownIfLoaded(people.some((person) => person.photos.length > 0), everyoneLoaded) : null,
    hasVoice: ready ? knownIfLoaded(people.some((person) => (person.voiceNotes?.length ?? 0) > 0), everyoneLoaded) : null,
  }), [everyoneLoaded, people, ready, total]);

  useEffect(() => {
    if (!ready || !userId || !treeId || busy.current) return;
    const id = `${userId}:${treeId}`;
    busy.current = true;
    void readRecord(id).then(async (stored) => {
      const { show, next, changed } = celebrationUpdate(facts, stored);
      if (changed) await writeRecord(id, next);
      if (show.length) setQueue((current) => [...current, ...show]);
    }).finally(() => { busy.current = false; });
  }, [facts, ready, treeId, userId]);

  const current = queue[0] ?? null;
  const enter = useRef(new Animated.Value(0)).current;
  const sparkle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!current) return;
    hapticSuccess();
    if (reducedMotion) { enter.setValue(1); sparkle.setValue(0); }
    else {
      enter.setValue(0); sparkle.setValue(0);
      Animated.parallel([
        Animated.spring(enter, { toValue: 1, useNativeDriver: Platform.OS !== 'web', friction: 7, tension: 70 }),
        Animated.timing(sparkle, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
      ]).start();
    }
    const timer = setTimeout(() => setQueue((list) => list.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [current, enter, reducedMotion, sparkle]);

  if (!current) return null;
  const message = t(MESSAGE[current], { tree: tree?.name ?? '' });
  return (
    <View style={[styles.layer, pointerEvents.boxNone]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.card,
          { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary },
          { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] },
        ]}
      >
        {!reducedMotion ? SPARKS.map((color, index) => {
          const angle = (Math.PI * 2 * index) / SPARKS.length;
          return (
            <Animated.View
              key={color}
              style={[styles.spark, {
                backgroundColor: color,
                opacity: sparkle.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { translateX: sparkle.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * 46] }) },
                  { translateY: sparkle.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * 34] }) },
                ],
              }, pointerEvents.none]}
            />
          );
        }) : null}
        <View style={[styles.icon, { backgroundColor: theme.colors.primary }]}>
          <MaterialCommunityIcons name={ICON[current] as never} size={22} color={theme.colors.onPrimary} />
        </View>
        <Pressable style={styles.copy} onPress={() => setQueue((list) => list.slice(1))} accessibilityRole="button" accessibilityLabel={`${t(K.celebrate.title)}. ${message}`}>
          <Text variant="titleSmall" style={{ color: theme.colors.onPrimaryContainer }}>{t(K.celebrate.title)}</Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer }}>{message}</Text>
        </Pressable>
        <IconButton icon="close" size={18} accessibilityLabel={t(K.celebrate.dismiss)} onPress={() => setQueue((list) => list.slice(1))} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center', zIndex: 50 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, maxWidth: 520, marginHorizontal: 12, paddingLeft: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, ...shadow({ color: '#000', opacity: 0.12, radius: 16, y: 6, elevation: 6 }) },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  spark: { position: 'absolute', left: 30, top: '50%', width: 8, height: 8, borderRadius: 4 },
});
