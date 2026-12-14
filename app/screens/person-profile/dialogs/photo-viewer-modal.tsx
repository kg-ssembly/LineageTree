import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Button, Chip, IconButton, Text } from 'react-native-paper';
import { AppSearchbar, CachedImage } from '../../../../components';
import type { PersonPhoto, PersonRecord } from '../../../../components/dto/person';
import { canEditTreeContent } from '../../../../components/dto/tree';
import { MemoryReactions } from '../../../../components/memory-reactions';
import { toggleTag, type OwnedPhoto } from '../../../../components/memories';
import { formatPersonName } from '../../../../components/person-formatting';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { useTreeStore } from '../../../../stores/tree-store';
import { buildPersonMutationPayload } from '../person-profile-model';
import { searchTreeGraph } from '../../../../providers/tree-graph-service';

const styles = StyleSheet.create({
  viewerBackdrop: { flex: 1, backgroundColor: 'rgba(12, 10, 14, 0.94)', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 16 },
  viewerCloseButton: { position: 'absolute', top: 44, right: 16, zIndex: 3, backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  viewerEditButton: { position: 'absolute', top: 44, left: 16, zIndex: 3, margin: 0, backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  viewerNavButton: { position: 'absolute', top: '42%', marginTop: -24, zIndex: 3, backgroundColor: 'rgba(255, 255, 255, 0.14)' },
  viewerNavButtonLeft: { left: 12 },
  viewerNavButtonRight: { right: 12 },
  viewerCounter: { position: 'absolute', top: 52, alignSelf: 'center', zIndex: 3, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255, 255, 255, 0.14)' },
  viewerInfoCard: {
    position: 'absolute', left: 16, right: 16, bottom: 16, zIndex: 3, maxHeight: '48%', maxWidth: 720, alignSelf: 'center',
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: 'rgba(20, 18, 24, 0.82)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  viewerInfoLabel: { color: '#FFFFFF', opacity: 0.82 },
  viewerInfoValue: { marginTop: 2, marginBottom: 4, color: '#FFFFFF' },
  viewerSlide: { height: '100%', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  viewerImage: { width: '100%', height: '100%' },
});

/** Full-screen photos you can swipe (or arrow-key) through, with tags, hearts and comments. */
export function MemoryViewerModal({
  items,
  viewerIndex,
  setViewerIndex,
  contextPersonId,
  onEditPhoto,
}: {
  items: OwnedPhoto[];
  viewerIndex: number | null;
  setViewerIndex: React.Dispatch<React.SetStateAction<number | null>>;
  /** The profile being looked at; photos from other profiles say whose they are. */
  contextPersonId?: string;
  onEditPhoto?: (photo: PersonPhoto, owner: PersonRecord) => void;
}) {
  const { t } = useI18n();
  const { width, height: viewerHeight } = useWindowDimensions();
  const viewerWidth = width - 24;
  const listRef = useRef<FlatList<OwnedPhoto>>(null);
  const people = useTreeStore((state) => state.people);
  const userId = useTreeStore((state) => state.currentUserId);
  const canEdit = useTreeStore((state) => {
    const tree = state.trees.find((entry) => entry.id === state.selectedTreeId);
    return !!tree && canEditTreeContent(tree, state.currentUserId);
  });
  const updatePerson = useTreeStore((state) => state.updatePerson);
  const treeId = useTreeStore((state) => state.selectedTreeId);
  // People found by searching the whole tree, so anyone can be tagged, not only those loaded on screen.
  const [found, setFound] = useState<PersonRecord[]>([]);
  const peopleById = useMemo(() => new Map([...found, ...people].map((person) => [person.id, person])), [people, found]);
  const [tagging, setTagging] = useState(false);
  const [tagSearch, setTagSearch] = useState('');
  const [tagDraft, setTagDraft] = useState<PersonPhoto | null>(null);
  const [savingTags, setSavingTags] = useState(false);
  const [tagError, setTagError] = useState('');
  const [tagMessage, setTagMessage] = useState('');
  const visible = viewerIndex !== null && items.length > 0;
  const index = Math.min(viewerIndex ?? 0, Math.max(0, items.length - 1));
  const selected = visible ? items[index] ?? null : null;
  const photo = tagDraft && selected && tagDraft.id === selected.photo.id ? tagDraft : selected?.photo ?? null;
  const linkedEventLabel = selected && photo?.linkedLifeEventId ? selected.owner.lifeEvents.find((event) => event.id === photo.linkedLifeEventId)?.title ?? '' : '';
  const tagged = (photo?.taggedPersonIds ?? []).map((id) => peopleById.get(id)).filter((person): person is PersonRecord => !!person);

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, next));
    setTagging(false); setTagDraft(null); setTagMessage('');
    setViewerIndex(clamped);
    listRef.current?.scrollToIndex({ index: clamped, animated: true });
  };
  const close = () => { setTagging(false); setTagDraft(null); setViewerIndex(null); };

  // Arrow keys page through the album on the web; Escape closes.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / viewerWidth);
    if (next !== index && next >= 0 && next < items.length) { setTagging(false); setTagDraft(null); setTagMessage(''); setViewerIndex(next); }
  };

  const saveTags = async () => {
    if (!selected || !tagDraft || !userId) { setTagging(false); return; }
    setSavingTags(true); setTagError('');
    try {
      const owner = peopleById.get(selected.owner.id) ?? selected.owner;
      const existingPhotos = owner.photos.map((entry) => (entry.id === tagDraft.id ? { ...entry, taggedPersonIds: tagDraft.taggedPersonIds ?? [] } : entry));
      await updatePerson(userId, owner, buildPersonMutationPayload(owner, { existingPhotos }));
      // Changes may wait for approval; say what happened, since the tree's snackbar is behind this viewer.
      setTagMessage(useTreeStore.getState().notice || t(K.memoryReact.tagSaved));
      setTagging(false); setTagDraft(null);
    } catch (error) {
      setTagError(error instanceof Error ? error.message : t(K.memoryReact.failed));
    } finally { setSavingTags(false); }
  };
  useEffect(() => {
    const term = tagSearch.trim();
    if (!tagging || !treeId || term.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void searchTreeGraph(treeId, term).then((results) => { if (active) setFound((current) => [...results, ...current.filter((person) => !results.some((result) => result.id === person.id))].slice(0, 200)); }).catch(() => undefined);
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [tagSearch, tagging, treeId]);
  const tagCandidates = useMemo(() => {
    const term = tagSearch.trim().toLocaleLowerCase();
    return [...peopleById.values()]
      .filter((person) => person.id !== selected?.owner.id)
      .filter((person) => !term || formatPersonName(person).toLocaleLowerCase().includes(term))
      .slice(0, 12);
  }, [peopleById, selected?.owner.id, tagSearch]);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
      <View style={styles.viewerBackdrop}>
        <IconButton icon="close" iconColor="#FFFFFF" size={28} style={styles.viewerCloseButton} onPress={close} accessibilityLabel={t(K.common.close)} />
        {selected && onEditPhoto && selected.owner.id === (contextPersonId ?? selected.owner.id) ? (
          <IconButton icon="pencil" iconColor="#FFFFFF" size={22} style={styles.viewerEditButton}
            onPress={() => { close(); onEditPhoto(selected.photo, selected.owner); }} accessibilityLabel={t(K.common.edit)} />
        ) : null}
        {items.length > 1 && visible ? (
          <>
            <IconButton icon="chevron-left" accessibilityLabel={t(K.common.previous)} disabled={index === 0} iconColor="#FFFFFF" size={32}
              style={[styles.viewerNavButton, styles.viewerNavButtonLeft]} onPress={() => go(index - 1)} />
            <IconButton icon="chevron-right" accessibilityLabel={t(K.common.next)} disabled={index === items.length - 1} iconColor="#FFFFFF" size={32}
              style={[styles.viewerNavButton, styles.viewerNavButtonRight]} onPress={() => go(index + 1)} />
            <View style={styles.viewerCounter}>
              <Text variant="labelLarge" style={{ color: '#FFFFFF' }}>{t(K.memoryReact.albumCounter, { index: index + 1, count: items.length })}</Text>
            </View>
          </>
        ) : null}
        {visible ? (
          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={items}
            keyExtractor={(item) => `${item.owner.id}:${item.photo.id}`}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={index}
            onMomentumScrollEnd={onScrollEnd}
            onScrollEndDrag={Platform.OS === 'web' ? onScrollEnd : undefined}
            getItemLayout={(_, itemIndex) => ({ length: viewerWidth, offset: viewerWidth * itemIndex, index: itemIndex })}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            renderItem={({ item }) => (
              <View style={[styles.viewerSlide, { width: viewerWidth, height: viewerHeight }]}>
                <CachedImage uri={item.photo.url} style={styles.viewerImage} contentFit="contain" priority="high" recyclingKey={item.photo.id} />
              </View>
            )}
          />
        ) : null}
        {selected && photo ? (
          <View style={styles.viewerInfoCard}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 4 }}>
              {selected.owner.id !== contextPersonId && contextPersonId ? (
                <Text variant="labelLarge" style={styles.viewerInfoLabel}>{t(K.memoryReact.fromProfile, { name: formatPersonName(selected.owner) })}</Text>
              ) : null}
              <Text variant="bodyMedium" style={styles.viewerInfoValue}>{photo.description?.trim() || t(K.memories.noPhotoDescriptionYet)}</Text>
              {linkedEventLabel ? <Text variant="bodyMedium" style={styles.viewerInfoValue}>{linkedEventLabel}</Text> : null}
              {tagged.length || canEdit ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  {tagged.length ? <Text variant="labelMedium" style={styles.viewerInfoLabel}>{t(K.memoryReact.taggedIn)}</Text> : null}
                  {tagged.map((person) => (
                    <Chip key={person.id} compact icon="account" onClose={tagging ? () => setTagDraft(toggleTag(photo, person.id, selected.owner.id)) : undefined}>{formatPersonName(person)}</Chip>
                  ))}
                  {canEdit && !tagging ? (
                    <Button compact mode="text" icon="tag-plus-outline" textColor="#FFFFFF" onPress={() => { setTagging(true); setTagDraft(photo); setTagSearch(''); }}>{t(K.memoryReact.tagPeople)}</Button>
                  ) : null}
                </View>
              ) : null}
              {tagMessage ? <Text variant="bodySmall" accessibilityLiveRegion="polite" style={styles.viewerInfoLabel}>{tagMessage}</Text> : null}
              {tagging ? (
                <View style={{ gap: 6, paddingVertical: 4 }}>
                  <Text variant="bodySmall" style={styles.viewerInfoLabel}>{t(K.memoryReact.tagHint)}</Text>
                  <AppSearchbar value={tagSearch} onChangeText={setTagSearch} placeholder={t(K.common.searchFamilyMembers)} accessibilityLabel={t(K.common.searchFamilyMembers)} />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {tagCandidates.map((person) => {
                      const on = !!photo.taggedPersonIds?.includes(person.id);
                      return (
                        <Chip key={person.id} compact selected={on} showSelectedCheck icon={on ? 'check' : 'account-plus-outline'}
                          accessibilityState={{ selected: on }} onPress={() => setTagDraft(toggleTag(photo, person.id, selected.owner.id))}>
                          {formatPersonName(person)}
                        </Chip>
                      );
                    })}
                  </View>
                  {tagError ? <Text variant="bodySmall" accessibilityLiveRegion="polite" style={{ color: '#FFB4AB' }}>{tagError}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                    <Button compact textColor="#FFFFFF" disabled={savingTags} onPress={() => { setTagging(false); setTagDraft(null); }}>{t(K.common.cancel)}</Button>
                    <Button compact mode="contained" loading={savingTags} disabled={savingTags} onPress={() => void saveTags()}>{t(K.memoryReact.doneTagging)}</Button>
                  </View>
                </View>
              ) : null}
              <MemoryReactions personId={selected.owner.id} memoryKind="photo" memoryId={selected.photo.id} onDark />
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** One person's own photos in the full-screen viewer. */
export function PersonPhotoViewerModal({
  person,
  viewerIndex,
  setViewerIndex,
  onEditPhoto,
}: {
  person: PersonRecord;
  viewerIndex: number | null;
  setViewerIndex: React.Dispatch<React.SetStateAction<number | null>>;
  onEditPhoto?: (photo: PersonPhoto) => void;
}) {
  const items = useMemo(() => person.photos.map((photo) => ({ owner: person, photo })), [person]);
  return (
    <MemoryViewerModal
      items={items}
      viewerIndex={viewerIndex}
      setViewerIndex={setViewerIndex}
      contextPersonId={person.id}
      onEditPhoto={onEditPhoto ? (photo) => onEditPhoto(photo) : undefined}
    />
  );
}
