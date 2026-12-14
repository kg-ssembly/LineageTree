import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import type { PersonRecord } from '../../../components/dto/person';
import type { MainTabParamList } from '../../../components/dto/navigation';
import { formatPersonName } from '../../../components/person-formatting';
import { isQuickSearchShortcut, moveSelection, quickSearchResults, type QuickSearchResult, type QuickSearchScreen } from '../../../components/quick-search';
import { useI18n } from '../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../i18n/keys';
import { expandTreeGraph, searchTreeGraph } from '../../../providers/tree-graph-service';

type ScreenName = keyof MainTabParamList;
type Result = QuickSearchResult<ScreenName, PersonRecord>;

/**
 * Ctrl+K (Cmd+K on a Mac) on web: a small palette to jump to a screen or to anyone in the tree.
 * People already loaded show at once; the whole tree is searched on the server as you type.
 */
export function QuickSearch({ treeId, people, onOpenScreen, onOpenPerson }: {
  treeId: string | null;
  people: PersonRecord[];
  onOpenScreen: (name: ScreenName) => void;
  onOpenPerson: (person: PersonRecord) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [remote, setRemote] = useState<PersonRecord[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (!isQuickSearchShortcut(event)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) { setQuery(''); setSelected(0); setRemote([]); setSearching(false); }
  }, [open]);

  useEffect(() => {
    const term = query.trim();
    if (!open || !treeId || term.length < 2) { setRemote([]); setSearching(false); return; }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      void searchTreeGraph(treeId, term)
        .then((found) => { if (active) setRemote(found); })
        .catch(() => undefined)
        .finally(() => { if (active) setSearching(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [open, query, treeId]);

  const screens = useMemo<QuickSearchScreen<ScreenName>[]>(() => {
    const words = (key: string) => t(key).split(/\s+/).filter(Boolean);
    return [
      { name: 'home', label: t(K.navigation.home), icon: 'home-heart' },
      { name: 'tree', label: t(K.navigation.tree), icon: 'family-tree', keywords: words(K.quickSearch.kwTree) },
      { name: 'members', label: t(K.navigation.members), icon: 'account-group-outline', keywords: words(K.quickSearch.kwMembers) },
      { name: 'notifications', label: t(K.navigation.notifications), icon: 'bell-outline', keywords: words(K.quickSearch.kwNotifications) },
      { name: 'treeSettings', label: t(K.navigation.settings), icon: 'cog-outline', keywords: words(K.quickSearch.kwSettings) },
      { name: 'myProfile', label: t(K.navigation.profile), icon: 'account-circle-outline', keywords: words(K.quickSearch.kwProfile) },
    ];
  }, [t]);

  const results = useMemo(() => quickSearchResults(query, screens, people, remote), [people, query, remote, screens]);
  const latest = useRef({ results, selected });
  latest.current = { results, selected };

  useEffect(() => { setSelected(0); }, [query]);

  const choose = (result: Result | undefined) => {
    if (!result) return;
    setOpen(false);
    if (result.kind === 'screen') { onOpenScreen(result.screen.name); return; }
    const person = result.person;
    // Load their branch first, so the profile has their family to show.
    void (treeId ? expandTreeGraph(treeId, person.id).catch(() => undefined) : Promise.resolve()).then(() => onOpenPerson(person));
  };

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      const { results: list, selected: index } = latest.current;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setSelected(moveSelection(index, event.key === 'ArrowDown' ? 1 : -1, list.length));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(list[index]);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    // Capture phase: the search field handles Enter itself and would otherwise swallow it.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
    // choose only reads refs and stable callbacks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (Platform.OS !== 'web') return null;

  const firstPersonIndex = results.findIndex((result) => result.kind === 'person');
  return (
    <Portal>
      <Modal visible={open} onDismiss={() => setOpen(false)} contentContainerStyle={[styles.sheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
        <View accessibilityRole="search" accessibilityLabel={t(K.quickSearch.title)}>
          <TextInput
            autoFocus
            mode="outlined"
            value={query}
            onChangeText={setQuery}
            placeholder={t(K.quickSearch.placeholder)}
            accessibilityLabel={t(K.quickSearch.title)}
            left={<TextInput.Icon icon="magnify" />}
            right={<TextInput.Affix text={t(K.quickSearch.shortcut)} />}
            outlineStyle={{ borderRadius: 14 }}
          />
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {results.map((result, index) => {
              const active = index === selected;
              const heading = index === 0 && result.kind === 'screen' ? t(K.quickSearch.screens) : index === firstPersonIndex ? t(K.quickSearch.people) : null;
              const label = result.kind === 'screen' ? result.screen.label : formatPersonName(result.person);
              const detail = result.kind === 'person' ? (result.person.birthDate ?? '').slice(0, 4) : '';
              return (
                <View key={result.key}>
                  {heading ? <Text variant="labelMedium" style={[styles.heading, { color: theme.colors.onSurfaceVariant }]}>{heading}</Text> : null}
                  <Pressable
                    onPress={() => choose(result)}
                    onHoverIn={() => setSelected(index)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={result.kind === 'screen' ? t(K.quickSearch.openScreen, { name: label }) : t(K.quickSearch.openPerson, { name: label })}
                    style={[styles.row, active ? { backgroundColor: theme.colors.secondaryContainer } : null]}
                  >
                    <MaterialCommunityIcons
                      name={(result.kind === 'screen' ? result.screen.icon : 'account-outline') as never}
                      size={20}
                      color={active ? theme.colors.onSecondaryContainer : theme.colors.primary}
                    />
                    <Text variant="bodyLarge" numberOfLines={1} style={styles.label}>{label}</Text>
                    {detail ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{detail}</Text> : null}
                    {active ? <MaterialCommunityIcons name="keyboard-return" size={16} color={theme.colors.onSurfaceVariant} /> : null}
                  </Pressable>
                </View>
              );
            })}
            {!results.length && !searching ? (
              <Text variant="bodyMedium" style={[styles.empty, { color: theme.colors.onSurfaceVariant }]}>{t(K.quickSearch.noResults, { query: query.trim() })}</Text>
            ) : null}
            {searching ? <Text variant="bodySmall" style={[styles.empty, { color: theme.colors.onSurfaceVariant }]}>{t(K.quickSearch.searching)}</Text> : null}
          </ScrollView>
          <Text variant="labelSmall" style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>{t(K.quickSearch.hint)}</Text>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  sheet: { alignSelf: 'center', width: '92%', maxWidth: 560, marginTop: 72, marginBottom: 'auto', padding: 14, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  list: { maxHeight: 380, marginTop: 8 },
  heading: { marginTop: 10, marginBottom: 4, marginLeft: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12 },
  label: { flex: 1 },
  empty: { padding: 12 },
  hint: { marginTop: 8, textAlign: 'center' },
});
