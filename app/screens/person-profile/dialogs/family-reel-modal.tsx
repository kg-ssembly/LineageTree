import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import { CachedImage } from '../../../../components';
import type { PersonRecord } from '../../../../components/dto/person';
import { MemoryReactions } from '../../../../components/memory-reactions';
import { reelItems, reelSlideDuration, type ReelItem } from '../../../../components/memories';
import { formatPersonName } from '../../../../components/person-formatting';
import { useI18n } from '../../../../hooks/use-i18n';
import { useReducedMotion } from '../../../../hooks/use-reduced-motion';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { formatVoiceNoteDuration } from '../sections/voice-notes-panel';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0C0A0E' },
  topBar: { position: 'absolute', top: 36, left: 12, right: 12, zIndex: 3, gap: 8 },
  progressRow: { flexDirection: 'row', gap: 4 },
  progressTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  progressFill: { height: 3, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center' },
  slide: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  caption: { position: 'absolute', left: 16, right: 16, bottom: 20, zIndex: 3, maxWidth: 720, alignSelf: 'center', padding: 14, borderRadius: 18, backgroundColor: 'rgba(20,18,24,0.78)', gap: 6 },
  tapZone: { position: 'absolute', top: 120, bottom: 160, width: '30%', zIndex: 2 },
});

function VoiceSlide({ item, playing, onFinished }: { item: Extract<ReelItem, { kind: 'voice' }>; playing: boolean; onFinished: () => void }) {
  const player = useAudioPlayer(item.note.url);
  const status = useAudioPlayerStatus(player);
  const { t } = useI18n();
  useEffect(() => {
    if (playing) player.play(); else player.pause();
  }, [playing, player]);
  useEffect(() => { if (status.didJustFinish) onFinished(); }, [status.didJustFinish, onFinished]);
  return (
    <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 24 }}>
      <View style={{ width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' }}>
        <Icon source={status.playing ? 'microphone' : 'microphone-outline'} size={56} color="#FFFFFF" />
      </View>
      <Text variant="labelLarge" style={{ color: 'rgba(255,255,255,0.8)' }}>{t(K.memoryReact.voiceMemory)}</Text>
      <Text variant="headlineSmall" style={{ color: '#FFFFFF', textAlign: 'center' }}>{item.note.title || t(K.voiceNotes.untitled)}</Text>
      <Text variant="bodyMedium" style={{ color: 'rgba(255,255,255,0.8)' }}>
        {formatVoiceNoteDuration(status.currentTime * 1000)} / {formatVoiceNoteDuration(item.note.durationMs)}{item.note.recordedByLabel ? ` · ${item.note.recordedByLabel}` : ''}
      </Text>
    </View>
  );
}

/** A full-screen slideshow of a person's photos (theirs and ones they are tagged in) and voice memories. */
export function FamilyReelModal({ person, people, visible, onClose }: { person: PersonRecord; people: PersonRecord[]; visible: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  const items = useMemo(() => reelItems(person, people), [person, people]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const item = items[Math.min(index, Math.max(0, items.length - 1))];

  useEffect(() => { if (visible) { setIndex(0); setPlaying(true); } }, [visible]);

  const advance = React.useCallback(() => {
    setIndex((current) => {
      if (current + 1 >= items.length) { setPlaying(false); return current; }
      return current + 1;
    });
  }, [items.length]);
  const goTo = (next: number) => setIndex(Math.max(0, Math.min(items.length - 1, next)));

  // Photos advance on a timer; voice memories advance when the recording ends.
  useEffect(() => {
    if (!visible || !item) return;
    progress.setValue(0);
    if (!reducedMotion) {
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: Platform.OS !== 'web' }).start();
    }
    if (!playing || item.kind === 'voice') return;
    const duration = reelSlideDuration(item);
    const animation = Animated.timing(progress, { toValue: 1, duration, useNativeDriver: false });
    animation.start(({ finished }) => { if (finished) advance(); });
    return () => animation.stop();
  }, [visible, item, playing, reducedMotion, progress, fade, advance]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (event.key === 'ArrowRight') goTo(index + 1);
      if (event.key === 'ArrowLeft') goTo(index - 1);
      if (event.key === ' ') { event.preventDefault(); setPlaying((value) => !value); }
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Modal visible={visible} animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.topBar}>
          <View style={styles.progressRow}>
            {items.map((entry, entryIndex) => (
              <View key={entry.key} style={styles.progressTrack}>
                {entryIndex < index ? <View style={[styles.progressFill, { width: '100%' }]} />
                  : entryIndex === index ? <Animated.View style={[styles.progressFill, { width: entry.kind === 'voice' ? '100%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), opacity: entry.kind === 'voice' ? 0.6 : 1 }]} />
                  : null}
              </View>
            ))}
          </View>
          <View style={styles.header}>
            <Text variant="titleMedium" numberOfLines={1} style={{ color: '#FFFFFF', flex: 1 }}>{t(K.memoryReact.reelTitle, { name: formatPersonName(person) })}</Text>
            {items.length ? (
              <IconButton icon={playing ? 'pause' : 'play'} iconColor="#FFFFFF" containerColor="rgba(255,255,255,0.14)" accessibilityLabel={t(playing ? K.memoryReact.pauseReel : K.memoryReact.resumeReel)}
                onPress={() => { if (!playing && index >= items.length - 1 && item?.kind === 'photo') setIndex(0); setPlaying((value) => !value); }} />
            ) : null}
            <IconButton icon="close" iconColor="#FFFFFF" containerColor="rgba(255,255,255,0.14)" accessibilityLabel={t(K.common.close)} onPress={onClose} />
          </View>
        </View>
        {!item ? (
          <View style={styles.slide}><Text style={{ color: '#FFFFFF', padding: 24, textAlign: 'center' }}>{t(K.memoryReact.reelEmpty)}</Text></View>
        ) : (
          <Animated.View key={item.key} style={[styles.slide, { opacity: fade }]}>
            {item.kind === 'photo'
              ? <CachedImage uri={item.photo.url} style={{ width: '100%', height: '100%' }} contentFit="contain" priority="high" recyclingKey={item.photo.id} />
              : <VoiceSlide item={item} playing={playing && visible} onFinished={advance} />}
          </Animated.View>
        )}
        {items.length > 1 ? <>
          <Pressable style={[styles.tapZone, { left: 0 }]} accessibilityRole="button" accessibilityLabel={t(K.common.previous)} onPress={() => goTo(index - 1)} />
          <Pressable style={[styles.tapZone, { right: 0 }]} accessibilityRole="button" accessibilityLabel={t(K.common.next)} onPress={() => goTo(index + 1)} />
        </> : null}
        {item ? (
          <View style={styles.caption}>
            {item.kind === 'photo' ? (
              <>
                {item.owner.id !== person.id ? <Text variant="labelMedium" style={{ color: 'rgba(255,255,255,0.8)' }}>{t(K.memoryReact.fromProfile, { name: formatPersonName(item.owner) })}</Text> : null}
                {item.photo.description ? <Text variant="bodyLarge" style={{ color: '#FFFFFF' }}>{item.photo.description}</Text> : null}
              </>
            ) : null}
            <MemoryReactions personId={item.owner.id} memoryKind={item.kind} memoryId={item.kind === 'photo' ? item.photo.id : item.note.id} onDark />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
