import { connectTreeGraphSearchResult, expandTreeGraph, loadCompleteTreeGraph, searchTreeGraph } from '../../../../providers/tree-graph-service';
import { remainingRelativeIds, revealOutcome, revealPlan } from '../../../../components/hidden-relative-ids';
import { useTreeStore } from '../../../../stores/tree-store';
import { useIsFocused } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { SharedLoader, EmptyState, FamilyTreeCanvas, GlobalStyles, ScreenBackground, BUTTON_CHROME, BUTTON_CONTENT_CHROME } from '../../../../components';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import type { SharedTabProps } from '../shared';

import { computeRelationshipInsight } from '../../../../providers/relationship-intelligence';
import { formatPersonName } from '../../../../components/person-formatting';
import { buildPendingOverlay, type PendingState } from '../../../../components/pending-changes';
import type { RelativeSlot } from '../../../../components/tree-interaction';
import type { PendingRelationshipMode } from '../../../../components/person-form-dialog';
import { TreePersonCard } from './tree-person-card';
import { TimelineBar } from './timeline-bar';
import { fadedIdsForYear, lifeStateInYear, timelineEvents, timelineRange } from '../../../../components/family-timeline';
import { branchIds, hiddenParentIds, hiddenChildIds, describeFamilyStep, lineageIds, scopeIds, relationshipPath, type TreeScope } from '../../../../components/tree-exploration';

const styles = GlobalStyles.treeDetail;

const SLOT_MODES: Record<RelativeSlot, PendingRelationshipMode> = { parent: 'parent-of', partner: 'spouse-of', child: 'child-of' };

