import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Avatar, Text, useTheme } from 'react-native-paper';
import { CachedImage } from '../../../../components';
import { formatPersonName } from '../../../../components/person-formatting';
import { getDisplayPersonPhoto, type PersonRecord } from '../../../../components/dto/person';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import type { SharedTabProps } from '../shared';
import { PersonPhotoViewerModal } from '../../person-profile/dialogs/photo-viewer-modal';
import { MemoryComposer } from './memory-composer';
import { upcomingOccasions } from './dashboard-helpers';
import { JournalCard, type JournalPrompt } from './sections/journal-card';
import { ComingUpCard, type NextStepInfo } from './sections/coming-up-card';
import { FamilyAlbum } from './sections/family-album';
import { FamilyDirectory } from './sections/family-directory';

type FamilyWelcomeProps = SharedTabProps & {
  onOpenOccasions: () => void;
  updates?: React.ReactNode;
  /** One next step, shown inside the "Days that matter" card. */
  nextStep?: NextStepInfo | null;
  /** While a tree is being started the setup checklist replaces the journal hero. */
  setupCard?: React.ReactNode;
};

export function FamilyWelcome(props: FamilyWelcomeProps) {
  const { people, selectedTree, currentUserLabel, currentAssignedPerson, openPersonProfile } = props;
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { t } = useI18n();
  const knownPeople = useRef<Set<string> | null>(null);
  const [welcomeName, setWelcomeName] = useState('');
  useEffect(() => {
    if (props.loadingTreeData) return;
    const added = knownPeople.current ? people.find(person => !knownPeople.current!.has(person.id)) : null;
    knownPeople.current = new Set(people.map(person => person.id));
    if (added) setWelcomeName(formatPersonName(added));
  }, [people, props.loadingTreeData]);
  useEffect(() => {
    if (!welcomeName) return;
    const timer = setTimeout(() => setWelcomeName(''), 6000);
    return () => clearTimeout(timer);
  }, [welcomeName]);
  const [composer, setComposer] = useState<{ personId?: string; kind: 'photo' | 'story' } | null>(null);
  const [viewer, setViewer] = useState<{ personId: string; photoId: string } | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [promptIndex, setPromptIndex] = useState(0);
  const memories = useMemo(() => people.flatMap(person => person.photos.map(photo => ({ person, photo })))
    .sort((a, b) => b.photo.createdAt.localeCompare(a.photo.createdAt)), [people]);
  const occasion = upcomingOccasions(people)[0];
  const prompts = useMemo<JournalPrompt[]>(() => [
    ...people.filter(person => person.id !== currentAssignedPerson?.id).slice(0, 8).map(person => ({ id: person.id, personId: person.id, text: t(K.dashboard.favouriteMemoryOf, { name: formatPersonName(person) }) })),
    ...memories.slice(0, 3).map(({ person, photo }) => ({ id: photo.id, personId: person.id, photoUrl: photo.url, text: t(K.dashboard.storyBehindPhoto, { name: formatPersonName(person) }) })),
    { id: 'tradition', personId: currentAssignedPerson?.id, text: t(K.dashboard.familyTraditionPrompt) },
  ], [people, currentAssignedPerson, memories, t]);
  const prompt = prompts[promptIndex % Math.max(1, prompts.length)];
  const openPerson = (person: PersonRecord) => {
    setRecentIds(ids => [person.id, ...ids.filter(id => id !== person.id)].slice(0, 12));
    openPersonProfile(person);
  };
  const portrait = currentAssignedPerson ? getDisplayPersonPhoto(currentAssignedPerson) : null;
  const viewerPerson = people.find(person => person.id === viewer?.personId);
  const viewerIndex = viewerPerson?.photos.findIndex(photo => photo.id === viewer?.photoId) ?? -1;
  return <View style={styles.root}>
    <View style={styles.greeting}>
      <View style={styles.greetingCopy}>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{selectedTree.name} · {t(K.dashboard.ourFamilyJournal)}</Text>
        <Text variant="headlineLarge">{t(K.dashboard.hi)}, {currentUserLabel.split(' ')[0]}</Text>
      </View>
      {currentAssignedPerson ? <Pressable accessibilityRole="button" accessibilityLabel={t(K.dashboard.openMyFamilyProfile)} onPress={() => openPerson(currentAssignedPerson)}>
        {portrait ? <CachedImage uri={portrait.url} style={styles.portrait} /> : <Avatar.Text size={48} label={currentUserLabel.slice(0, 1)} />}
      </Pressable> : null}
    </View>
    {welcomeName ? <Text accessibilityLiveRegion="polite">{t(K.dashboard.ourFamilyStoryHasGrown)} · {welcomeName}</Text> : null}
    {props.updates}
    <View style={[styles.heroRow, wide ? styles.heroRowWide : null]}>
      <View style={[styles.heroMain, wide ? styles.heroMainWide : null]}>
        {props.setupCard ?? <JournalCard
          prompt={prompt}
          canAddMemory={props.canEdit && people.length > 0}
          canCyclePrompt={prompts.length > 1}
          onAddMemory={() => setComposer({ kind: 'story', personId: prompt?.personId })}
          onAnotherPrompt={() => setPromptIndex(index => index + 1)}
        />}
      </View>
      <View style={[styles.heroSide, wide ? styles.heroSideWide : null]}>
        <ComingUpCard occasion={occasion} onOpenOccasions={props.onOpenOccasions} nextStep={props.nextStep} />
      </View>
    </View>
    {people.length ? <FamilyAlbum memories={memories} wide={wide} onOpenPhoto={({ person, photo }) => setViewer({ personId: person.id, photoId: photo.id })} /> : null}
    {people.length ? <FamilyDirectory people={people} recentIds={recentIds} onOpenPerson={openPerson} /> : null}
    {composer ? <MemoryComposer context={props} initialPersonId={composer.personId} initialKind={composer.kind} onClose={() => setComposer(null)} /> : null}
    {viewerPerson && viewerIndex >= 0 ? <PersonPhotoViewerModal person={viewerPerson} viewerIndex={viewerIndex} setViewerIndex={update => { const index = typeof update === 'function' ? update(viewerIndex) : update; setViewer(index === null ? null : { personId: viewerPerson.id, photoId: viewerPerson.photos[index].id }); }} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 20, marginBottom: 20 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  greetingCopy: { flex: 1, gap: 4 },
  portrait: { width: 48, height: 48, borderRadius: 24 },
  heroRow: { flexDirection: 'column', gap: 16, alignItems: 'stretch' },
  heroRowWide: { flexDirection: 'row' },
  heroMain: { minWidth: 0 },
  heroMainWide: { flex: 1.35 },
  heroSide: { minWidth: 0 },
  heroSideWide: { flex: 1 },
});
