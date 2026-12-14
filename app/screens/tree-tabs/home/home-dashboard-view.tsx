import { canUserReviewApprovalRequest } from '../../../../components/dto/approval';
import { FamilyWelcome } from './family-welcome';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { ActivityIndicator, Button, Text, useTheme } from 'react-native-paper';
import { FloatingSnackbar, GlobalStyles, HorizontalTabStrip, InfoDialog, Reveal, ScreenBackground, SectionCard, TabStripCard } from '../../../../components';
import type { MainTabParamList } from '../../../../components/dto/navigation';
import { useI18n } from '../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../i18n/keys';
import { formatPersonName } from '../../../../components/person-formatting';
import { getActivityNotificationCount } from '../shared';
import type { SharedTabProps } from '../shared';
import { FamilyHighlightsPanel } from '../tree-settings/family-highlights-panel';
import { buildMissingDetailSuggestionForPerson } from '../../profile-shared/suggestions';
import {
  buildDashboardTasks,
  resolveDashboardSuggestionAction,
  type DashboardBundle,
  type DashboardLens,
  type DashboardSectionKey,
  type DashboardSuggestionActionContext,
  type DashboardTabKey,
  type HeroAction,
  type HeroAttentionCallout,
  type MissingMemberDetail,
  type OverviewPriorityItem,
  type SetupStep,
} from './dashboard-model';
import { useDashboardActivity } from './hooks/use-dashboard-activity';
import { useDashboardPrompts } from './hooks/use-dashboard-prompts';
import { useDashboardVisit } from './hooks/use-dashboard-visit';
import { TreeProgressPanel } from './sections/tree-progress-panel';
import { SetupChecklistCard, type SetupChecklistItem } from './sections/setup-checklist-card';
import { FirstTreeGuideCard } from './sections/first-tree-guide-card';
import { useFirstTreeGuideState } from './hooks/use-first-tree-guide';
import { useTreeStore } from '../../../../stores/tree-store';
import { guideProgress, nextGuideStep } from '../../../../components/first-tree-guide';
import type { NextStepInfo } from './sections/coming-up-card';
import { HomeSkeleton } from '../../../../components/skeleton';

const styles = GlobalStyles.treeDetail;
const profileStyles = GlobalStyles.personProfile;

