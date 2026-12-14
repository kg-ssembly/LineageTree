/**
 * The guided first-tree builder on Home: one card at a time, first your parents,
 * then each parent's parents (your grandparents).
 */

type Rel = { type: string; fromPersonId: string; toPersonId: string };

export type GuideStep = {
  /** Stable id, used to remember skipped steps. */
  key: string;
  kind: 'parent' | 'grandparent';
  /** The person who gets a new parent. */
  childId: string;
  /** How many parents that person has so far (0 or 1). */
  parentsSoFar: number;
};

/** Up to two parents per person: you and your two parents give six slots. */
export const GUIDE_SLOT_COUNT = 6;

export function parentIdsOf(personId: string, relationships: readonly Rel[]) {
  return [...new Set(relationships.filter((rel) => rel.type === 'parent-child' && rel.toPersonId === personId).map((rel) => rel.fromPersonId))];
}

/** Every step still open, in order: your parents first, then each parent's parents. */
export function guideSteps(youId: string, relationships: readonly Rel[]): GuideStep[] {
  const steps: GuideStep[] = [];
  const parents = parentIdsOf(youId, relationships);
  if (parents.length < 2) steps.push({ key: `parent:${youId}:${parents.length}`, kind: 'parent', childId: youId, parentsSoFar: parents.length });
  for (const parentId of parents.slice(0, 2)) {
    const grandparents = parentIdsOf(parentId, relationships);
    if (grandparents.length < 2) steps.push({ key: `grandparent:${parentId}:${grandparents.length}`, kind: 'grandparent', childId: parentId, parentsSoFar: grandparents.length });
  }
  return steps;
}

/** The next card to show, leaving out steps the person skipped. */
export function nextGuideStep(youId: string, relationships: readonly Rel[], skipped: readonly string[] = []) {
  return guideSteps(youId, relationships).find((step) => !skipped.includes(step.key)) ?? null;
}

/** How many of the six parent and grandparent places are filled. */
export function guideProgress(youId: string, relationships: readonly Rel[]) {
  const parents = parentIdsOf(youId, relationships).slice(0, 2);
  const grandparents = parents.reduce((count, parentId) => count + Math.min(2, parentIdsOf(parentId, relationships).length), 0);
  return { filled: parents.length + grandparents, total: GUIDE_SLOT_COUNT };
}
