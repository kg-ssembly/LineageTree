// Shows changes the moment they are submitted. People and relationships that wait for approval
// are merged into what the screens draw, each marked with its state, so nothing "disappears"
// between Save and the approval. Pure: the tree, members list and profile all use it.
import type { ApprovalRequest } from './dto/approval';
import type { PersonRecord } from './dto/person';
import type { RelationshipRecord } from './dto/relationship';

/**
 * - `pending-add` / `pending-edit` / `pending-remove`: waiting for approval (drawn dashed).
 * - `just-applied`: approved, but the tree has not refreshed yet (drawn solid, briefly).
 */
export type PendingState = 'pending-add' | 'pending-edit' | 'pending-remove' | 'just-applied';

export type PendingInfo = { state: PendingState; requestId: string; requestedByUserId: string; requestedByLabel: string };

export type PendingOverlay = {
  people: PersonRecord[];
  relationships: RelationshipRecord[];
  personStates: Map<string, PendingInfo>;
  relationshipStates: Map<string, PendingInfo>;
};

/** How long an applied change keeps showing before the refreshed tree must carry it. */
export const JUST_APPLIED_WINDOW_MS = 2 * 60_000;

export function buildPendingOverlay(
  people: PersonRecord[],
  relationships: RelationshipRecord[],
  requests: ApprovalRequest[],
  now = Date.now(),
): PendingOverlay {
  const personStates = new Map<string, PendingInfo>();
  const relationshipStates = new Map<string, PendingInfo>();
  const peopleById = new Map(people.map((person) => [person.id, person]));
  const relationshipIds = new Set(relationships.map((relationship) => relationship.id));
  const extraPeople: PersonRecord[] = [];
  const extraRelationships: RelationshipRecord[] = [];

  // Oldest first, so the newest request for a record wins.
  const ordered = [...requests].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  for (const request of ordered) {
    const info = (state: PendingState): PendingInfo => ({ state, requestId: request.id, requestedByUserId: request.requestedByUserId, requestedByLabel: request.requestedByLabel });
    const recentlyApplied = request.status === 'applied'
      && now - Date.parse(request.decidedAt ?? request.updatedAt) < JUST_APPLIED_WINDOW_MS;
    if (request.status !== 'pending' && !recentlyApplied) continue;
    const { payload } = request;

    if (request.operation === 'create-person' && payload.afterPerson) {
      const person = payload.afterPerson;
      // Applied and already refreshed: the tree carries it, nothing to add.
      if (peopleById.has(person.id)) {
        if (request.status === 'pending') personStates.set(person.id, info('pending-add'));
      } else {
        extraPeople.push(person);
        peopleById.set(person.id, person);
        personStates.set(person.id, info(request.status === 'pending' ? 'pending-add' : 'just-applied'));
      }
      for (const relationship of payload.relationships ?? []) {
        if (relationshipIds.has(relationship.id)) continue;
        extraRelationships.push(relationship);
        relationshipIds.add(relationship.id);
        relationshipStates.set(relationship.id, info(request.status === 'pending' ? 'pending-add' : 'just-applied'));
      }
      continue;
    }
    if (request.status !== 'pending') continue; // Edits and removals show once the tree refreshes.
    if (request.operation === 'update-person' && peopleById.has(request.targetId)) {
      personStates.set(request.targetId, info('pending-edit'));
    } else if (request.operation === 'delete-person' && peopleById.has(request.targetId)) {
      personStates.set(request.targetId, info('pending-remove'));
    } else if (request.operation === 'create-relationship' && payload.relationship && !relationshipIds.has(payload.relationship.id)) {
      const relationship = payload.relationship;
      if (!peopleById.has(relationship.fromPersonId) || !peopleById.has(relationship.toPersonId)) continue;
      extraRelationships.push(relationship);
      relationshipIds.add(relationship.id);
      relationshipStates.set(relationship.id, info('pending-add'));
    } else if (request.operation === 'delete-relationship' && relationshipIds.has(request.targetId)) {
      relationshipStates.set(request.targetId, info('pending-remove'));
    } else if (request.operation === 'update-relationship' && relationshipIds.has(request.targetId)) {
      relationshipStates.set(request.targetId, info('pending-edit'));
    }
  }

  return {
    people: extraPeople.length ? [...people, ...extraPeople] : people,
    relationships: extraRelationships.length ? [...relationships, ...extraRelationships] : relationships,
    personStates,
    relationshipStates,
  };
}

/** True for states drawn with a dashed outline. */
export function isAwaitingApproval(state?: PendingState) {
  return state === 'pending-add' || state === 'pending-edit' || state === 'pending-remove';
}
