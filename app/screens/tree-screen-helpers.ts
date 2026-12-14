import type { NewPersonPhotoInput, PersonInput, PersonMutationPayload, PersonRecord } from '../../components/dto/person';
import type { FamilyTree } from '../../components/dto/tree';
import { getUserNameParts, type UserProfile } from '../../components/dto/user';
import type { ParentChildRelationshipKind, RelationshipRecord, SpouseRelationshipStatus } from '../../components/dto/relationship';
import { DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND, DEFAULT_SPOUSE_RELATIONSHIP_STATUS } from '../../components/dto/relationship';
import type { PendingRelationshipSubmission, PersonFormSubmission } from '../../components/person-form-dialog';
import { getRelationshipValidationFeedback } from '../../components/family-tree-validation';
import { treeMatchesSurname } from '../../providers/maiden-tree-search';
export { findMaidenTreeCandidates, normaliseSurnameKey, type MaidenTreeSuggestionCandidate } from '../../providers/maiden-tree-search';

export function findConnectedTreeForSurname(
  person: PersonRecord,
  surname: string,
  selectedTree: FamilyTree | null,
  trees: FamilyTree[],
) {
  if (!selectedTree) {
    return null;
  }

  const membershipIds = new Set(person.treeMembershipIds);
  return trees.find((tree) => (
    tree.id !== selectedTree.id
    && selectedTree.connectedTreeIds.includes(tree.id)
    && membershipIds.has(tree.id)
    && treeMatchesSurname(tree, surname)
  )) ?? null;
}

export function buildSelfPersonInitialValues(
  user?: Pick<UserProfile, 'displayName' | 'email'> | null,
): Partial<PersonMutationPayload> {
  const selfUserNameParts = getUserNameParts(user);

  return {
    firstName: selfUserNameParts.firstName,
    lastName: selfUserNameParts.lastName,
    gender: 'unspecified',
    birthPlace: '',
    hometown: '',
    birthDate: '',
    deathDate: '',
    notes: '',
    lifeEvents: [],
    existingPhotos: [],
    removedPhotos: [],
    newPhotoUris: [],
    preferredPhotoRef: '',
  };
}

type CreatePersonFromFormSubmissionParams = {
  addParentChildRelationship: (
    ownerId: string,
    treeId: string,
    parentId: string,
    childId: string,
    parentChildKind?: ParentChildRelationshipKind,
  ) => Promise<void>;
  addSpouseRelationship: (
    ownerId: string,
    treeId: string,
    personAId: string,
    personBId: string,
    relationshipStatus?: SpouseRelationshipStatus,
  ) => Promise<void>;
  createPerson: (
    ownerId: string,
    treeId: string,
    input: PersonInput,
    newPhotos: NewPersonPhotoInput[],
  ) => Promise<PersonRecord>;
  createPersonWithRelationships: (
    ownerId: string,
    treeId: string,
    input: PersonInput,
    newPhotos: NewPersonPhotoInput[],
    pendingRelationships: PendingRelationshipSubmission[],
    options?: {
      forceImmediateApproval?: boolean;
    },
  ) => Promise<PersonRecord | null>;
  peopleForValidation?: PersonRecord[];
  relationshipsForValidation?: RelationshipRecord[];
  selectedTree: Pick<FamilyTree, 'id'> | null;
  options?: {
    forceImmediateApproval?: boolean;
  };
  userId?: string | null;
};

function buildPendingValidationRelationships(
  pendingRelationships: PendingRelationshipSubmission[],
  subjectPersonId: string,
): RelationshipRecord[] {
  return pendingRelationships
    .filter((relationship) => relationship.relatedPersonId)
    .map((relationship, index) => ({
      id: `__pending-relationship__-${index}`,
      treeId: '',
      ownerId: '',
      type: relationship.mode === 'spouse-of' ? 'spouse' : 'parent-child',
      fromPersonId: relationship.mode === 'child-of' ? relationship.relatedPersonId : subjectPersonId,
      toPersonId: relationship.mode === 'child-of' ? subjectPersonId : relationship.relatedPersonId,
      parentChildKind: relationship.mode === 'spouse-of'
        ? undefined
        : relationship.parentChildKind ?? DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND,
      relationshipStatus: relationship.mode === 'spouse-of'
        ? relationship.relationshipStatus ?? DEFAULT_SPOUSE_RELATIONSHIP_STATUS
        : undefined,
      createdAt: '',
    }));
}