export function FamilyTreeView({
  selectedTree,
  people: savedPeople,
  relationships: savedRelationships,
  approvalRequests,
  openPersonProfile,
  onEditPerson,
  onQuickAddRelative,
  onConnectPeople,
  onOpenPersonQuickActions,
  onOpenAddPersonForRelationship,
  currentAssignedPerson,
  loadingTreeData,
  familySwitchRef,
  activeFamilyRef,
  canEdit,
  mutating,
  onOpenAddPerson,
  onOpenRelationshipDialog,
}: SharedTabProps) {
  const theme = useTheme();
  const isFocused = useIsFocused();
  // Changes waiting for approval show straight away, dashed, until they are decided.
  const overlay = useMemo(() => buildPendingOverlay(savedPeople, savedRelationships, approvalRequests), [savedPeople, savedRelationships, approvalRequests]);
  const { people, relationships } = overlay;
  const pendingPersonStates = useMemo(() => {
    if (!overlay.personStates.size) return undefined;
    return new Map<string, PendingState>([...overlay.personStates].map(([id, info]) => [id, info.state]));
  }, [overlay.personStates]);
  const pendingRelationshipPairs = useMemo(() => {
    if (!overlay.relationshipStates.size) return undefined;
    return relationships.filter(r => overlay.relationshipStates.has(r.id)).map(r => [r.fromPersonId, r.toPersonId] as [string, string]);
  }, [overlay.relationshipStates, relationships]);
  const [quickAddSlot, setQuickAddSlot] = useState<RelativeSlot | null>(null);
  const graphRelatives = useTreeStore(state => state.graphRelatives);
  const graphComplete = useTreeStore(state => state.graphComplete);
  const graphTotalPeople = useTreeStore(state => state.graphTotalPeople);
  const [pageLoading, setPageLoading] = useState(false);
  const [pageLoadingLabel, setPageLoadingLabel] = useState('Loading family branch…');
  const [pageError, setPageError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<typeof people>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!searchTerm.trim()) { setSearchResults([]); setSearchLoading(false); return; }
      void searchTreeGraph(selectedTree.id, searchTerm).then(results => {
        if (active) { setSearchResults(results); setSearchLoading(false); }
      }).catch(error => { if (active) { setPageError(error.message); setSearchLoading(false); } });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [searchTerm, selectedTree.id]);
  const changeSearch = (term: string) => {
    setSearchTerm(term); setSearchResults([]); setSearchLoading(Boolean(term.trim()));
  };
  const load = async (action: () => Promise<unknown>, label = 'Loading family branch…') => {
    setPageLoadingLabel(label); setPageLoading(true); setPageError('');
    try { await action(); } catch (error) { setPageError(error instanceof Error ? error.message : 'Could not load this branch. Try again.'); }
    finally { setPageLoading(false); }
  };
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scope, setScope] = useState<TreeScope>('branch');
  const [revealed, setRevealed] = useState<string[]>([]);
  const [rootId, setRootId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [traceFrom, setTraceFrom] = useState<string | null>(null);
  const [traceTo, setTraceTo] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ personId: string; token: number }>();
  // "How are we related?" mode: taps pick people instead of opening quick actions.
  const [relateMode, setRelateMode] = useState(false);
  // Family timeline: a year on the slider fades out people who were not alive then.
  const [timelineYear, setTimelineYear] = useState<number | null>(null);
  useEffect(() => {
    setTimelineYear(null);
    setSelectedId(null); setRootId(null); setScope('branch'); setCollapsed([]); setRevealed([]);
    setTraceFrom(null); setTraceTo(null); setFocusRequest(undefined); setRelateMode(false); setQuickAddSlot(null);
  }, [selectedTree.id]);
  const peopleById = useMemo(() => new Map(people.map(p => [p.id, p])), [people]);
  const focusRoot = rootId ?? currentAssignedPerson?.id ?? people[0]?.id ?? '';
  const path = useMemo(() => traceFrom && traceTo ? relationshipPath(traceFrom, traceTo, relationships) : null, [traceFrom, traceTo, relationships]);
  const insight = useMemo(() => relateMode && traceFrom && traceTo
    ? computeRelationshipInsight(people, relationships, traceFrom, traceTo, { kinshipSystem: selectedTree.kinshipSystem })
    : null, [relateMode, traceFrom, traceTo, people, relationships, selectedTree.kinshipSystem]);
  const pathIds = useMemo(() => {
    if (insight?.pathPersonIds.length) return insight.pathPersonIds;
    return path ? [traceFrom!, ...path.map(step => step.to)] : undefined;
  }, [insight, path, traceFrom]);
  const relateSummary = useMemo(() => {
    if (!relateMode) return '';
    const from = traceFrom ? peopleById.get(traceFrom) : undefined;
    const to = traceTo ? peopleById.get(traceTo) : undefined;
    if (!from) return t(K.tree.pickFirstPerson);
    if (!to) return t(K.tree.pickSecondPerson, { name: formatPersonName(from) });
    if (!insight && !path) return t(K.tree.noRecordedConnection, { fromName: formatPersonName(from), toName: formatPersonName(to) });
    const steps = insight ? insight.pathPersonIds.length - 1 : path!.length;
    const relation = insight?.relationship;
    return [relation ? t(K.tree.relatedAs, { toName: formatPersonName(to), fromName: formatPersonName(from), relationship: relation }) : '', t(K.tree.connectionSteps, { count: steps })].filter(Boolean).join(' ');
  }, [relateMode, traceFrom, traceTo, peopleById, insight, path, t]);
  const startRelateMode = () => { void load(async () => {
    await loadCompleteTreeGraph(selectedTree.id);
    setRelateMode(true); setScope('full'); setRevealed([]); setCollapsed([]); setSelectedId(null);
    setTraceFrom(currentAssignedPerson?.id ?? null); setTraceTo(null);
  }, 'Loading the full tree…'); };
  const stopRelateMode = () => { setRelateMode(false); setTraceFrom(null); setTraceTo(null); };
  const scoped = useMemo(() => {
    const base = scope === 'ancestors' || scope === 'descendants' ? branchIds(focusRoot, relationships, scope) : scopeIds(focusRoot, relationships, scope);
    if (base) revealed.forEach(id => base.add(id));
    return base;
  }, [focusRoot, relationships, scope, revealed]);
  const hidden = useMemo(() => {
    const ids = new Set<string>();
    collapsed.forEach(id => lineageIds(id, relationships, 'descendants').forEach(child => { if (child !== id) ids.add(child); }));
    return ids;
  }, [collapsed, relationships]);
  const visiblePeople = useMemo(() => people.filter(p => (!scoped || scoped.has(p.id)) && !hidden.has(p.id)), [people, scoped, hidden]);
  const visibleRelationships = useMemo(() => {
    const ids = new Set(visiblePeople.map(p => p.id));
    return relationships.filter(r => ids.has(r.fromPersonId) && ids.has(r.toPersonId));
  }, [visiblePeople, relationships]);
  const visibleIds = useMemo(() => new Set(visiblePeople.map(p => p.id)), [visiblePeople]);
  const timeline = useMemo(() => {
    const events = timelineEvents(people);
    return { events, range: timelineRange(events, new Date().getFullYear()) };
  }, [people]);
  const fadedPersonIds = useMemo(() => timelineYear === null ? undefined : fadedIdsForYear(visiblePeople, timelineYear), [timelineYear, visiblePeople]);
  const aliveInTimelineYear = useMemo(() => timelineYear === null ? 0 : visiblePeople.filter(p => lifeStateInYear(p, timelineYear) === 'alive').length, [timelineYear, visiblePeople]);
  const openTimeline = () => {
    if (!timeline.range) { setPageError(t(K.timeline.noDates)); return; }
    setSelectedId(null); setQuickAddSlot(null);
    setTimelineYear(Math.min(timeline.range.max, new Date().getFullYear()));
  };
  // Relatives that a relationship names but that are not people of this tree (removed, or kept in
  // another family's tree). They can never be shown, so they must not keep the expand buttons alive.
  const [unavailableRelatives, setUnavailableRelatives] = useState<Set<string>>(() => new Set());
  const unavailableForTree = useMemo(() => new Set([...unavailableRelatives].filter(id => !peopleById.has(id))), [unavailableRelatives, peopleById]);
  const moreChildren = useMemo(() => new Map(visiblePeople.map(p => [p.id,
    remainingRelativeIds(hiddenChildIds(p.id, relationships, visibleIds), !graphComplete ? graphRelatives[p.id]?.children : undefined, visibleIds)
      .filter(id => !((graphComplete && !peopleById.has(id)) || unavailableForTree.has(id)))])), [visiblePeople, relationships, visibleIds, graphRelatives, graphComplete, peopleById, unavailableForTree]);
  const hiddenParents = useMemo(() => new Map(visiblePeople.map(p => [p.id,
    remainingRelativeIds(hiddenParentIds(p.id, relationships, visibleIds), !graphComplete ? graphRelatives[p.id]?.parents : undefined, visibleIds)
      .filter(id => !((graphComplete && !peopleById.has(id)) || unavailableForTree.has(id)))])), [visiblePeople, relationships, visibleIds, graphRelatives, graphComplete, peopleById, unavailableForTree]);
  const revealRelatives = (personId: string, direction: 'parents' | 'children') => { void load(async () => {
    const candidates = (direction === 'parents' ? hiddenParents : moreChildren).get(personId) ?? [];
    const loadedIds = new Set(peopleById.keys());
    const plan = revealPlan(candidates, loadedIds, graphComplete);
    const fetched = plan.fetch ? await expandTreeGraph(selectedTree.id, personId, direction) : [];
    const { show, unavailable } = revealOutcome(personId, candidates, loadedIds, fetched);
    if (unavailable.length) setUnavailableRelatives(current => new Set([...current, ...unavailable]));
    if (!show.length) { setPageError(t(K.tree.relativesUnavailable)); return; }
    setRevealed(current => [...new Set([...current, ...show])]);
    setCollapsed(current => current.filter(id => !show.some(shownId => lineageIds(id, relationships, 'descendants').has(shownId))));
    setTraceFrom(null); setTraceTo(null);
  }, direction === 'parents' ? 'Loading parents…' : 'Loading children…'); };
  const revealParents = (personId: string) => revealRelatives(personId, 'parents');
  const revealChildren = (personId: string) => revealRelatives(personId, 'children');
  const focusBranch = (personId: string) => {
    void load(() => expandTreeGraph(selectedTree.id, personId), 'Loading family branch…');
    setRootId(personId); setScope('branch'); setRevealed([]); setCollapsed([]);
    setTraceFrom(null); setTraceTo(null);
    setFocusRequest({ personId, token: Date.now() });
  };
  const selectSearchPerson = (personId: string) => { void load(async () => {
    if (!visibleIds.has(personId)) await connectTreeGraphSearchResult(selectedTree.id, personId);
    const sourceId = currentAssignedPerson?.id ?? focusRoot;
    setSelectedId(personId);
    setScope('full'); setRootId(sourceId); setRevealed([]); setCollapsed([]);
    setTraceFrom(sourceId || null); setTraceTo(sourceId && sourceId !== personId ? personId : null);
    setFocusRequest({ personId, token: Date.now() });
  }, 'Finding the connection to this person…'); };
  const selectPerson = (person: typeof people[number]) => {
    if (relateMode) {
      if (!traceFrom || traceTo) { setTraceFrom(person.id); setTraceTo(null); }
      else setTraceTo(person.id);
      setFocusRequest({ personId: person.id, token: Date.now() });
      return;
    }
    if (traceFrom && !traceTo) { openQuickActions(person); return; }
    // A tap opens the card beside the person; a second tap on the same person closes it.
    setQuickAddSlot(null);
    if (traceFrom || traceTo) { setTraceFrom(null); setTraceTo(null); }
    setSelectedId(current => (current === person.id ? null : person.id));
  };
  const openQuickActions = (person: typeof people[number]) => {
    void load(async () => {
    if (traceFrom && !traceTo) await loadCompleteTreeGraph(selectedTree.id);
    const relationships = useTreeStore.getState().relationships;
    const peopleById = new Map(useTreeStore.getState().people.map(p => [p.id, p]));
    setSelectedId(person.id);
    const comparing = !!traceFrom && !traceTo;
    const fromId = comparing ? traceFrom : currentAssignedPerson?.id;
    const connection = fromId ? relationshipPath(fromId, person.id, relationships) : null;
    if (comparing) setTraceTo(person.id);
    const sentences = !fromId ? [t(K.treeTabs.linkYourProfileToSeeYour)]
      : fromId === person.id ? [t(person.id === currentAssignedPerson?.id ? 'This is you.' : 'These are the same person.')]
      : connection ? connection.map(step => describeFamilyStep(step, peopleById, t)).filter(Boolean)
      : [t(graphComplete ? 'No connection is recorded between these people yet.' : 'Compare these people to check their connection across the full tree.')];
    const parents = relationships.filter(r => r.type === 'parent-child' && r.toPersonId === person.id).map(r => peopleById.get(r.fromPersonId)).filter(p => !!p);
    onOpenPersonQuickActions(person, {
      relationshipSentences: sentences,
      hasConnection: !!connection?.length,
      showRelationshipInitially: comparing,
      onTrace: () => { if (fromId) { setTraceFrom(fromId); setTraceTo(person.id); setScope('full'); setCollapsed([]); } },
      onCompare: () => { setTraceFrom(person.id); setTraceTo(null); setScope('full'); setCollapsed([]); setSelectedId(null); },
      onClose: () => setSelectedId(null),
      onFocusBranch: () => focusBranch(person.id),
      branchCollapsed: collapsed.includes(person.id),
      canCollapse: lineageIds(person.id, relationships, 'descendants').size > 1,
      onToggleBranch: () => {
        setTraceFrom(null); setTraceTo(null);
        setCollapsed(current => current.includes(person.id) ? current.filter(id => id !== person.id) : [...current, person.id]);
        setFocusRequest({ personId: person.id, token: Date.now() });
      },
      siblings: canEdit ? parents.map(parent => ({ label: `${t(K.treeTabs.addSiblingThrough)} ${parent.firstName}`, onPress: () => onOpenAddPersonForRelationship('child-of', parent) })) : [],
    });
  }); };
  const relateTo = (person: typeof people[number]) => {
    const fromId = currentAssignedPerson?.id;
    if (!fromId) return;
    void load(async () => {
      await loadCompleteTreeGraph(selectedTree.id);
      setSelectedId(null); setScope('full'); setCollapsed([]);
      setTraceFrom(fromId); setTraceTo(person.id);
      setFocusRequest({ personId: person.id, token: Date.now() });
    }, 'Finding the connection to this person…');
  };
  const renderSelectionCard = (person: typeof people[number], placement: { docked: boolean }) => (
    <TreePersonCard
      person={person}
      pending={overlay.personStates.get(person.id)}
      docked={placement.docked}
      canEdit={canEdit}
      quickAddSlot={canEdit ? quickAddSlot : null}
      isCurrentUser={person.id === currentAssignedPerson?.id}
      canRelate={!!currentAssignedPerson}
      onClose={() => { setSelectedId(null); setQuickAddSlot(null); }}
      onOpenProfile={() => openPersonProfile(person)}
      onEdit={() => onEditPerson(person)}
      onRelate={() => relateTo(person)}
      onMore={() => openQuickActions(person)}
      onQuickAdd={async (slot, name) => {
        await onQuickAddRelative(SLOT_MODES[slot], person, name);
        setQuickAddSlot(null);
      }}
      onMoreDetails={(slot) => { setQuickAddSlot(null); onOpenAddPersonForRelationship(SLOT_MODES[slot], person); }}
      onCancelQuickAdd={() => setQuickAddSlot(null)}
    />
  );
  const changeScope = (next: TreeScope) => { if (next === 'full') void load(() => loadCompleteTreeGraph(selectedTree.id)); setScope(next); setRevealed([]); setRootId(selectedId ?? focusRoot); setCollapsed([]); setTraceFrom(null); setTraceTo(null); setFocusRequest(undefined); };


  return (
    <View style={[styles.visualisationTabContainer, { backgroundColor: theme.colors.background }]}>
      <ScreenBackground variant="soft-circles" />
      <SharedLoader visible={isFocused && (pageLoading || loadingTreeData)} label={t(pageLoading ? pageLoadingLabel : 'Loading your family branch…')} />
      {pageError ? <Text accessibilityRole="alert" style={{padding: 12, color: theme.colors.error}}>{pageError}{pageError === t(K.tree.relativesUnavailable) ? '' : ' ' + t(K.treeTabs.useTheSameControlToRetry)}</Text> : null}
      {relateMode ? <View style={{ paddingHorizontal: 12, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Text variant="titleSmall">{t(K.tree.howAreWeRelated)}</Text>
        <Text style={{ flex: 1, minWidth: 200 }} accessibilityLiveRegion="polite">{relateSummary}</Text>
        {traceTo ? <Button compact onPress={() => { setTraceFrom(null); setTraceTo(null); }}>{t(K.tree.compareSomeoneElse)}</Button> : null}
        <Button compact icon="close" onPress={stopRelateMode}>{t(K.tree.exitRelateMode)}</Button>
      </View> : null}
      {!relateMode && (collapsed.length > 0 || traceFrom) ? <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
        {collapsed.length ? <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>{collapsed.map(id => <Button key={id} compact icon="unfold-more-horizontal" onPress={() => setCollapsed(current => current.filter(item => item !== id))}>{peopleById.get(id)?.firstName}: {hiddenChildIds(id, relationships, visibleIds).length} {t(K.treeTabs.moreChildren)}</Button>)}</ScrollView> : null}
        {traceFrom ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ flex: 1 }} accessibilityLiveRegion="polite">{traceTo ? path ? t(K.treeTabs.theHighlightedLineShowsTheRecorded) : t(K.treeTabs.noConnectionIsRecordedBetweenThese) : t(K.treeTabs.selectAnotherPersonOnTheTree)}</Text><IconButton icon="close" accessibilityLabel={t(K.treeTabs.clearRelationshipTrace)} onPress={() => { setTraceFrom(null); setTraceTo(null); }} /></View> : null}
      </View> : null}
      {people.length > 1 && relationships.length === 0 && canEdit && !loadingTreeData ? (
        <View style={{ padding: 16, gap: 8, backgroundColor: theme.colors.surface }}>
          <Text variant="bodyMedium">{t(K.home.linkPeopleTogetherSoTheTreeBecomesAConnectedFamilyInsteadOfSeparatePages)}</Text>
          <Button mode="outlined" icon="family-tree" onPress={onOpenRelationshipDialog} disabled={mutating} style={[BUTTON_CHROME, { alignSelf: 'flex-start' }]} contentStyle={BUTTON_CONTENT_CHROME}>
            {t(K.relationship.addRelationship)}
          </Button>
        </View>
      ) : null}
      {people.length > 0 ? (
        <FamilyTreeCanvas
          people={visiblePeople}
          compactCards
          searchPeople={searchTerm ? searchResults : people}
          searchLoading={searchLoading}
          totalPeopleCount={Math.max(graphTotalPeople, people.length)}
          onSearchQueryChange={changeSearch}
          onSearchPerson={selectSearchPerson}
          hiddenParents={hiddenParents}
          onRevealParents={revealParents}
          moreChildren={moreChildren}
          onRevealChildren={revealChildren}
          preserveAnchorPersonId={selectedId ?? focusRoot}
          relationships={visibleRelationships}
          currentTreeId={selectedTree.id}
          onPressPerson={selectPerson}
          highlightedPersonId={relateMode ? traceTo ?? traceFrom ?? undefined : selectedId ?? undefined}
          searchControls={people.length > 1 ? <><Text numberOfLines={1} variant="titleSmall" style={{ color: theme.colors.primary, flexShrink: 1, paddingHorizontal: 8 }}>{selectedTree.name}</Text><IconButton icon="account-switch-outline" selected={relateMode} mode={relateMode ? 'contained-tonal' : undefined} size={22} accessibilityLabel={t(K.tree.howAreWeRelated)} onPress={() => (relateMode ? stopRelateMode() : startRelateMode())} style={{ margin: 0, width: 44, height: 44 }} /></> : undefined}
          highlightedPathIds={pathIds}
          focusRequest={focusRequest}
          viewportStorageKey={`${selectedTree.id}:${scope}:${focusRoot}`}
          disableSurnameClustering
          currentUserPersonId={currentAssignedPerson?.id ?? undefined}
          initialFocusPersonId={scope === 'full' ? currentAssignedPerson?.id : focusRoot}
          floatingControls
          moreMenuItems={[
            { key: 'full', label: 'Full tree', icon: 'unfold-more-horizontal', selected: scope === 'full', onPress: () => changeScope('full') },
            { key: 'branch', label: 'Family branch', icon: 'family-tree', selected: scope === 'branch', onPress: () => changeScope('branch') },
            { key: 'ancestors', label: 'Ancestors', icon: 'arrow-up-bold-outline', selected: scope === 'ancestors', onPress: () => changeScope('ancestors') },
            { key: 'descendants', label: 'Descendants', icon: 'arrow-down-bold-outline', selected: scope === 'descendants', onPress: () => changeScope('descendants') },
            { key: 'timeline', label: t(K.timeline.open), icon: 'timeline-clock-outline', selected: timelineYear !== null, onPress: () => (timelineYear !== null ? setTimelineYear(null) : openTimeline()) },
            { key: 'relate', label: t(K.tree.howAreWeRelated), icon: 'account-switch-outline', selected: relateMode, onPress: () => (relateMode ? stopRelateMode() : startRelateMode()) },
            ...(selectedId && selectedId !== focusRoot ? [{ key: 'focus-branch', label: 'Focus family branch', icon: 'crosshairs-gps', onPress: () => focusBranch(selectedId) }] : []),
          ]}
          fillAvailableSpace
          familySwitchRef={familySwitchRef}
          activeFamilyRef={activeFamilyRef}
          pendingPersonStates={pendingPersonStates}
          pendingRelationshipPairs={pendingRelationshipPairs}
          fadedPersonIds={fadedPersonIds}
          bottomOverlay={timelineYear !== null && timeline.range ? (
            <TimelineBar
              year={timelineYear}
              range={timeline.range}
              events={timeline.events}
              aliveCount={aliveInTimelineYear}
              nameFor={(id) => peopleById.get(id)?.firstName ?? ''}
              onChangeYear={setTimelineYear}
              onClose={() => setTimelineYear(null)}
            />
          ) : undefined}
          onAddRelative={canEdit && !relateMode ? (slot, person) => { setSelectedId(person.id); setQuickAddSlot(slot); } : undefined}
          onConnectPeople={canEdit && !relateMode ? onConnectPeople : undefined}
          renderSelectionCard={relateMode ? undefined : renderSelectionCard}
        />
      ) : loadingTreeData ? null : (
        <View style={[styles.visualisationEmptyState, { backgroundColor: 'transparent', borderWidth: 0, borderColor: 'transparent' }]}>
          <EmptyState
            icon="family-tree"
            title={t(K.lineage.noVisualTreeYet)}
            message={t(canEdit ? K.tree.familyMembers.startBuilding : K.tree.familyMembers.sharedTreeEmpty)}
            actionLabel={canEdit ? t(K.home.addFamilyMember) : undefined}
            onAction={canEdit ? onOpenAddPerson : undefined}
            disabled={mutating}
          />
        </View>
      )}
    </View>
  );
}
