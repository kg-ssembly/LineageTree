import type { SuggestionActionTarget } from '../../../../components';
import type { SharedTabProps } from '../shared';
import { buildTreeSuggestions } from '../../profile-shared/suggestions';

export type SetupStep = {
  id: string;
  title: string;
  description: string;
  done: boolean;
  action: () => void;
};

export type DashboardSectionKey = 'since-last-visit' | 'keep-building' | 'family-highlights';
export type DashboardLens = 'focus' | 'activity';
export type DashboardTabKey = 'overview' | 'highlights' | 'activity';

export type ActivityAttentionItem = {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  actionKey: 'activity-feed' | 'approvals' | 'merge-reviews';
};

export type HeroAction = {
  label: string;
  description: string;
  action: () => void;
  buttonLabel?: string;
  taskId?: string;
};

export type HeroAttentionCallout = {
  title: string;
  description: string;
  action: () => void;
  buttonLabel: string;
};

export type DashboardBundle = {
  id: 'story' | 'tree';
  title: string;
  description: string;
  actionLabel: string;
  remainingCount: number;
  action: () => void;
};

export type MissingMemberDetail = {
  personId: string;
  name: string;
  summary: string;
  score: number;
  action: () => void;
};

export type OverviewPriorityItem = {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  action: () => void;
  tone: 'default' | 'attention';
};

export type DashboardSuggestionActionContext = Pick<
  SharedTabProps,
  'onEditPerson' | 'openPersonProfile' | 'onOpenAddPersonForRelationship' | 'onOpenAddPerson' | 'onOpenAddSelf' | 'onOpenRelationshipDialog'
> & {
  peopleById: Map<string, SharedTabProps['people'][number]>;
};

export function resolveDashboardSuggestionAction(
  target: SuggestionActionTarget,
  context: DashboardSuggestionActionContext,
) {
  switch (target.kind) {
    case 'edit-profile': {
      const person = context.peopleById.get(target.personId);
      return person ? () => context.onEditPerson(person) : () => undefined;
    }
    case 'open-profile': {
      const person = context.peopleById.get(target.personId);
      return person
        ? () => context.openPersonProfile(person, {
          initialTab: target.initialTab,
          initialMemorySectionTab: target.initialMemorySectionTab,
        })
        : () => undefined;
    }
    case 'add-relationship': {
      const person = context.peopleById.get(target.personId);
      return person ? () => context.openPersonProfile(person, { initialTab: 'relationships' }) : () => undefined;
    }
    case 'add-relative': {
      const person = context.peopleById.get(target.personId);
      return person ? () => context.onOpenAddPersonForRelationship(target.mode, person) : () => undefined;
    }
    case 'add-person':
      return context.onOpenAddPerson;
    case 'add-self':
      return context.onOpenAddSelf;
    default:
      return context.onOpenRelationshipDialog;
  }
}

export function buildDashboardTasks(
  taskInputs: Pick<SharedTabProps, 'people' | 'currentAssignedPerson' | 'currentSelfAssignmentSuggestions' | 'relationships' | 'canEdit'>,
  suggestionActionContext: DashboardSuggestionActionContext,
  showFollowUpTreePrompts: boolean,
  t: (key: string, params?: Record<string, string | number | null | undefined>) => string,
) {
  const { storySuggestions, treeSuggestions } = buildTreeSuggestions({
    people: taskInputs.people,
    currentAssignedPerson: taskInputs.currentAssignedPerson,
    currentSelfAssignmentSuggestionsCount: taskInputs.currentSelfAssignmentSuggestions.length,
    relationships: taskInputs.relationships,
    canEdit: taskInputs.canEdit,
    showFollowUpTreePrompts,
  }, t);

  return {
    storyTasks: storySuggestions.map((suggestion) => ({
      ...suggestion,
      dashboardSection: 'story',
      done: suggestion.done ?? false,
      score: suggestion.score ?? 0,
      action: resolveDashboardSuggestionAction(suggestion.actionTarget, suggestionActionContext),
    })),
    treeTasks: treeSuggestions.map((suggestion) => ({
      ...suggestion,
      dashboardSection: 'tree',
      done: suggestion.done ?? false,
      score: suggestion.score ?? 0,
      action: resolveDashboardSuggestionAction(suggestion.actionTarget, suggestionActionContext),
    })),
  };
}