export function getFirstPendingRelationshipValidationError({
  subjectPerson,
  pendingRelationships,
  people,
  relationships,
}: {
  subjectPerson: PersonRecord;
  pendingRelationships: PendingRelationshipSubmission[];
  people: PersonRecord[];
  relationships: RelationshipRecord[];
}) {
  const validationPeople = [
    subjectPerson,
    ...new Map(people.map((person) => [person.id, person])).values(),
  ];
  const pendingValidationRelationships = buildPendingValidationRelationships(
    pendingRelationships,
    subjectPerson.id,
  );
  const allRelationships = [...relationships, ...pendingValidationRelationships];
  const pendingRelationshipIdByCompositeKey = new Map<string, string>();

  pendingValidationRelationships.forEach((relationship) => {
    pendingRelationshipIdByCompositeKey.set(
      `${relationship.type}:${relationship.fromPersonId}:${relationship.toPersonId}`,
      relationship.id,
    );
  });

  for (const relationship of pendingRelationships) {
    if (!relationship.relatedPersonId) {
      continue;
    }

    const relationshipType = relationship.mode === 'spouse-of' ? 'spouse' : 'parent-child';
    const fromPersonId = relationship.mode === 'child-of' ? relationship.relatedPersonId : subjectPerson.id;
    const toPersonId = relationship.mode === 'child-of' ? subjectPerson.id : relationship.relatedPersonId;
    const feedback = getRelationshipValidationFeedback({
      people: validationPeople,
      relationships: allRelationships,
      type: relationshipType,
      fromPersonId,
      toPersonId,
      parentChildKind: relationship.mode === 'spouse-of' ? undefined : relationship.parentChildKind,
      relationshipStatus: relationship.mode === 'spouse-of' ? relationship.relationshipStatus : undefined,
      ignoreRelationshipId: pendingRelationshipIdByCompositeKey.get(
        `${relationshipType}:${fromPersonId}:${toPersonId}`,
      ),
    });

    if (feedback.errors.length > 0) {
      return feedback.errors[0] ?? null;
    }
  }

  return null;
}

export async function createPersonFromFormSubmission(
  {
    addParentChildRelationship,
    addSpouseRelationship,
    createPersonWithRelationships,
    peopleForValidation = [],
    relationshipsForValidation = [],
    selectedTree,
    options,
    userId,
  }: CreatePersonFromFormSubmissionParams,
  payload: PersonFormSubmission,
) {
  if (!userId || !selectedTree) {
    return null;
  }

  if (payload.existingPersonId) {
    const existing = peopleForValidation.find((person) => person.id === payload.existingPersonId);
    if (!existing) throw new Error('This person is no longer available in the selected tree.');
    const remaining = payload.pendingRelationships.filter((connection) => !relationshipsForValidation.some((r) => {
      if (connection.mode === 'spouse-of') return r.type === 'spouse' &&
        [r.fromPersonId, r.toPersonId].includes(existing.id) && [r.fromPersonId, r.toPersonId].includes(connection.relatedPersonId);
      return r.type === 'parent-child' && r.fromPersonId === (connection.mode === 'child-of' ? connection.relatedPersonId : existing.id)
        && r.toPersonId === (connection.mode === 'child-of' ? existing.id : connection.relatedPersonId);
    }));
    const error = getFirstPendingRelationshipValidationError({ subjectPerson: existing, pendingRelationships: remaining, people: peopleForValidation, relationships: relationshipsForValidation });
    if (error) throw new Error(error);
    for (const connection of remaining) {
      if (connection.mode === 'spouse-of') {
        await addSpouseRelationship(userId, selectedTree.id, existing.id, connection.relatedPersonId, connection.relationshipStatus);
      } else {
        await addParentChildRelationship(userId, selectedTree.id,
          connection.mode === 'child-of' ? connection.relatedPersonId : existing.id,
          connection.mode === 'child-of' ? existing.id : connection.relatedPersonId, connection.parentChildKind);
      }
    }
    return existing;
  }

  if (payload.pendingRelationships.length > 0 && peopleForValidation.length > 0) {
    const validationError = getFirstPendingRelationshipValidationError({
      subjectPerson: {
        id: '__new-person__',
        treeId: selectedTree.id,
        treeMembershipIds: [],
        treeMemberships: [],
        ownerId: userId,
        firstName: payload.firstName,
        middleNames: payload.middleNames,
        lastName: payload.lastName,
        maidenName: payload.maidenName,
      birthSurnameStatus: payload.birthSurnameStatus,
        nicknames: [],
        clanName: '',
        familyBranch: '',
        hometown: payload.hometown ?? '',
        birthPlace: payload.birthPlace ?? '',
        surnameVariantHints: [],
        canonicalPersonId: '',
        duplicatePersonIds: [],
        birthDate: payload.birthDate,
        deathDate: payload.deathDate,
        lifeStatus: payload.lifeStatus,
        gender: payload.gender,
        notes: payload.notes,
        lifeEvents: payload.lifeEvents,
        photos: [],
        preferredPhotoId: '',
        createdAt: '',
        updatedAt: '',
      },
      pendingRelationships: payload.pendingRelationships,
      people: peopleForValidation,
      relationships: relationshipsForValidation,
    });

    if (validationError) {
      throw new Error(validationError);
    }
  }

  {
    return createPersonWithRelationships(
      userId,
      selectedTree.id,
      {
        firstName: payload.firstName,
        middleNames: payload.middleNames,
        lastName: payload.lastName,
        maidenName: payload.maidenName,
      birthSurnameStatus: payload.birthSurnameStatus,
        hometown: payload.hometown,
        birthPlace: payload.birthPlace,
        surnameVariantHints: payload.surnameVariantHints,
        birthDate: payload.birthDate,
        deathDate: payload.deathDate,
        lifeStatus: payload.lifeStatus,
        gender: payload.gender,
        notes: payload.notes,
        lifeEvents: payload.lifeEvents,
        preferredPhotoRef: payload.preferredPhotoRef,
        cropPreferredPhotoRef: payload.cropPreferredPhotoRef,
      },
      (payload.newPhotos ?? payload.newPhotoUris.map((uri) => ({ uri }))),
      payload.pendingRelationships,
      options,
    );
  }

}

