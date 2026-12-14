import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Button, Text } from 'react-native-paper';
import { AppSearchbar, CachedImage } from '../../../../../components';
import { getDisplayPersonPhoto, type PersonRecord } from '../../../../../components/dto/person';
import { formatPersonName } from '../../../../../components/person-formatting';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

const PREVIEW_COUNT = 7;

/** "Our people": searchable avatars, recently opened people first. */
export function FamilyDirectory({ people, recentIds, onOpenPerson }: {
  people: PersonRecord[];
  recentIds: string[];
  onOpenPerson: (person: PersonRecord) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const directory = useMemo(() => [...people].filter(person => formatPersonName(person).toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    .sort((a, b) => {
      const ai = recentIds.indexOf(a.id); const bi = recentIds.indexOf(b.id);
      return (ai < 0 ? Infinity : ai) - (bi < 0 ? Infinity : bi) || formatPersonName(a).localeCompare(formatPersonName(b));
    }), [people, query, recentIds]);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="titleLarge">{t(K.dashboard.ourPeople)}</Text>
        {people.length > PREVIEW_COUNT ? <Button onPress={() => setShowAll(value => !value)}>{t(showAll ? K.dashboard.showLess : K.dashboard.viewAll)}</Button> : null}
      </View>
      <AppSearchbar placeholder={t(K.dashboard.searchFamilyMembers)} accessibilityLabel={t(K.dashboard.searchFamilyMembers)} value={query} onChangeText={setQuery} />
      {recentIds.length && !query ? <Text variant="bodySmall">{t(K.dashboard.recentlyViewedFirst)}</Text> : null}
      <View style={styles.grid}>
        {(showAll || query ? directory : directory.slice(0, PREVIEW_COUNT)).map(person => {
          const photo = getDisplayPersonPhoto(person);
          return (
            <Pressable key={person.id} accessibilityRole="button" accessibilityLabel={formatPersonName(person)} onPress={() => onOpenPerson(person)} style={styles.person}>
              {photo ? <CachedImage uri={photo.url} style={styles.avatar} /> : <Avatar.Text size={60} label={`${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`} />}
              <Text numberOfLines={2} variant="labelMedium" style={styles.name}>{formatPersonName(person)}</Text>
            </Pressable>
          );
        })}
      </View>
      {!directory.length && query ? <Text>{t(K.dashboard.noFamilyMembersFound)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  person: { width: 84, alignItems: 'center', gap: 8 },
  avatar: { width: 60, height: 60, borderRadius: 30 },
  name: { textAlign: 'center' },
});
