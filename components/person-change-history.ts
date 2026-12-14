import type { ApprovalOperation, ApprovalRequest, ApprovalRequestStatus } from './dto/approval';
import type { PersonRecord } from './dto/person';

export type PersonChangeHistoryEntry = {
  id: string;
  at: string;
  operation: ApprovalOperation;
  status: ApprovalRequestStatus;
  requestedBy: string;
  decidedBy: string | null;
  /** Person fields that changed in an update, in a stable order. */
  changedFields: PersonHistoryField[];
  /** For relationship changes: the other person in the relationship. */
  otherPersonId: string | null;
};

export const PERSON_HISTORY_FIELDS = [
  'firstName', 'middleNames', 'lastName', 'maidenName', 'nicknames', 'gender', 'birthDate', 'birthPlace',
  'deathDate', 'hometown', 'clanName', 'familyBranch', 'notes', 'lifeEvents', 'photos', 'preferredPhotoId',
] as const;
export type PersonHistoryField = typeof PERSON_HISTORY_FIELDS[number];

function sameValue(left: unknown, right: unknown) {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

export function diffPersonFields(before?: Partial<PersonRecord> | null, after?: Partial<PersonRecord> | null): PersonHistoryField[] {
  if (!before || !after) return [];
  return PERSON_HISTORY_FIELDS.filter((field) => !sameValue(before[field], after[field]));
}

function involvesPerson(request: ApprovalRequest, personId: string) {
  if (request.entityType === 'person') return request.targetId === personId;
  const relationships = [request.payload.relationship, ...(request.payload.relationships ?? [])].filter(Boolean);
  return relationships.some((relationship) => relationship!.fromPersonId === personId || relationship!.toPersonId === personId);
}

function otherPerson(request: ApprovalRequest, personId: string) {
  const relationship = request.payload.relationship ?? request.payload.relationships?.[0];
  if (!relationship) return null;
  return relationship.fromPersonId === personId ? relationship.toPersonId : relationship.fromPersonId;
}

/**
 * The change history of one person, newest first, built from the tree's approval requests:
 * every edit, including immediate and auto-approved ones, is recorded as an approval request.
 */
export function buildPersonChangeHistory(personId: string, requests: ApprovalRequest[]): PersonChangeHistoryEntry[] {
  const byId = new Map<string, ApprovalRequest>();
  requests.forEach((request) => { if (involvesPerson(request, personId)) byId.set(request.id, request); });
  return [...byId.values()]
    .map((request) => ({
      id: request.id,
      at: request.appliedAt || request.decidedAt || request.createdAt,
      operation: request.operation,
      status: request.status,
      requestedBy: request.requestedByLabel,
      decidedBy: request.decidedByLabel ?? null,
      changedFields: request.operation === 'update-person' ? diffPersonFields(request.payload.beforePerson, request.payload.afterPerson) : [],
      otherPersonId: request.entityType === 'relationship' ? otherPerson(request, personId) : null,
    }))
    .sort((left, right) => right.at.localeCompare(left.at) || left.id.localeCompare(right.id));
}