/** The form submission behind the tree's "+" card: a name and one relationship, nothing else. */
export function quickAddRelativeSubmission(
  mode: PendingRelationshipSubmission['mode'],
  relatedPersonId: string,
  name: { firstName: string; lastName: string },
): PersonFormSubmission {
  return {
    firstName: name.firstName.trim(),
    lastName: name.lastName.trim(),
    birthDate: '',
    deathDate: '',
    gender: 'unspecified',
    notes: '',
    lifeEvents: [],
    existingPhotos: [],
    removedPhotos: [],
    newPhotoUris: [],
    pendingRelationships: [{
      mode,
      relatedPersonId,
      parentChildKind: mode === 'spouse-of' ? undefined : DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND,
      relationshipStatus: mode === 'spouse-of' ? DEFAULT_SPOUSE_RELATIONSHIP_STATUS : undefined,
    }],
  };
}

/** Links two people dragged together on the tree, checked like the relationship dialog. */
export async function connectPeopleOnTree(
  deps: {
    userId?: string;
    selectedTree: FamilyTree | null;
    people: PersonRecord[];
    relationships: RelationshipRecord[];
    addParentChildRelationship: (ownerId: string, treeId: string, parentId: string, childId: string, kind?: ParentChildRelationshipKind) => Promise<void>;
    addSpouseRelationship: (ownerId: string, treeId: string, personAId: string, personBId: string, status?: SpouseRelationshipStatus) => Promise<void>;
  },
  connection: { type: 'parent-child' | 'spouse'; fromPersonId: string; toPersonId: string },
) {
  if (!deps.userId || !deps.selectedTree) return;
  const feedback = getRelationshipValidationFeedback({
    people: deps.people,
    relationships: deps.relationships,
    type: connection.type,
    fromPersonId: connection.fromPersonId,
    toPersonId: connection.toPersonId,
    parentChildKind: connection.type === 'parent-child' ? DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND : undefined,
    relationshipStatus: connection.type === 'spouse' ? DEFAULT_SPOUSE_RELATIONSHIP_STATUS : undefined,
  });
  if (feedback.errors[0]) throw new Error(feedback.errors[0]);
  if (connection.type === 'spouse') {
    await deps.addSpouseRelationship(deps.userId, deps.selectedTree.id, connection.fromPersonId, connection.toPersonId, DEFAULT_SPOUSE_RELATIONSHIP_STATUS);
  } else {
    await deps.addParentChildRelationship(deps.userId, deps.selectedTree.id, connection.fromPersonId, connection.toPersonId, DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND);
  }
}
