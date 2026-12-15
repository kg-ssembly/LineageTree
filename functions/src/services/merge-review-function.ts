import { HttpsError } from 'firebase-functions/v2/https';
import type { Firestore } from 'firebase-admin/firestore';
import type { MergeApproval, MergeConflictChoice, MergeRequestRecord, MergeReviewDecision } from '../../../components/dto/merge';
import { buildMergeReviewUpdate, validateSelectedMergeMatches } from '../../../providers/family-tree-merge-review-workflow';
import { assertTreesMergeCompatible } from '../../../providers/tree-merge-eligibility';
import { buildMergePreview, markLinkedMatches, type ActivePersonLink } from '../../../providers/merge-intelligence';
import {
  MERGE_HISTORY_COLLECTION,
  MERGE_REQUESTS_COLLECTION,
  PEOPLE_COLLECTION,
  TREES_COLLECTION,
  getPeopleByTreeId,
  getTreeBundle,
  getTreeById,
  mapMergeRequestData,
  nowIso,
} from '../shared/admin-family-tree-utils';

function getMergeSelectedMatches(request: MergeRequestRecord) {
  const selectedMatchIds = new Set(request.selectedMatchIds);
  return request.preview.matches.filter((match) => selectedMatchIds.has(match.id));
}

function buildMergeApprovalLabel(tree: { collaborators: Array<{ userId: string; displayName: string; email: string }> }, userId: string) {
  const collaborator = tree.collaborators.find((entry) => entry.userId === userId);
  return collaborator?.displayName || collaborator?.email || 'An editor';
}

function canApproveMergeForTree(tree: { editorIds: string[] }, userId: string) {
  return tree.editorIds.includes(userId);
}

export class MergeReviewFunction {
  constructor(private readonly db: Firestore) {}

  async create(actorUserId: string, sourceTreeId: string, targetTreeId: string) {
    const [source, target] = await Promise.all([
      getTreeBundle(this.db, sourceTreeId),
      getTreeBundle(this.db, targetTreeId),
    ]);
    if (!canApproveMergeForTree(source.tree, actorUserId) || !canApproveMergeForTree(target.tree, actorUserId)) {
      throw new HttpsError('permission-denied', 'You need editor access to both trees before starting a merge.');
    }
    this.validateTreeEligibility(source.tree, target.tree, source.people, target.people);
    const built = buildMergePreview(source, target);
    const linked = await this.activeLinksForTrees([sourceTreeId, targetTreeId]);
    const preview = { ...built, matches: markLinkedMatches(built.matches, linked) };
    if (preview.matches.length === 0) {
      throw new HttpsError('failed-precondition', 'No likely person matches were found between these trees yet.');
    }
    const sourceIds = new Set<string>();
    const targetIds = new Set<string>();
    const selectedMatchIds = preview.matches.filter((match) => {
      if (match.linkedElsewhere || match.confidenceScore < 65 || sourceIds.has(match.sourcePersonId) || targetIds.has(match.targetPersonId)) return false;
      sourceIds.add(match.sourcePersonId);
      targetIds.add(match.targetPersonId);
      return true;
    }).map((match) => match.id);
    const ref = this.db.collection(MERGE_REQUESTS_COLLECTION).doc();
    const timestamp = nowIso();
    await ref.set({
      sourceTreeId, targetTreeId, involvedTreeIds: [sourceTreeId, targetTreeId],
      suggestedByUserId: actorUserId,
      suggestedByLabel: buildMergeApprovalLabel(source.tree, actorUserId),
      status: 'pending', preview, selectedMatchIds,
      approvals: [], reviewerComments: [], conflictChoices: [],
      createdAt: timestamp, updatedAt: timestamp,
    });
    return { id: ref.id, preview };
  }

  /** People of these trees who already have an active link, with the tree they are linked to. */
  private async activeLinksForTrees(treeIds: string[]) {
    const linked = new Map<string, ActivePersonLink>();
    const snapshots = await Promise.all(treeIds.flatMap(treeId => (['sourceTreeId', 'targetTreeId'] as const).map(field =>
      this.db.collection('personLinks').where(field, '==', treeId).where('active', '==', true).get())));
    const otherTreeIds = new Set<string>();
    const entries: Array<{ personId: string; treeId: string }> = [];
    for (const doc of snapshots.flatMap(snapshot => snapshot.docs)) {
      const link = doc.data();
      entries.push({ personId: link.sourcePersonId, treeId: link.targetTreeId }, { personId: link.targetPersonId, treeId: link.sourceTreeId });
      otherTreeIds.add(link.sourceTreeId); otherTreeIds.add(link.targetTreeId);
    }
    const names = new Map<string, string>();
    await Promise.all([...otherTreeIds].map(async id => {
      const tree = await this.db.collection(TREES_COLLECTION).doc(id).get();
      names.set(id, String(tree.data()?.name ?? 'another tree'));
    }));
    for (const entry of entries) {
      if (entry.personId && !linked.has(entry.personId)) linked.set(entry.personId, { ...entry, treeName: names.get(entry.treeId) ?? 'another tree' });
    }
    return linked;
  }

