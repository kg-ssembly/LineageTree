import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Avatar, Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import { CachedImage } from '../../../../components';
import { formatPersonName } from '../../../../components/person-formatting';
import { getDisplayPersonPhoto, type PersonRecord } from '../../../../components/dto/person';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import type { SharedTabProps } from '../shared';
import { MemoryViewerModal } from '../../person-profile/dialogs/photo-viewer-modal';
import { VoiceNotesPanel } from '../../person-profile/sections/voice-notes-panel';
import { buildPersonMutationPayload } from '../../person-profile/person-profile-model';
import { nextPromptIndex } from '../../../../components/memories';
import { useTreeStore } from '../../../../stores/tree-store';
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
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [answering, setAnswering] = useState<JournalPrompt | null>(null);
  const updatePerson = useTreeStore(state => state.updatePerson);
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
  const safePromptIndex = promptIndex % Math.max(1, prompts.length);
  const prompt = prompts[safePromptIndex];
  const answerPerson = people.find(person => person.id === (prompt?.personId ?? currentAssignedPerson?.id));
  const answeringPerson = people.find(person => person.id === (answering?.personId ?? currentAssignedPerson?.id));
  const albumItems = useMemo(() => memories.map(({ person, photo }) => ({ owner: person, photo })), [memories]);
  const openPerson = (person: PersonRecord) => {
    setRecentIds(ids => [person.id, ...ids.filter(id => id !== person.id)].slice(0, 12));
    openPersonProfile(person);
  };
  const portrait = currentAssignedPerson ? getDisplayPersonPhoto(currentAssignedPerson) : null;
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
          promptIndex={safePromptIndex}
          promptCount={prompts.length}
          canAddMemory={props.canEdit && people.length > 0}
          canCyclePrompt={prompts.length > 1}
          canRecordAnswer={props.canEdit && !!answerPerson && !!props.userId}
          onAddMemory={() => setComposer({ kind: 'story', personId: prompt?.personId })}
          onRecordAnswer={() => setAnswering(prompt ?? null)}
          onAnotherPrompt={() => setPromptIndex(index => nextPromptIndex(index % Math.max(1, prompts.length), prompts.length, 1))}
          onPreviousPrompt={() => setPromptIndex(index => nextPromptIndex(index % Math.max(1, prompts.length), prompts.length, -1))}
        />}
      </View>
      <View style={[styles.heroSide, wide ? styles.heroSideWide : null]}>
        <ComingUpCard occasion={occasion} onOpenOccasions={props.onOpenOccasions} nextStep={props.nextStep} />
      </View>
    </View>
    {people.length ? <FamilyAlbum memories={memories} wide={wide} onOpenPhoto={({ person, photo }) => setViewerIndex(albumItems.findIndex(item => item.owner.id === person.id && item.photo.id === photo.id))} /> : null}
    {people.length ? <FamilyDirectory people={people} recentIds={recentIds} onOpenPerson={openPerson} /> : null}
    {composer ? <MemoryComposer context={props} initialPersonId={composer.personId} initialKind={composer.kind} onClose={() => setComposer(null)} /> : null}
    <MemoryViewerModal items={albumItems} viewerIndex={viewerIndex !== null && viewerIndex >= 0 ? viewerIndex : null} setViewerIndex={setViewerIndex} />
    {answering && answeringPerson ? <Portal><Dialog visible onDismiss={() => setAnswering(null)} style={{ borderRadius: 20, width: '94%', maxWidth: 520, alignSelf: 'center' }}>
      <Dialog.Title>{t(K.memoryReact.recordAnswer)}</Dialog.Title>
      <Dialog.Content style={{ gap: 10 }}>
        <Text variant="titleMedium">{answering.text}</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.memoryReact.recordAnswerFor, { name: formatPersonName(answeringPerson) })}</Text>
        <VoiceNotesPanel
          person={answeringPerson}
          canEdit={props.canEdit}
          userId={props.userId ?? undefined}
          userLabel={currentUserLabel}
          defaultTitle={answering.text.slice(0, 120)}
          recorderOnly
          onSave={async voiceNotes => { if (props.userId) await updatePerson(props.userId, answeringPerson, buildPersonMutationPayload(answeringPerson, { voiceNotes })); }}
          onSaved={() => setAnswering(null)}
        />
      </Dialog.Content>
      <Dialog.Actions><Button onPress={() => setAnswering(null)}>{t(K.common.close)}</Button></Dialog.Actions>
    </Dialog></Portal> : null}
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
