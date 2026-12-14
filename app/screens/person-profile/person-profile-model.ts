import type { PersonRelationshipMode } from '../../../components/person-relationship-dialog';
import type { PersonLifeEvent, PersonMutationPayload, PersonRecord } from '../../../components/dto/person';
import type { RelationshipRecord } from '../../../components/dto/relationship';
import type { PersonProfileRouteMemorySection, PersonProfileRouteTab } from '../../../components/dto/navigation';
import { I18N_KEYS as K } from '../../../i18n/keys';
import { type MaidenTreeSuggestionCandidate } from '../tree-screen-helpers';
import {
  type PersonMemorySectionTabKey
} from '../profile-shared';

type PersonProfileRouteParams = {
  treeId: string;
  personId: string;
  initialTab?: PersonProfileRouteTab;
  initialMemorySectionTab?: PersonProfileRouteMemorySection;
};

type PersonProfileNavigation = {
  canGoBack: () => boolean;
  getState?: () => { type?: string };
  goBack: () => void;
  navigate: (name: string, params?: unknown) => void;
  push?: (name: string, params?: unknown) => void;
  setOptions: (options: { title?: string }) => void;
};

export type Props = {
  navigation: PersonProfileNavigation;
  route: {
    params: PersonProfileRouteParams;
  };
};

export type ConfirmState = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  action: (() => Promise<void>) | null;
};

export type RelationshipDialogState = {
  visible: boolean;
  relationship: RelationshipRecord | null;
};

export type LifeEventDialogState = {
  visible: boolean;
  event: PersonLifeEvent | null;
};

export type MaidenTreeSuggestionState = {
  visible: boolean;
  person: PersonRecord | null;
  relatedTreeCandidates: MaidenTreeSuggestionCandidate[];
};

export type HelperDialogKey = 'tabs' | 'relationships' | 'descendant-tree' | 'ascendant-tree' | 'memories-gallery';

export type PersonProfileTabKey = 'biography' | 'relationships' | 'descendant-tree' | 'ascendant-tree' | 'memories-gallery';

export function resolveInitialProfileTab(initialTab?: PersonProfileRouteTab): PersonProfileTabKey {
  return initialTab ?? 'biography';
}

export function resolveInitialMemorySectionTab(initialTab?: PersonProfileRouteMemorySection): PersonMemorySectionTabKey {
  return initialTab ?? 'events';
}

export function getRelationshipModeForPerson(personId: string, relationship: RelationshipRecord): PersonRelationshipMode {
  if (relationship.type === 'spouse') {
    return 'spouse-of';
  }

  return relationship.fromPersonId === personId ? 'parent-of' : 'child-of';
}

export function getPathRelationLabel(relation: 'parent' | 'child' | 'spouse') {
  switch (relation) {
    case 'parent':
      return K.relationship.parent;
    case 'child':
      return K.relationship.child;
    default:
      return K.relationship.spouse;
  }
}

export function buildPersonMutationPayload(
  person: PersonRecord,
  overrides: Partial<PersonMutationPayload> = {},
): PersonMutationPayload {
  return {
    firstName: person.firstName,
    middleNames: person.middleNames ?? '',
    lastName: person.lastName,
    maidenName: person.maidenName ?? '',
    birthPlace: person.birthPlace ?? '',
    hometown: person.hometown ?? '',
    birthDate: person.birthDate,
    deathDate: person.deathDate,
    lifeStatus: person.lifeStatus,
    gender: person.gender,
    notes: person.notes,
    lifeEvents: person.lifeEvents,
    preferredPhotoRef: person.preferredPhotoId,
    cropPreferredPhotoRef: '',
    existingPhotos: person.photos,
    removedPhotos: [],
    newPhotoUris: [],
    ...overrides,
  };
}

export function getDescendantIds(rootPersonId: string, relationships: RelationshipRecord[]) {
  const childIdsByParentId = new Map<string, Set<string>>();

  relationships.forEach((relationship) => {
    if (relationship.type !== 'parent-child') {
      return;
    }

    if (!childIdsByParentId.has(relationship.fromPersonId)) {
      childIdsByParentId.set(relationship.fromPersonId, new Set());
    }

    childIdsByParentId.get(relationship.fromPersonId)!.add(relationship.toPersonId);
  });

  const descendantIds = new Set<string>();
  const queue = [...(childIdsByParentId.get(rootPersonId) ?? new Set<string>())];

  while (queue.length > 0) {
    const currentPersonId = queue.shift()!;
    if (descendantIds.has(currentPersonId)) {
      continue;
    }

    descendantIds.add(currentPersonId);
    queue.push(...(childIdsByParentId.get(currentPersonId) ?? new Set<string>()));
  }

  return [...descendantIds];
}

export function getAscendantIds(rootPersonId: string, relationships: RelationshipRecord[]) {
  const parentIdsByChildId = new Map<string, Set<string>>();

  relationships.forEach((relationship) => {
    if (relationship.type !== 'parent-child') {
      return;
    }

    if (!parentIdsByChildId.has(relationship.toPersonId)) {
      parentIdsByChildId.set(relationship.toPersonId, new Set());
    }

    parentIdsByChildId.get(relationship.toPersonId)!.add(relationship.fromPersonId);
  });

  const ascendantIds = new Set<string>();
  const queue = [...(parentIdsByChildId.get(rootPersonId) ?? new Set<string>())];

  while (queue.length > 0) {
    const currentPersonId = queue.shift()!;
    if (ascendantIds.has(currentPersonId)) {
      continue;
    }

    ascendantIds.add(currentPersonId);
    queue.push(...(parentIdsByChildId.get(currentPersonId) ?? new Set<string>()));
  }

  return [...ascendantIds];
}


export const helperDialogCopy: Record<HelperDialogKey, { title: string; message: string }> = {
  tabs: {
    title: K.treeSettings.familyMemberSections,
    message: K.personProfile.profileSummary,
  },
  relationships: {
    title: K.personProfile.relationships,
    message: K.personProfile.relationshipActionsSummary,
  },
  'descendant-tree': {
    title: K.personProfile.descendantTree,
    message: K.personProfile.descendantTreeSummary,
  },
  'ascendant-tree': {
    title: K.lineage.ascendantTree,
    message: K.personProfile.ascendantTreeSummary,
  },
  'memories-gallery': {
    title: K.memories.memoriesAndGallery,
    message: K.personProfile.memorySummary,
  },
};