  private validateTreeEligibility(
    source: Parameters<typeof assertTreesMergeCompatible>[0],
    target: Parameters<typeof assertTreesMergeCompatible>[1],
    sourcePeople: { lastName: string }[],
    targetPeople: { lastName: string }[],
  ) {
    try {
      assertTreesMergeCompatible(source, target, sourcePeople, targetPeople);
    } catch (error) {
      throw new HttpsError('failed-precondition', (error as Error).message);
    }
  }

  async review(actorUserId: string, input: {
    requestId: string;
    decision: MergeReviewDecision;
    comment?: string;
    conflictChoices?: MergeConflictChoice[];
    selectedMatchIds?: string[];
  }) {
    const requestRef = this.db.collection(MERGE_REQUESTS_COLLECTION).doc(input.requestId);
    const requestSnapshot = await requestRef.get();
    if (!requestSnapshot.exists) {
      throw new HttpsError('not-found', 'That merge request no longer exists.');
    }

    const request = mapMergeRequestData(requestSnapshot.id, requestSnapshot.data() ?? {});
    if (request.status !== 'pending' && request.status !== 'changes-requested') {
      throw new HttpsError('failed-precondition', 'Only pending merge requests can be reviewed.');
    }

    const [sourceTree, targetTree] = await Promise.all([
      getTreeById(this.db, request.sourceTreeId),
      getTreeById(this.db, request.targetTreeId),
    ]);
    const approvableTrees = [sourceTree, targetTree].filter((tree) => canApproveMergeForTree(tree, actorUserId));
    if (approvableTrees.length === 0) {
      throw new HttpsError('permission-denied', 'Only an editor from an affected tree can review this merge.');
    }

    if (input.decision === 'approve') {
      const [sourcePeople, targetPeople] = await Promise.all([
        getPeopleByTreeId(this.db, sourceTree.id),
        getPeopleByTreeId(this.db, targetTree.id),
      ]);
      this.validateTreeEligibility(sourceTree, targetTree, sourcePeople, targetPeople);
    }

    const nextApprovals = input.decision === 'approve'
      ? approvableTrees.map<MergeApproval>((tree) => ({
        treeId: tree.id,
        editorUserId: actorUserId,
        editorLabel: buildMergeApprovalLabel(tree, actorUserId),
        decision: input.decision,
        comment: input.comment ?? '',
        decidedAt: nowIso(),
      }))
      : [{
        treeId: approvableTrees[0].id,
        editorUserId: actorUserId,
        editorLabel: buildMergeApprovalLabel(approvableTrees[0], actorUserId),
        decision: input.decision,
        comment: input.comment ?? '',
        decidedAt: nowIso(),
      } satisfies MergeApproval];

    const transactionResult = await this.db.runTransaction(async (transaction) => {
      const latestSnapshot = await transaction.get(requestRef);
      if (!latestSnapshot.exists) {
        throw new HttpsError('not-found', 'That merge request no longer exists.');
      }

      const latestRequest = mapMergeRequestData(latestSnapshot.id, latestSnapshot.data() ?? {});
      if (latestRequest.status !== 'pending' && latestRequest.status !== 'changes-requested') {
        throw new HttpsError('failed-precondition', 'Only pending merge requests can be reviewed.');
      }

      let update: ReturnType<typeof buildMergeReviewUpdate>;
      try {
        update = buildMergeReviewUpdate({
          currentRequest: latestRequest,
          decision: input.decision,
          nextApprovals,
          comment: input.comment ?? '',
          conflictChoices: input.conflictChoices,
          selectedMatchIds: input.selectedMatchIds,
          sourceTreeId: sourceTree.id,
          targetTreeId: targetTree.id,
        });
      } catch (error) {
        throw new HttpsError('failed-precondition', error instanceof Error ? error.message : 'Unable to review these matches.');
      }

      transaction.update(requestRef, {
        approvals: update.approvals,
        reviewerComments: update.reviewerComments,
        conflictChoices: update.conflictChoices,
        selectedMatchIds: update.selectedMatchIds,
        status: update.status,
        updatedAt: nowIso(),
      });

      return update;
    });

    if (transactionResult.shouldApply) {
      try {
        await this.applyMergeRequest(input.requestId, {
          ...request,
          approvals: transactionResult.approvals,
          reviewerComments: transactionResult.reviewerComments,
          conflictChoices: transactionResult.conflictChoices,
          selectedMatchIds: transactionResult.selectedMatchIds,
          status: transactionResult.status,
        });
      } catch (error) {
        // Approval is recorded before linking. If linking fails (a matched profile moved or was
        // removed), the request must not stay "approved": that status can no longer be reviewed,
        // so editors could neither fix nor retry it. Send it back for another look instead.
        await this.reopenAfterFailedApply(requestRef, error);
        throw error;
      }
    }

    return { ok: true };
  }