export function HomeDashboardView(props: SharedTabProps) {
  const isFocused = useIsFocused();
  const theme = useTheme();
  const { t } = useI18n();
  const navigation = useNavigation<any>();
  const {
    selectedTree,
    people,
    relationships,
    approvalRequests,
    notifications,
    mergeRequests,
    mergeHistory,
    notificationActivityStates,
    trees,
    userId,
    loadingTreeData,
    currentAssignedPerson,
    followUpTreePromptsPending,
    onOpenAddPerson,
    onOpenAddPersonForRelationship,
    onOpenAddSelf,
    onOpenRelationshipDialog,
    onEditPerson,
    openPersonProfile,
    canEdit,
    onOpenTreeSettingsTarget,
    onConsumeFollowUpTreePrompts,
  } = props;
  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const [showFollowUpTreePrompts, setShowFollowUpTreePrompts] = useState(false);
  const suggestionActionContext = useMemo<DashboardSuggestionActionContext>(() => ({
    peopleById,
    onEditPerson,
    openPersonProfile,
    onOpenAddPersonForRelationship,
    onOpenAddPerson,
    onOpenAddSelf,
    onOpenRelationshipDialog,
  }), [onEditPerson, onOpenAddPerson, onOpenAddPersonForRelationship, onOpenAddSelf, onOpenRelationshipDialog, openPersonProfile, peopleById]);
  const dashboardTaskInputs = useMemo(() => ({
    people,
    currentAssignedPerson,
    currentSelfAssignmentSuggestions: props.currentSelfAssignmentSuggestions,
    relationships,
    canEdit,
  }), [canEdit, currentAssignedPerson, people, props.currentSelfAssignmentSuggestions, relationships]);

  useEffect(() => {
    if (!isFocused) {
      setShowFollowUpTreePrompts(false);
      return;
    }

    if (!followUpTreePromptsPending) {
      return;
    }

    setShowFollowUpTreePrompts(true);
    onConsumeFollowUpTreePrompts();
  }, [followUpTreePromptsPending, isFocused, onConsumeFollowUpTreePrompts]);

  const { storyTasks, treeTasks } = useMemo(
    () => buildDashboardTasks(dashboardTaskInputs, suggestionActionContext, showFollowUpTreePrompts, t),
    [dashboardTaskInputs, showFollowUpTreePrompts, suggestionActionContext, t],
  );
  const tasks = useMemo(() => [...storyTasks, ...treeTasks], [storyTasks, treeTasks]);
  const promptStorageId = `${selectedTree.id}:${currentAssignedPerson?.id ?? 'unlinked'}`;
  const { dismissedTaskIds, dismissTask, restoreHiddenPrompts, celebrationMessage, setCelebrationMessage } = useDashboardPrompts(tasks, promptStorageId, showFollowUpTreePrompts, t);
  const taskMetrics = useMemo(() => {
    const dismissedTaskIdSet = new Set(dismissedTaskIds);
    const visibleStoryTasks = storyTasks.filter((task) => !task.done && !dismissedTaskIdSet.has(task.id));
    const visibleTreeTasks = treeTasks.filter((task) => !task.done && !dismissedTaskIdSet.has(task.id));

    return {
      visibleStoryTasks,
      visibleTreeTasks,
      bestStoryStep: visibleStoryTasks[0] ?? null,
      bestTreeStep: visibleTreeTasks[0] ?? null,
      bestNextStep: [...visibleStoryTasks, ...visibleTreeTasks]
        .sort((left, right) => (right.score ?? 0) - (left.score ?? 0) || left.title.localeCompare(right.title))[0] ?? null,
    };
  }, [dismissedTaskIds, storyTasks, treeTasks]);
  const {
    visibleStoryTasks,
    visibleTreeTasks,
    bestStoryStep,
    bestTreeStep,
    bestNextStep,
  } = taskMetrics;
  const pendingBuildTaskCount = visibleStoryTasks.length + visibleTreeTasks.length;
  const setupSteps = useMemo<SetupStep[]>(() => {
    const hasLinkedProfile = Boolean(currentAssignedPerson);
    const hasMinimumMembers = people.length >= 2;
    const hasFirstConnection = relationships.length > 0;
    const firstMissingBirthdatePerson = people.find((person) => !person.birthDate?.trim()) ?? null;

    const steps: SetupStep[] = [];

    if (showFollowUpTreePrompts) {
      if (!hasLinkedProfile || hasMinimumMembers) {
        steps.push({
          id: 'setup-profile',
          title: t(K.home.createYourProfile),
          description: t(K.home.linkYourselfIntoTheTreePersonally),
          done: hasLinkedProfile,
          action: hasLinkedProfile && currentAssignedPerson ? () => openPersonProfile(currentAssignedPerson) : onOpenAddSelf,
        });
      }

      if (hasMinimumMembers) {
        steps.push({
          id: 'setup-relationship',
          title: t(K.home.connectTheRelationship),
          description: t(K.home.linkPeopleTogetherSoTheTreeBecomesAConnectedFamilyInsteadOfSeparatePages),
          done: hasFirstConnection,
          action: onOpenRelationshipDialog,
        });
      }

      if (firstMissingBirthdatePerson) {
        steps.push({
          id: 'setup-birthdate',
          title: t(K.home.fillInBirthDetails),
          description: t(K.home.datesAnchorTheStoryAndHelpPlaceEachGenerationCorrectly),
          done: false,
          action: () => onEditPerson(firstMissingBirthdatePerson),
        });
      }
    }

    return steps;
  }, [currentAssignedPerson, onEditPerson, onOpenAddSelf, onOpenRelationshipDialog, openPersonProfile, people, relationships, showFollowUpTreePrompts, t]);
  const setupCompletedCount = setupSteps.filter((step) => step.done).length;
  const nextSetupStep = setupSteps.find((step) => !step.done) ?? null;
  const isSetupMode = !currentAssignedPerson || (showFollowUpTreePrompts && (people.length <= 2 || relationships.length === 0 || setupCompletedCount < setupSteps.length));
  const activityMetrics = useDashboardActivity(props, t);
  const {
    pendingApprovals,
    pendingInvites,
    activeMergeReviews,
    firstPendingApproval,
    firstPendingMergeReview,
    needsAttentionCount,
    latestActivityAttentionItem,
  } = activityMetrics;
  const activityNotificationCount = useMemo(() => {
    return getActivityNotificationCount({
      approvalRequests,
      mergeRequests,
      mergeHistory,
      notifications,
      notificationActivityStates,
      trees,
      userId,
    });
  }, [approvalRequests, mergeHistory, mergeRequests, notificationActivityStates, notifications, trees, userId]);
  const [deeperExpanded, setDeeperExpanded] = useState(false);
  const [buildInfoVisible, setBuildInfoVisible] = useState(false);
  const [showTreeProgress, setShowTreeProgress] = useState(false);
  const [heroInfoVisible, setHeroInfoVisible] = useState(false);
  const [dashboardTab, setDashboardTab] = useState<DashboardTabKey>('overview');
  const hasUserSelectedDashboardTabRef = useRef(false);
  const dashboardVisitStorageId = `${userId ?? 'anonymous'}:${selectedTree.id}`;
  const isEmptyTree = people.length === 0;
  const scrollRef = useRef<ScrollView | null>(null);
  const sectionOffsetsRef = useRef<Record<DashboardSectionKey, number>>({
    'since-last-visit': 0,
    'keep-building': 0,
    'family-highlights': 0,
  });

  const lastVisitAt = useDashboardVisit(dashboardVisitStorageId, isFocused);

  const registerSectionOffset = useCallback((key: DashboardSectionKey) => (event: LayoutChangeEvent) => {
    sectionOffsetsRef.current[key] = event.nativeEvent.layout.y;
  }, []);

  const scrollToSection = useCallback((key: DashboardSectionKey) => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, sectionOffsetsRef.current[key] - 12),
        animated: true,
      });
    });
  }, []);

  const focusSection = useCallback((key: DashboardSectionKey) => {
    if (key === 'since-last-visit') {
      navigation.navigate('notifications');
    }
    if (key === 'family-highlights') {
      setDashboardTab('highlights');
    }
    if (key === 'keep-building') {
      setShowTreeProgress(true);
      setDashboardTab('overview');
      setDeeperExpanded(true);
    }

    setTimeout(() => {
      scrollToSection(key);
    }, 120);
  }, [navigation, scrollToSection]);

  const dashboardLens: DashboardLens = dashboardTab === 'activity'
    ? 'activity'
    : 'focus';

  const dashboardTabs = useMemo<Array<{ key: DashboardTabKey; label: string; icon: string }>>(
    () => [
      { key: 'overview', label: t(K.dashboard.ourFamily), icon: 'view-dashboard-outline' },
      { key: 'highlights', label: t(K.dashboard.familyOccasions), icon: 'star-four-points-outline' },
    ],
    [t],
  );
  const isOverviewTab = dashboardTab === 'overview';

  const openFamilyActivity = useCallback(() => {
    navigation.navigate('notifications');
  }, [navigation]);

  const openApprovals = useCallback(() => {
    if (firstPendingApproval && onOpenTreeSettingsTarget) {
      onOpenTreeSettingsTarget({ tab: 'approvals', itemId: firstPendingApproval.id, mode: 'approval' });
      navigation.navigate('treeSettings' satisfies keyof MainTabParamList);
      return;
    }

    navigation.navigate('treeSettings' satisfies keyof MainTabParamList);
  }, [firstPendingApproval, navigation, onOpenTreeSettingsTarget]);

  const openMergeReviews = useCallback(() => {
    if (firstPendingMergeReview && onOpenTreeSettingsTarget) {
      onOpenTreeSettingsTarget({ tab: 'merges', itemId: firstPendingMergeReview.id, mode: 'merge' });
      navigation.navigate('treeSettings' satisfies keyof MainTabParamList);
      return;
    }

    navigation.navigate('treeSettings' satisfies keyof MainTabParamList);
  }, [firstPendingMergeReview, navigation, onOpenTreeSettingsTarget]);

  const openMergeInvites = useCallback(() => {
    openFamilyActivity();
  }, [openFamilyActivity]);

  const heroAction = useMemo<HeroAction>(() => {
    if (dashboardLens === 'activity') {
      if (latestActivityAttentionItem) {
        const action = latestActivityAttentionItem.actionKey === 'approvals'
          ? openApprovals
          : latestActivityAttentionItem.actionKey === 'merge-reviews'
            ? openMergeReviews
            : openFamilyActivity;
        return {
          label: latestActivityAttentionItem.title,
          description: latestActivityAttentionItem.description,
          action,
          buttonLabel: t(K.home.activity),
        };
      }
      return {
        label: t(K.home.viewFamilyActivity),
        description: t(K.home.everythingIsCalmRightNowButYouCanStillOpenTheActivityAreas),
        action: openFamilyActivity,
        buttonLabel: t(K.home.activity),
      };
    }

    if (isSetupMode && nextSetupStep) {
      return {
        label: nextSetupStep.title,
        description: nextSetupStep.description,
        action: nextSetupStep.action,
        taskId: nextSetupStep.id,
      };
    }

    if (bestNextStep) {
      return {
        label: bestNextStep.ctaLabel,
        description: bestNextStep.description,
        action: bestNextStep.action,
        taskId: bestNextStep.id,
      };
    }

    if (bestStoryStep) {
      return {
        label: bestStoryStep.ctaLabel,
        description: bestStoryStep.description,
        action: bestStoryStep.action,
        taskId: bestStoryStep.id,
      };
    }

    return {
      label: currentAssignedPerson ? t(K.home.openMyProfile) : t(K.home.startMyProfile),
      description: t(K.home.yourEssentialsAreInPlaceOpenTheStoryPageAndKeepBuildingFromThere),
      action: currentAssignedPerson ? () => openPersonProfile(currentAssignedPerson) : onOpenAddSelf,
    };
  }, [
    bestNextStep,
    bestStoryStep,
    currentAssignedPerson,
    dashboardLens,
    isSetupMode,
    latestActivityAttentionItem,
    nextSetupStep,
    onOpenAddSelf,
    openFamilyActivity,
    openApprovals,
    openMergeReviews,
    openPersonProfile,
    t,
  ]);

  const lensSubtitle = isSetupMode
    ? t(K.home.startWithTheSetupStepsBelowOnceTheBasicsAreInPlaceThisHomeScreenOpensUpIntoTheFullFamilyDashboard)
    : dashboardLens === 'activity'
      ? t(K.home.reviewWhatChangedWhatIsWaitingAndWhereSharedWorkNeedsADecision)
      : currentAssignedPerson
        ? t(K.home.hereIsTheBestNextStepToMakeYourProfileFeelFullerAndYourBranchMoreConnected)
        : t(K.home.startByLinkingYourselfIntoTheTreeThenTheAppCanGuideYouThroughTheStepsThatAlreadyExistHere);

  const heroAttentionCallout = useMemo<HeroAttentionCallout | null>(() => {
    if (pendingApprovals > 0) {
      return {
        title: t(K.home.approvalsWaitingCount, { count: pendingApprovals }),
        description: firstPendingApproval
          ? `${firstPendingApproval.title} · ${firstPendingApproval.description}`
          : t(K.home.sharedActivityThatCouldUseALookBeforeItSlipsOutOfView),
        action: openApprovals,
        buttonLabel: t(K.home.whatNeedsReview),
      };
    }

    if (pendingInvites > 0) {
      return {
        title: t(K.home.mergeInvitesWaitingCount, { count: pendingInvites }),
        description: latestActivityAttentionItem?.description ?? t(K.home.sharedActivityThatCouldUseALookBeforeItSlipsOutOfView),
        action: openMergeInvites,
        buttonLabel: t(K.home.activity),
      };
    }

    if (activeMergeReviews > 0) {
      return {
        title: t(K.home.mergeReviewsWaitingCount, { count: activeMergeReviews }),
        description: firstPendingMergeReview
          ? `${firstPendingMergeReview.preview.sourceTree.treeName} ↔ ${firstPendingMergeReview.preview.targetTree.treeName}`
          : t(K.home.sharedActivityThatCouldUseALookBeforeItSlipsOutOfView),
        action: openMergeReviews,
        buttonLabel: t(K.home.whatNeedsReview),
      };
    }

    return null;
  }, [
    activeMergeReviews,
    firstPendingApproval,
    firstPendingMergeReview,
    latestActivityAttentionItem,
    openApprovals,
    openMergeInvites,
    openMergeReviews,
    pendingApprovals,
    pendingInvites,
    t,
  ]);

  const heroTitle = isSetupMode
    ? nextSetupStep?.title ?? heroAction.label
    : dashboardLens === 'focus'
      ? bestNextStep?.title ?? bestStoryStep?.title ?? heroAction.label
      : heroAction.label;

  const dashboardBundles = useMemo<DashboardBundle[]>(() => {
    if (!isOverviewTab || !deeperExpanded) {
      return [];
    }

    const bundles: DashboardBundle[] = [];

    if (visibleStoryTasks.length > 0 && bestStoryStep) {
      bundles.push({
        id: 'story',
        title: t(K.home.completeYourStory),
        description: t(K.home.theseStepsShapeYourOwnPageIntoAFullerBiography),
        actionLabel: t(K.home.continueProfile),
        remainingCount: visibleStoryTasks.length,
        action: bestStoryStep.action,
      });
    }

    if (visibleTreeTasks.length > 0 && bestTreeStep) {
      bundles.push({
        id: 'tree',
        title: t(K.home.completeYourTree),
        description: t(K.home.theseStepsGrowTheFamilyBeyondOnePersonAndStrengthenTheBranchStructure),
        actionLabel: t(K.home.continueTree),
        remainingCount: visibleTreeTasks.length,
        action: bestTreeStep.action,
      });
    }

    return bundles;
  }, [bestStoryStep, bestTreeStep, deeperExpanded, isOverviewTab, t, visibleStoryTasks.length, visibleTreeTasks.length]);

  const missingMemberDetails = useMemo<MissingMemberDetail[]>(() => {
    return people
      .map((person) => {
        const suggestion = buildMissingDetailSuggestionForPerson(person, relationships, t);
        if (!suggestion) {
          return null;
        }

        return {
          personId: person.id,
          name: formatPersonName(person),
          summary: suggestion.description,
          score: suggestion.score ?? 0,
          action: resolveDashboardSuggestionAction(suggestion.actionTarget, suggestionActionContext),
        };
      })
      .filter((item): item is MissingMemberDetail => Boolean(item))
      .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name))
      .slice(0, 3);
  }, [people, relationships, suggestionActionContext, t]);

  const overviewStats = useMemo(() => ([
    { id: 'people', label: t(K.home.familyMembersMetric), value: String(people.length) },
    { id: 'connections', label: t(K.home.connectFamily), value: String(relationships.length) },
    { id: 'tasks', label: t(K.home.openTasksMetric), value: String(isSetupMode ? Math.max(0, setupSteps.length - setupCompletedCount) : pendingBuildTaskCount) },
    { id: 'review', label: t(K.home.whatNeedsReview), value: String(needsAttentionCount) },
  ]), [
    isSetupMode,
    needsAttentionCount,
    pendingBuildTaskCount,
    people.length,
    relationships.length,
    setupCompletedCount,
    setupSteps.length,
    t,
  ]);

  const overviewPriorityItems = useMemo<OverviewPriorityItem[]>(() => {
    const items: OverviewPriorityItem[] = [];

    if (heroAttentionCallout) {
      items.push({
        id: 'attention-callout',
        title: heroAttentionCallout.title,
        description: heroAttentionCallout.description,
        actionLabel: heroAttentionCallout.buttonLabel,
        action: heroAttentionCallout.action,
        tone: 'attention',
      });
    }

    if (isSetupMode) {
      for (const step of setupSteps.filter((item) => !item.done).slice(0, 3)) {
        items.push({
          id: step.id,
          title: step.title,
          description: step.description,
          actionLabel: t(K.home.doThis),
          action: step.action,
          tone: 'default',
        });
      }
    } else {
      for (const task of visibleTreeTasks.slice(0, 2)) {
        items.push({
          id: task.id,
          title: task.title,
          description: task.description,
          actionLabel: task.ctaLabel,
          action: task.action,
          tone: 'default',
        });
      }
    }

    for (const item of missingMemberDetails.slice(0, 2)) {
      items.push({
        id: `missing-${item.personId}`,
        title: item.name,
        description: item.summary,
        actionLabel: t(K.home.reviewMemberDetails),
        action: item.action,
        tone: 'default',
      });
    }

    if (items.length === 0) {
      items.push({
        id: 'hero-fallback',
        title: heroTitle,
        description: heroAction.description,
        actionLabel: heroAction.buttonLabel ?? heroAction.label,
        action: heroAction.action,
        tone: 'default',
      });
    }

    return items.slice(0, 4);
  }, [
    heroAction.action,
    heroAction.buttonLabel,
    heroAction.description,
    heroAction.label,
    heroAttentionCallout,
    heroTitle,
    isSetupMode,
    missingMemberDetails,
    setupSteps,
    t,
    visibleTreeTasks,
  ]);

  const sinceLastVisit = useMemo(() => {
    if (!lastVisitAt) {
      return [];
    }

    const items: Array<{ id: string; label: string; onPress: () => void }> = [];
    const newPeopleCount = people.filter((person) => person.createdAt > lastVisitAt).length;
    const updatedRelationshipCount = relationships.filter((relationship) => relationship.createdAt > lastVisitAt).length;
    const pendingApprovalCount = approvalRequests.filter((request) => request.updatedAt > lastVisitAt && canUserReviewApprovalRequest(request, userId)).length;
    const newInviteCount = notifications.filter((notification) => notification.createdAt > lastVisitAt && notification.type === 'merge-invite' && notification.status === 'pending').length;

    if (newPeopleCount > 0) {
      items.push({ id: 'people', label: t(K.home.newFamilyMembersCount, { count: newPeopleCount }), onPress: () => focusSection('family-highlights') });
    }
    if (updatedRelationshipCount > 0) {
      items.push({ id: 'relationships', label: t(K.home.newConnectionsCount, { count: updatedRelationshipCount }), onPress: () => navigation.navigate('members' satisfies keyof MainTabParamList) });
    }
    if (pendingApprovalCount > 0) {
      items.push({ id: 'approvals', label: t(K.home.approvalsWaitingCount, { count: pendingApprovalCount }), onPress: openApprovals });
    }
    if (newInviteCount > 0) {
      items.push({ id: 'invites', label: t(K.home.newMergeInvitesCount, { count: newInviteCount }), onPress: openMergeInvites });
    }

    return items;
  }, [approvalRequests, focusSection, lastVisitAt, navigation, notifications, openApprovals, openMergeInvites, people, relationships, t, userId]);

  // One next step for the side card. Memory prompts are left out because the journal hero
  // already offers "Add a memory"; that keeps a single memory action on the page.
  const sideNextStep = useMemo<NextStepInfo | null>(() => {
    if (!canEdit || isEmptyTree) return null;
    const task = [...visibleTreeTasks, ...visibleStoryTasks]
      .filter((item) => item.category !== 'memories')
      .sort((left, right) => (right.score ?? 0) - (left.score ?? 0) || left.title.localeCompare(right.title))[0];
    if (task) {
      return { title: task.title, buttonLabel: task.ctaLabel, action: task.action, onHide: () => dismissTask(task.id) };
    }
    if (heroAction.taskId) return null;
    return { title: heroTitle, buttonLabel: heroAction.buttonLabel ?? heroAction.label, action: heroAction.action };
  }, [canEdit, dismissTask, heroAction, heroTitle, isEmptyTree, visibleStoryTasks, visibleTreeTasks]);

  // Setup / empty tree: one primary action and a compact list instead of several competing cards.
  const setupChecklist = useMemo<{ primary: SetupChecklistItem; items: SetupChecklistItem[] } | null>(() => {
    const pendingSteps = setupSteps.filter((step) => !step.done);
    if (!isEmptyTree && !(isSetupMode && pendingSteps.length > 0)) return null;
    const items: SetupChecklistItem[] = setupSteps.map((step) => ({ id: step.id, title: step.title, description: step.description, done: step.done, action: step.action }));
    if (!currentAssignedPerson && !items.some((item) => item.id === 'setup-profile')) {
      items.unshift({ id: 'start-profile', title: t(K.home.startMyProfile), description: t(K.home.startTheTreeWithYourselfOrFirstRelative), action: onOpenAddSelf });
    }
    if (canEdit) {
      items.push({ id: 'add-member', title: t(K.home.addFamilyMember), action: () => onOpenAddPerson() });
    }
    const primary = items.find((item) => !item.done) ?? items[0];
    return primary ? { primary, items: items.filter((item) => item !== primary) } : null;
  }, [canEdit, currentAssignedPerson, isEmptyTree, isSetupMode, onOpenAddPerson, onOpenAddSelf, setupSteps, t]);

  // New trees: walk the person through adding parents, then grandparents, one card at a time.
  const guideState = useFirstTreeGuideState(dashboardVisitStorageId);
  // Large trees load a branch at a time, so count the whole tree, not what is on screen.
  const treePeopleCount = useTreeStore((state) => (state.treeDataTreeId === selectedTree.id ? state.graphTotalPeople : 0)) || people.length;
  const guide = useMemo(() => {
    if (!canEdit || !currentAssignedPerson || !guideState.ready || guideState.hidden || treePeopleCount > 40) return null;
    const step = nextGuideStep(currentAssignedPerson.id, relationships, guideState.skipped);
    if (!step) return null;
    return { step, child: peopleById.get(step.childId) ?? null, ...guideProgress(currentAssignedPerson.id, relationships) };
  }, [canEdit, currentAssignedPerson, guideState.hidden, guideState.ready, guideState.skipped, peopleById, relationships, treePeopleCount]);

  if (loadingTreeData) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <ScreenBackground />
        <HomeSkeleton label={t(K.skeleton.loadingHome)} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScreenBackground />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: 72, width: '100%', maxWidth: 1200, alignSelf: 'center' }]}
        showsVerticalScrollIndicator={false}
      >
        <Reveal delay={60}>
          <TabStripCard>
            <HorizontalTabStrip
              items={dashboardTabs}
              activeKey={dashboardTab}
              onChange={(key) => {
                hasUserSelectedDashboardTabRef.current = true;
                setDashboardTab(key);
                scrollRef.current?.scrollTo({ y: 0, animated: true });
              }}
              contentContainerStyle={profileStyles.tabStripContent}
              itemStyle={profileStyles.tabStripItem}
            />
          </TabStripCard>
        </Reveal>
        {dashboardTab === 'overview' ? <FamilyWelcome
          key={dashboardVisitStorageId}
          {...props}
          onOpenOccasions={() => setDashboardTab('highlights')}
          updates={!props.loadingNotifications ? <>
            {activityNotificationCount > 0 ? <SectionCard style={{ gap: 8 }}>
              <Text variant="titleMedium">{t(K.home.whatNeedsReview)} · {activityNotificationCount}</Text>
              <Button mode="contained" onPress={firstPendingApproval ? openApprovals : firstPendingMergeReview ? openMergeReviews : openFamilyActivity}>{t(K.dashboard.review)}</Button>
              {firstPendingApproval ? <Text>{firstPendingApproval.title}</Text> : null}
              {activityNotificationCount > 1 ? <Button onPress={openFamilyActivity}>{t(K.home.viewFamilyActivity)}</Button> : null}
            </SectionCard> : null}
            {sinceLastVisit.length > 0 ? <SectionCard style={{ gap: 8 }}>
              <Text variant="titleMedium">{t(K.dashboard.sinceYourLastVisit)}</Text>
              {sinceLastVisit.map(item => <Button key={item.id} onPress={item.onPress}>{item.label}</Button>)}
            </SectionCard> : null}
          </> : <ActivityIndicator accessibilityLabel={t(K.dashboard.loadingFamilyUpdates)} />}
          nextStep={setupChecklist || guide ? null : sideNextStep}
          setupCard={guide ? (
            <FirstTreeGuideCard
              step={guide.step}
              child={guide.child}
              filled={guide.filled}
              total={guide.total}
              onAdd={() => { if (guide.child) onOpenAddPersonForRelationship('parent-of', guide.child); }}
              onSkip={() => guideState.skip(guide.step.key)}
              onNotNow={guideState.hide}
            />
          ) : setupChecklist ? <SetupChecklistCard primary={setupChecklist.primary} items={setupChecklist.items} /> : undefined}
        /> : null}

      {dashboardTab === 'overview' && !setupChecklist ? <Button icon={showTreeProgress ? 'chevron-up' : 'chevron-down'} onPress={() => setShowTreeProgress(value => !value)} style={{ alignSelf: 'flex-start', marginVertical: 12 }}>{t(K.dashboard.helpOurFamilyTreeGrow)}</Button> : null}
      {dashboardTab === 'overview' && !setupChecklist && showTreeProgress ? (
        <Reveal delay={70}>
          <TreeProgressPanel
            isSetupMode={isSetupMode}
            needsAttentionCount={needsAttentionCount}
            overviewStats={overviewStats}
            missingMemberDetails={missingMemberDetails}
            relationshipCount={relationships.length}
            overviewPriorityItems={overviewPriorityItems}
            heroDescription={heroAction.description}
            deeperExpanded={deeperExpanded}
            onToggleDeeper={() => setDeeperExpanded((current) => !current)}
            onBuildSectionLayout={registerSectionOffset('keep-building')}
            onOpenInfo={() => setHeroInfoVisible(true)}
            onOpenBuildInfo={() => setBuildInfoVisible(true)}
            dashboardBundles={dashboardBundles}
            visibleStoryTasks={visibleStoryTasks}
            visibleTreeTasks={visibleTreeTasks}
            dismissTask={dismissTask}
            hasHiddenPrompts={dismissedTaskIds.length > 0}
            restoreHiddenPrompts={restoreHiddenPrompts}
            currentAssignedPerson={currentAssignedPerson}
            openPersonProfile={openPersonProfile}
            onOpenAddSelf={onOpenAddSelf}
            onOpenAddPerson={() => onOpenAddPerson()}
            canEdit={canEdit}
          />
        </Reveal>
      ) : null}

      {dashboardTab === 'highlights' ? (
        <Reveal delay={110}>
          <View onLayout={registerSectionOffset('family-highlights')}>
            <FamilyHighlightsPanel
              people={people}
              currentAssignedPerson={currentAssignedPerson}
              openPersonProfile={openPersonProfile}
            />
          </View>
        </Reveal>
      ) : null}

      <InfoDialog
        visible={heroInfoVisible}
        title={heroTitle}
        message={(
          <>
            <Text variant="labelLarge">{t(K.home.whyThisMatters)}</Text>
            <Text variant="bodyMedium" style={{ marginTop: 8 }}>
              {heroAction.description}
            </Text>
            <Text variant="bodyMedium" style={{ marginTop: 12 }}>
              {lensSubtitle}
            </Text>
          </>
        )}
        onDismiss={() => setHeroInfoVisible(false)}
      />
      <InfoDialog
        visible={buildInfoVisible}
        title={isSetupMode ? t(K.home.aboutSetupWizard) : t(K.home.aboutBuildYourFamily)}
        message={
          isSetupMode
            ? t(K.home.theseStepsGuideABrandNewTreeFromFirstProfileToFirstRealFamilyStructure)
            : t(K.home.buildYourFamilySeparatesProfileWorkFromTreeBuildingSoItIsEasierToGrowYourOwnStoryAndTheWiderTreeWithoutMixingThemTogether)
        }
        onDismiss={() => setBuildInfoVisible(false)}
      />
      <FloatingSnackbar
        visible={Boolean(celebrationMessage)}
        onDismiss={() => setCelebrationMessage(null)}
        duration={2600}
        action={{
          label: t(K.home.nice),
          onPress: () => setCelebrationMessage(null),
        }}
      >
        {celebrationMessage}
      </FloatingSnackbar>
      </ScrollView>
    </View>
  );
}
