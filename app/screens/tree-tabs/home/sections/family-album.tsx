import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { CachedImage } from '../../../../../components';
import type { PersonPhoto, PersonRecord } from '../../../../../components/dto/person';
import { formatPersonName } from '../../../../../components/person-formatting';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

export type AlbumMemory = { person: PersonRecord; photo: PersonPhoto };

const STRIP_LIMIT = 12;

/**
 * Recent family photos. A horizontal strip by default, so two or three photos never leave
 * empty grid columns; "View all" switches to a wrapping grid of fixed-width tiles.
 */
export function FamilyAlbum({ memories, wide, onOpenPhoto }: {
  memories: AlbumMemory[];
  wide: boolean;
  onOpenPhoto: (memory: AlbumMemory) => void;
}) {
  const { t } = useI18n();
  const [showAll, setShowAll] = useState(false);
  const tileWidth = wide ? 220 : 160;
  const renderTile = (memory: AlbumMemory) => (
    <Pressable
      key={`${memory.person.id}-${memory.photo.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${t(K.dashboard.viewMemories)}: ${formatPersonName(memory.person)} · ${memory.photo.description || t(K.dashboard.photo)}`}
      onPress={() => onOpenPhoto(memory)}
      style={[styles.tile, { width: tileWidth }]}
    >
      <CachedImage uri={memory.photo.url} style={[styles.photo, { height: wide ? 190 : 130 }]} />
      <Text numberOfLines={2} variant="titleSmall">{memory.photo.description || t(K.dashboard.momentWorthRemembering)}</Text>
      <Text variant="bodySmall">{formatPersonName(memory.person)}</Text>
    </Pressable>
  );

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="titleLarge">{t(K.dashboard.fromTheFamilyAlbum)}</Text>
        {memories.length > 3 ? <Button onPress={() => setShowAll(value => !value)}>{t(showAll ? K.dashboard.showLess : K.dashboard.viewAll)}</Button> : null}
      </View>
      {!memories.length ? <Text>{t(K.dashboard.firstFamilyMemory)}</Text> : showAll ? (
        <View style={styles.grid}>{memories.map(renderTile)}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {memories.slice(0, STRIP_LIMIT).map(renderTile)}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  strip: { gap: 12, paddingBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { gap: 6 },
  photo: { width: '100%', borderRadius: 16 },
});
