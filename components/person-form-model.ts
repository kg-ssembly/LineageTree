import type { PendingRelationshipDraft, PendingRelationshipMode, PendingRelationshipSubmission, PersonFormSubmission } from './person-form-dialog';
import type { PersonGender, PersonLifeEvent, PersonRecord } from './dto/person';
import { formatPersonDate } from './dto/person';
import type { RelationshipRecord } from './dto/relationship';
import { DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND, DEFAULT_SPOUSE_RELATIONSHIP_STATUS } from './dto/relationship';
import { I18N_KEYS as K } from '../i18n/keys';

export type SubmissionPreviewState = {
  visible: boolean;
  payload: PersonFormSubmission | null;
  warnings: string[];
};

export const genderOptions: Array<{ label: string; value: PersonGender }> = [
  { label: K.common.unspecified, value: 'unspecified' },
  { label: K.common.female, value: 'female' },
  { label: K.common.male, value: 'male' },
  { label: K.common.nonBinary, value: 'non-binary' },
  { label: K.common.other, value: 'other' },
];

export function formatIsoDate(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const todayDate = new Date();
todayDate.setHours(0, 0, 0, 0);

export function parseIsoDate(value: string) {
  if (!value) {
    return undefined;
  }

  const parsedDate = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate;
}

export function formatDateButtonLabel(value: string, t: (key: string, values?: Record<string, string | number>) => string) {
  return value ? formatPersonDate(value) : t(K.common.pickDate);
}

export function formatPersonName(person: PersonRecord) {
  return [person.firstName, person.middleNames ?? '', person.lastName].join(' ').replace(/\s+/g, ' ').trim();
}

export function formatPreviewName(payload: Pick<PersonFormSubmission, 'firstName' | 'middleNames' | 'lastName'>) {
  return [payload.firstName, payload.middleNames, payload.lastName].join(' ').replace(/\s+/g, ' ').trim();
}


export function getPendingRelationshipSectionName(firstNameValue: string, lastNameValue: string) {
  const firstName = firstNameValue.trim();
  if (firstName) {
    return firstName;
  }

  return [firstNameValue, lastNameValue].join(' ').replace(/\s+/g, ' ').trim();
}

export function getAnchorRelationshipSummary(
  relationshipMode: PendingRelationshipMode,
  relatedPersonName: string,
  t: (key: string, values?: Record<string, string | number>) => string,
) {
  return t(
    relationshipMode === 'spouse-of'
      ? K.relationship.createSpouseForName
      : relationshipMode === 'child-of'
        ? K.relationship.createChildForName
        : K.relationship.createParentForName,
    { name: relatedPersonName },
  );
}

export function buildRelationshipPreviewPeople(
  draftPerson: PersonRecord,
  pendingRelationships: PendingRelationshipDraft[],
  relationshipCandidatesById: Map<string, PersonRecord>,
) {
  const people = new Map<string, PersonRecord>();
  people.set(draftPerson.id, draftPerson);

  pendingRelationships.forEach((relationship) => {
    const relatedPerson = relationshipCandidatesById.get(relationship.relatedPersonId);
    if (relatedPerson) {
      people.set(relatedPerson.id, relatedPerson);
    }
  });

  return [...people.values()];
}

export function createValidationPersonRecord(input: {
  id?: string;
  firstName: string;
  middleNames: string;
  lastName: string;
  maidenName: string;
  birthPlace: string;
  birthDate: string;
  deathDate: string;
  lifeStatus?: import('./dto/person').PersonLifeStatus;
  gender: PersonGender;
  notes: string;
  lifeEvents: PersonLifeEvent[];
  person?: PersonRecord | null;
}): PersonRecord {
  return {
    id: input.id ?? '__new-person__',
    treeId: input.person?.treeId ?? '',
    treeMembershipIds: [],
    treeMemberships: [],
    ownerId: input.person?.ownerId ?? '',
    firstName: input.firstName,
    middleNames: input.middleNames,
    lastName: input.lastName,
    maidenName: input.maidenName,
    nicknames: [],
    clanName: '',
    familyBranch: '',
    hometown: '',
    birthPlace: input.birthPlace,
    surnameVariantHints: [],
    canonicalPersonId: '',
    duplicatePersonIds: [],
    birthDate: input.birthDate,
    deathDate: input.deathDate,
    lifeStatus: input.lifeStatus,
    gender: input.gender,
    notes: input.notes,
    lifeEvents: input.lifeEvents,
    photos: [],
    preferredPhotoId: '',
    createdAt: '',
    updatedAt: '',
  };
}

export function createPendingValidationRelationships(
  pendingDrafts: PendingRelationshipDraft[],
  subjectPersonId: string,
): RelationshipRecord[] {
  return pendingDrafts
    .filter((draft) => draft.relatedPersonId)
    .map((draft, index) => ({
      id: `__pending-relationship__-${index}`,
      treeId: '',
      ownerId: '',
      type: draft.mode === 'spouse-of' ? 'spouse' : 'parent-child',
      fromPersonId: draft.mode === 'child-of' ? draft.relatedPersonId : subjectPersonId,
      toPersonId: draft.mode === 'child-of' ? subjectPersonId : draft.relatedPersonId,
      parentChildKind: draft.mode === 'spouse-of' ? undefined : draft.parentChildKind,
      relationshipStatus: draft.mode === 'spouse-of' ? draft.relationshipStatus : undefined,
      createdAt: '',
    }));
}

export function createPendingRelationshipDraftFromSubmission(
  relationship: PendingRelationshipSubmission,
): PendingRelationshipDraft {
  return {
    key: `${Date.now()}-${Math.random()}`,
    mode: relationship.mode,
    relatedPersonId: relationship.relatedPersonId,
    parentChildKind: relationship.parentChildKind ?? DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND,
    relationshipStatus: relationship.relationshipStatus ?? DEFAULT_SPOUSE_RELATIONSHIP_STATUS,
  };
}

export function getPendingRelationshipInitSignature(relationships: PendingRelationshipSubmission[]) {
  return relationships
    .map((relationship) => [
      relationship.mode,
      relationship.relatedPersonId,
      relationship.parentChildKind ?? '',
      relationship.relationshipStatus ?? '',
    ].join(':'))
    .sort()
    .join('|');
}

export function getRelationshipModeForPerson(personId: string, relationship: RelationshipRecord): PendingRelationshipMode {
  if (relationship.type === 'spouse') {
    return 'spouse-of';
  }

  return relationship.fromPersonId === personId ? 'parent-of' : 'child-of';
}
