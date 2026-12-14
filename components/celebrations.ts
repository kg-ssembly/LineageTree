/**
 * Small celebrations: 10, 25 and 50 people in a tree, the first photo and the
 * first voice memory. Each is shown once per tree on a device. Milestones the
 * tree had already reached the first time we look are recorded quietly, so an
 * existing tree never celebrates old news.
 */

export type MilestoneId = 'people-10' | 'people-25' | 'people-50' | 'first-photo' | 'first-voice';
type Kind = 'people' | 'photo' | 'voice';

export const PEOPLE_MILESTONES = [10, 25, 50] as const;

/** What we know now. null means not known yet (still loading). */
export type MilestoneFacts = { people: number | null; hasPhoto: boolean | null; hasVoice: boolean | null };
export type CelebrationRecord = { seen: MilestoneId[]; known: Kind[] };

export function reachedMilestones(facts: MilestoneFacts): Partial<Record<Kind, MilestoneId[]>> {
  const reached: Partial<Record<Kind, MilestoneId[]>> = {};
  if (facts.people !== null) reached.people = PEOPLE_MILESTONES.filter((count) => (facts.people ?? 0) >= count).map((count) => `people-${count}` as MilestoneId);
  if (facts.hasPhoto !== null) reached.photo = facts.hasPhoto ? ['first-photo'] : [];
  if (facts.hasVoice !== null) reached.voice = facts.hasVoice ? ['first-voice'] : [];
  return reached;
}

/** Which milestones to celebrate now, and the record to save. */
export function celebrationUpdate(facts: MilestoneFacts, stored: CelebrationRecord | null) {
  const seen = new Set(stored?.seen ?? []);
  const known = new Set(stored?.known ?? []);
  const show: MilestoneId[] = [];
  for (const [kind, ids] of Object.entries(reachedMilestones(facts)) as [Kind, MilestoneId[]][]) {
    const firstLook = !known.has(kind);
    known.add(kind);
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (!firstLook) show.push(id);
    }
  }
  const next: CelebrationRecord = { seen: [...seen], known: [...known] };
  const changed = next.seen.length !== (stored?.seen.length ?? 0) || next.known.length !== (stored?.known.length ?? 0);
  // Only the biggest people milestone if several arrive at once (for example after an import).
  const peopleShown = show.filter((id) => id.startsWith('people-'));
  const trimmed = [...show.filter((id) => !id.startsWith('people-')), ...peopleShown.slice(-1)];
  return { show: trimmed, next, changed };
}
