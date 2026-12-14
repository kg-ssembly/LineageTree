import { createHash } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Firestore, WriteBatch } from 'firebase-admin/firestore';
import { parseGedcom, type GedcomImport } from '../../../components/gedcom';
import { DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND, DEFAULT_SPOUSE_RELATIONSHIP_STATUS } from '../../../components/dto/relationship';
import type { FamilyTree } from '../../../components/dto/tree';
import { determineEligibleApproverIds } from '../../../providers/approval-eligibility';
import { APPROVAL_REQUESTS_COLLECTION, PEOPLE_COLLECTION, RELATIONSHIPS_COLLECTION, TREES_COLLECTION, mapPersonData, mapTreeData } from '../shared/admin-family-tree-utils';
import { consumeLimit } from './request-limits';

export const GEDCOM_MAX_BYTES = 3_000_000;
/** Server-only record of finished imports (no client access in firestore.rules). */
export const GEDCOM_IMPORTS_COLLECTION = 'gedcomImports';
const BATCH_LIMIT = 450;

export type GedcomImportInput = { treeId: string; gedcom: string; operationId: string };
export type GedcomImportResult = { status: 'applied'; peopleAdded: number; relationshipsAdded: number; warnings: string[] };

/**
 * An import adds many people at once, so it follows the tree's approval policy as a whole:
 * it is applied only when this editor's changes need nobody else's approval
 * (approval window of 0 hours, or no other owner or editor). Otherwise it is refused and
 * the person is told why, instead of flooding approvers with hundreds of requests.
 */
export function importNeedsApproval(tree: FamilyTree, actor: string) {
  if (tree.approvalWindowHours === 0) return false;
  return determineEligibleApproverIds(tree, actor, {}, []).eligibleApproverIds.length > 0;
}

export function validateGedcomImportInput(input: unknown): GedcomImportInput {
  const value = input as Partial<GedcomImportInput> | null;
  if (!value || typeof value.treeId !== 'string' || !/^[\w-]{1,128}$/.test(value.treeId)
    || typeof value.gedcom !== 'string' || typeof value.operationId !== 'string' || !/^[\w-]{1,128}$/.test(value.operationId)) {
    throw new HttpsError('invalid-argument', 'Choose a GEDCOM file to import.');
  }
  if (Buffer.byteLength(value.gedcom) > GEDCOM_MAX_BYTES) throw new HttpsError('invalid-argument', 'This GEDCOM file is too large (3 MB at most).');
  if (!/^\uFEFF?\s*0\s+HEAD\b/.test(value.gedcom)) throw new HttpsError('invalid-argument', 'This is not a GEDCOM file.');
  return { treeId: value.treeId, gedcom: value.gedcom, operationId: value.operationId };
}

export class GedcomImportFunction {
  constructor(private readonly db: Firestore) {}

  async import(actor: string, rawInput: unknown): Promise<GedcomImportResult> {
    const input = validateGedcomImportInput(rawInput);
    await consumeLimit(this.db, 'gedcom-import', actor, 3, 10 * 60_000);

    const treeRef = this.db.collection(TREES_COLLECTION).doc(input.treeId);
    const treeSnapshot = await treeRef.get();
    if (!treeSnapshot.exists || !treeSnapshot.data()?.editorIds?.includes(actor) || treeSnapshot.data()?.deleting) {
      throw new HttpsError('permission-denied', 'Only editors can import into this tree.');
    }
    const tree = mapTreeData(treeSnapshot.id, treeSnapshot.data()!);
    if (importNeedsApproval(tree, actor)) {
      throw new HttpsError('failed-precondition', 'Changes to this tree need approval, so a whole-file import is not allowed. Ask an owner to set approvals to immediate first, or add people one by one.');
    }

    let parsed: GedcomImport;
    try {
      parsed = parseGedcom(input.gedcom);
    } catch (error) {
      throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'This GEDCOM file could not be read.');
    }
    if (parsed.people.length === 0) throw new HttpsError('invalid-argument', 'This GEDCOM file has no people in it.');

