/**
 * The profile completeness ring: which detail is still missing, in the order the
 * profile asks for them, and how to draw the ring.
 */

export type CompletenessField = 'birthDate' | 'birthPlace' | 'story' | 'photo' | 'parents' | 'family';

/** Same order as getProfileCompletionChecks. */
export const COMPLETENESS_FIELDS: readonly CompletenessField[] = ['birthDate', 'birthPlace', 'story', 'photo', 'parents', 'family'];

export function missingFields(checks: readonly boolean[]): CompletenessField[] {
  return COMPLETENESS_FIELDS.filter((_, index) => !checks[index]);
}

/** The first detail still missing, or null when the profile is complete. */
export function nextMissingField(checks: readonly boolean[]): CompletenessField | null {
  return missingFields(checks)[0] ?? null;
}

/** One segment per detail, spread round the ring clockwise from the top. */
export function ringSegments(checks: readonly boolean[]) {
  const count = COMPLETENESS_FIELDS.length;
  return COMPLETENESS_FIELDS.map((field, index) => ({ field, done: Boolean(checks[index]), angle: (360 / count) * index }));
}