  private async reopenAfterFailedApply(requestRef: FirebaseFirestore.DocumentReference, error: unknown) {
    const reason = error instanceof Error && error.message ? error.message : 'The matches could not be linked.';
    await this.db.runTransaction(async tx => {
      const snapshot = await tx.get(requestRef);
      const current = mapMergeRequestData(snapshot.id, snapshot.data() ?? {});
      if (current.status !== 'approved') return;
      const timestamp = nowIso();
      tx.update(requestRef, {
        status: 'changes-requested',
        approvals: [],
        reviewerComments: [...current.reviewerComments, `Lineage Tree: ${reason} Review the matches again.`],
        updatedAt: timestamp,
      });
    });
  }

  private async applyMergeRequest(mergeRequestId: string, _request: MergeRequestRecord) {
    await this.db.runTransaction(async tx => {
      const ref = this.db.collection(MERGE_REQUESTS_COLLECTION).doc(mergeRequestId);
      const snapshot = await tx.get(ref);
      const request = mapMergeRequestData(snapshot.id, snapshot.data() ?? {});
      if (request.status === 'applied') return;
      if (request.status !== 'approved') throw new HttpsError('failed-precondition', 'Only reviewed matches can be linked.');
      validateSelectedMergeMatches(request);
      const trees = await Promise.all([request.sourceTreeId, request.targetTreeId].map(id => tx.get(this.db.collection(TREES_COLLECTION).doc(id))));
      for (const tree of trees) {
        const approval = request.approvals.find(a => a.treeId === tree.id && a.decision === 'approve');
        if (!tree.exists || tree.data()?.deleting || !approval || !tree.data()?.editorIds?.includes(approval.editorUserId)) throw new HttpsError('permission-denied', 'Both trees need approval from a current editor.');
      }
      const matches = getMergeSelectedMatches(request);
      const people = await Promise.all(matches.flatMap(m => [m.sourcePersonId, m.targetPersonId]).map(id => tx.get(this.db.collection(PEOPLE_COLLECTION).doc(id))));
      // A person can be linked to only one other tree at a time (until unlinked).
      const existingLinks = await Promise.all(matches.flatMap(m => [m.sourcePersonId, m.targetPersonId]).flatMap(id =>
        (['sourcePersonId', 'targetPersonId'] as const).map(field => tx.get(this.db.collection('personLinks').where(field, '==', id).where('active', '==', true)))));
      if (existingLinks.some(snapshot => !snapshot.empty)) {
        throw new HttpsError('failed-precondition', 'A matched family member is already linked to another tree. Unlink them there first.');
      }
      const timestamp = nowIso();
      matches.forEach((match, index) => {
        const source = people[index * 2], target = people[index * 2 + 1];
        if (!source.exists || !target.exists || source.data()?.treeId !== request.sourceTreeId || target.data()?.treeId !== request.targetTreeId) throw new HttpsError('failed-precondition', 'A matched profile moved or was removed. Refresh the review.');
        tx.set(this.db.collection('personLinks').doc(mergeRequestId + '-' + index), {
          sourceTreeId: request.sourceTreeId, targetTreeId: request.targetTreeId,
          sourcePersonId: source.id, targetPersonId: target.id, mergeRequestId,
          approvals: request.approvals, active: true, createdAt: timestamp, updatedAt: timestamp,
        });
      });
      tx.update(ref, { status: 'applied', mode: 'linked-profiles', appliedAt: timestamp, updatedAt: timestamp });
      tx.set(this.db.collection(MERGE_HISTORY_COLLECTION).doc(mergeRequestId), {
        mergeRequestId, involvedTreeIds: request.involvedTreeIds, sourceTreeId: request.sourceTreeId, targetTreeId: request.targetTreeId,
        summary: matches.length + ' profiles linked. Each tree keeps its own records.', status: 'applied',
        changedPersonIds: [], approvals: request.approvals, createdAt: timestamp, updatedAt: timestamp,
      });
    });
  }
}
