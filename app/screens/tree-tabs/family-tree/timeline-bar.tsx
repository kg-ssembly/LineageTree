import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, View, type LayoutChangeEvent } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { PanelSurface } from '../../../../components';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import {
  eventMarkers, eventsInYear, fractionForYear, yearAtFraction,
  type TimelineEvent, type TimelineEventKind,
} from '../../../../components/family-timeline';
import { shadow } from '../../../../constants/shadow';
import { pointerEvents } from '../../../../constants/pointer-events';

type Props = {
  year: number;
  range: { min: number; max: number };
  events: TimelineEvent[];
  aliveCount: number;
  nameFor: (personId: string) => string;
  onChangeYear: (year: number) => void;
  onClose: () => void;
};

const TRACK_HEIGHT = 36;
const PLAY_DURATION_MS = 12000;

export function TimelineBar({ year, range, events, aliveCount, nameFor, onChangeYear, onClose }: Props) {
  const theme = useTheme();
  const { t } = useI18n();
  const [trackWidth, setTrackWidth] = useState(0);
  const [playing, setPlaying] = useState(false);
  const trackRef = useRef<View>(null);
  const trackLeft = useRef(0);
  const latest = useRef({ range, trackWidth, onChangeYear, year });
  latest.current = { range, trackWidth, onChangeYear, year };

  const kindColors: Record<TimelineEventKind, string> = {
    birth: theme.colors.primary,
    marriage: (theme.colors as any).tertiary ?? theme.colors.secondary,
    move: theme.colors.secondary,
    death: theme.colors.outline,
    milestone: theme.colors.onSurfaceVariant,
  };
  const markers = useMemo(() => eventMarkers(events, range), [events, range]);
  const thisYear = useMemo(() => eventsInYear(events, year), [events, year]);

  const describe = (event: TimelineEvent) => {
    const name = nameFor(event.personId);
    if (event.kind === 'milestone') return t(K.timeline.milestone, { name, title: event.title });
    const key = { birth: K.timeline.birth, marriage: K.timeline.marriage, move: K.timeline.move, death: K.timeline.death }[event.kind];
    return t(key, { name });
  };
  const caption = thisYear.length
    ? [thisYear.slice(0, 3).map(describe).join(' · '), thisYear.length > 3 ? t(K.timeline.moreEvents, { count: thisYear.length - 3 }) : ''].filter(Boolean).join(' ')
    : t(K.timeline.nothingThisYear);

  // Playing walks from the chosen year to the end in about twelve seconds.
  useEffect(() => {
    if (!playing) return;
    const span = range.max - range.min;
    const stepMs = Math.max(40, PLAY_DURATION_MS / Math.max(1, span));
    const timer = setInterval(() => {
      const current = latest.current;
      current.onChangeYear(Math.min(current.range.max, current.year + 1));
    }, stepMs);
    return () => clearInterval(timer);
  }, [playing, range.max, range.min]);
  useEffect(() => { if (playing && year >= range.max) setPlaying(false); }, [playing, year, range.max]);

  const yearFromPageX = (pageX: number) => {
    const { range: r, trackWidth: w } = latest.current;
    return yearAtFraction(r, w ? (pageX - trackLeft.current) / w : 0);
  };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (event) => {
      setPlaying(false);
      trackRef.current?.measure?.((_x, _y, _w, _h, pageX) => { trackLeft.current = pageX; latest.current.onChangeYear(yearFromPageX(event.nativeEvent.pageX)); });
      latest.current.onChangeYear(yearFromPageX(event.nativeEvent.pageX));
    },
    onPanResponderMove: (event) => latest.current.onChangeYear(yearFromPageX(event.nativeEvent.pageX)),
  }), []);

  const onTrackLayout = (event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
    trackRef.current?.measure?.((_x, _y, _w, _h, pageX) => { trackLeft.current = pageX; });
  };
  const thumbLeft = fractionForYear(range, year) * trackWidth;
  const step = (delta: number) => { setPlaying(false); onChangeYear(Math.min(range.max, Math.max(range.min, year + delta))); };

  return (
    <PanelSurface elevation={2} style={{ borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, gap: 4, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <IconButton
          icon={playing ? 'pause' : 'play'}
          mode="contained-tonal"
          size={20}
          accessibilityLabel={t(playing ? K.timeline.pause : K.timeline.play)}
          onPress={() => {
            if (!playing && year >= range.max) onChangeYear(range.min);
            setPlaying((value) => !value);
          }}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="titleMedium" style={{ fontWeight: '700' }} accessibilityLiveRegion="polite">{t(K.timeline.yearLabel, { year })}</Text>
          <Text variant="bodySmall" numberOfLines={1} style={{ color: theme.colors.onSurfaceVariant }}>{t(K.timeline.aliveCount, { count: aliveCount })}</Text>
        </View>
        <IconButton icon="close" size={20} accessibilityLabel={t(K.timeline.close)} onPress={onClose} />
      </View>
      <View
        ref={trackRef}
        onLayout={onTrackLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t(K.timeline.slider)}
        accessibilityValue={{ min: range.min, max: range.max, now: year, text: String(year) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        {...(Platform.OS === 'web' ? {
          focusable: true,
          onKeyDown: (event: any) => {
            const key = event.nativeEvent?.key ?? event.key;
            if (key === 'ArrowRight' || key === 'ArrowUp') { event.preventDefault?.(); step(event.shiftKey ? 10 : 1); }
            if (key === 'ArrowLeft' || key === 'ArrowDown') { event.preventDefault?.(); step(event.shiftKey ? -10 : -1); }
            if (key === 'Home') { event.preventDefault?.(); step(range.min - year); }
            if (key === 'End') { event.preventDefault?.(); step(range.max - year); }
          },
        } as any : null)}
        style={{ height: TRACK_HEIGHT, justifyContent: 'center', ...(Platform.OS === 'web' ? ({ cursor: 'pointer', touchAction: 'none' } as any) : null) }}
        {...responder.panHandlers}
      >
        <View style={[{ height: 4, borderRadius: 2, backgroundColor: theme.colors.surfaceVariant }, pointerEvents.none]} />
        <View style={[{ position: 'absolute', left: 0, height: 4, borderRadius: 2, width: thumbLeft, backgroundColor: theme.colors.primary }, pointerEvents.none]} />
        {trackWidth > 0 ? markers.map((marker) => (
          <View
            key={`${marker.fraction}-${marker.kind}`}
            style={[{
              position: 'absolute',
              left: marker.fraction * trackWidth - 1.5,
              top: marker.kind === 'birth' ? 4 : marker.kind === 'death' ? 24 : marker.kind === 'marriage' ? 8 : 20,
              width: 3,
              height: Math.min(8, 3 + marker.count),
              borderRadius: 1.5,
              backgroundColor: kindColors[marker.kind],
            }, pointerEvents.none]}
          />
        )) : null}
        <View
          style={[{
            position: 'absolute', left: thumbLeft - 9, width: 18, height: 18, borderRadius: 9,
            backgroundColor: theme.colors.primary, borderWidth: 3, borderColor: theme.colors.surface,
            ...shadow({ color: '#000', opacity: 0.2, radius: 3, y: 1, elevation: 2 }),
          }, pointerEvents.none]}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{range.min}</Text>
        <View style={{ flexDirection: 'row', gap: 10, flexShrink: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
          {([['birth', K.timeline.legendBirth], ['marriage', K.timeline.legendMarriage], ['move', K.timeline.legendMove], ['death', K.timeline.legendDeath]] as const).map(([kind, key]) => (
            <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: kindColors[kind] }} />
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(key)}</Text>
            </View>
          ))}
        </View>
        <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{range.max}</Text>
      </View>
      <Text variant="bodySmall" numberOfLines={2}>{caption}</Text>
    </PanelSurface>
  );
}