    // Document ids are derived from the operation id, so a retry after a partial failure
    // overwrites the same records instead of duplicating people. The marker is written last.
    const importKey = createHash('sha256').update(`${actor}:${input.treeId}:${input.operationId}`).digest('hex').slice(0, 24);
    const markerRef = this.db.collection(GEDCOM_IMPORTS_COLLECTION).doc(importKey);
    if ((await markerRef.get()).exists) throw new HttpsError('already-exists', 'This file has already been imported.');

    const timestamp = new Date().toISOString();
    const actorLabel = tree.collaborators.find((collaborator) => collaborator.userId === actor)?.displayName ?? 'A collaborator';
    const idByRef = new Map(parsed.people.map((person, index) => [person.ref, `gedcom-${importKey}-${index + 1}`]));

    const writes: Array<(batch: WriteBatch) => void> = [];
    for (const imported of parsed.people) {
      const id = idByRef.get(imported.ref)!;
      const person = mapPersonData(id, {
        treeId: tree.id,
        ownerId: actor,
        treeMembershipIds: [tree.id],
        treeMemberships: [{ treeId: tree.id, role: 'subject', joinedAt: timestamp, addedByUserId: actor, source: 'import' }],
        firstName: imported.firstName,
        middleNames: imported.middleNames,
        lastName: imported.lastName,
        maidenName: imported.maidenName,
        birthSurnameStatus: imported.maidenName ? 'different' : 'unknown',
        nicknames: imported.nicknames,
        gender: imported.gender,
        birthDate: imported.birthDate,
        birthPlace: imported.birthPlace,
        deathDate: imported.deathDate,
        lifeStatus: imported.deceased || imported.deathDate ? 'deceased' : 'unknown',
        hometown: imported.hometown,
        notes: imported.notes,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      writes.push((batch) => batch.set(this.db.collection(PEOPLE_COLLECTION).doc(id), person));
      // Recorded like any immediate change, so the person's change history shows the import.
      writes.push((batch) => batch.set(this.db.collection(APPROVAL_REQUESTS_COLLECTION).doc(`gedcom-${importKey}-p${id.split('-').pop()}`), {
        treeId: tree.id, entityType: 'person', operation: 'create-person', targetId: id,
        title: 'create person', description: 'Imported from a GEDCOM file.',
        status: 'applied', decisionMode: 'immediate', requestedByUserId: actor, requestedByLabel: actorLabel,
        eligibleApproverIds: [], payload: { afterPerson: person }, expiresAtMillis: Date.now(), expiresAt: timestamp,
        createdAt: timestamp, updatedAt: timestamp, appliedAt: timestamp,
      }));
    }
    parsed.relationships.forEach((relationship, index) => {
      const id = `gedcom-${importKey}-r${index + 1}`;
      const data = relationship.type === 'spouse'
        ? { type: 'spouse', fromPersonId: idByRef.get(relationship.leftRef), toPersonId: idByRef.get(relationship.rightRef), relationshipStatus: DEFAULT_SPOUSE_RELATIONSHIP_STATUS }
        : { type: 'parent-child', fromPersonId: idByRef.get(relationship.parentRef), toPersonId: idByRef.get(relationship.childRef), parentChildKind: DEFAULT_PARENT_CHILD_RELATIONSHIP_KIND };
      if (!data.fromPersonId || !data.toPersonId) return;
      writes.push((batch) => batch.set(this.db.collection(RELATIONSHIPS_COLLECTION).doc(id), { ...data, treeId: tree.id, ownerId: actor, createdAt: timestamp }));
    });
    writes.push((batch) => batch.set(markerRef, {
      treeId: tree.id, importedByUserId: actor, peopleAdded: parsed.people.length,
      relationshipsAdded: parsed.relationships.length, createdAt: timestamp,
    }));
    writes.push((batch) => batch.update(treeRef, { updatedAt: timestamp }));

    for (let start = 0; start < writes.length; start += BATCH_LIMIT) {
      const batch = this.db.batch();
      writes.slice(start, start + BATCH_LIMIT).forEach((write) => write(batch));
      await batch.commit();
    }

    return {
      status: 'applied',
      peopleAdded: parsed.people.length,
      relationshipsAdded: parsed.relationships.length,
      warnings: parsed.warnings.slice(0, 20),
    };
  }
}
