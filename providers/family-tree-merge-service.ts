import { httpsCallable } from 'firebase/functions';
import type { MergeConflictChoice, MergePreview, MergeReviewDecision } from '../components/dto/merge';
import {
  getTreeBundle,
} from './family-tree-data';
import { functionsApi } from './firebase-provider';
import { assertTreesMergeCompatible } from './tree-merge-eligibility';
import { buildMergePreview } from './merge-intelligence';

export async function getMergePreview(sourceTreeId: string, targetTreeId: string) {
  const [source, target] = await Promise.all([getTreeBundle(sourceTreeId), getTreeBundle(targetTreeId)]);
  assertTreesMergeCompatible(source.tree, target.tree, source.people, target.people);
  return buildMergePreview(source, target);
}

export async function createMergeRequest(
  actorUserId: string,
  sourceTreeId: string,
  targetTreeId: string,
) {
  const result = await httpsCallable<
    { sourceTreeId: string; targetTreeId: string },
    { id: string; preview: MergePreview }
  >(functionsApi, 'createMergeRequestServer')({ sourceTreeId, targetTreeId });
  return result.data;
}

export async function reviewMergeRequest(
  actorUserId: string,
  requestId: string,
  decision: MergeReviewDecision,
  comment = '',
  conflictChoices: MergeConflictChoice[] = [],
  selectedMatchIds?: string[],
) {
  await httpsCallable<
    {
      requestId: string;
      decision: MergeReviewDecision;
      comment?: string;
      conflictChoices?: MergeConflictChoice[];
      selectedMatchIds?: string[];
    },
    { ok: boolean }
  >(functionsApi, 'reviewMergeRequestServer')({
    requestId,
    decision,
    comment,
    conflictChoices,
    selectedMatchIds,
  });
}

export async function undoMergeRequest(actorUserId: string, requestId: string) {
 await httpsCallable(functionsApi, 'unlinkProfilesServer')({requestId});
}
