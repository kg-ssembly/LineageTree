import assert from 'node:assert/strict';
import test from 'node:test';
import { remainingRelativeIds, revealOutcome, revealPlan } from '../components/hidden-relative-ids';

test('missing pagination metadata never invents hidden parents or children', () => {
  assert.deepEqual(remainingRelativeIds([], undefined, new Set()), []);
  assert.deepEqual(remainingRelativeIds([], [], new Set()), []);
});

test('remaining count includes unloaded children, deduplicates shared records and falls as children appear', () => {
  const recorded = ['a', 'b', 'c', 'd'];
  assert.deepEqual(remainingRelativeIds(['c'], recorded, new Set(['a', 'b'])), ['c', 'd']);
  assert.deepEqual(remainingRelativeIds([], recorded, new Set(recorded)), []);
});

test('already visible parents are excluded while loaded hidden parents stay available', () => {
  assert.deepEqual(remainingRelativeIds(['mother'], ['father', 'mother'], new Set(['father'])), ['mother']);
});

test('unavailable relatives stop counting as hidden', () => {
  assert.deepEqual(remainingRelativeIds(['mother'], ['father', 'mother'], new Set(), new Set(['father'])), ['mother']);
});

test('show parents uses loaded parents and fetches only when some are missing', () => {
  assert.deepEqual(revealPlan(['mother', 'father'], new Set(['mother', 'father']), false), { loaded: ['mother', 'father'], fetch: false });
  assert.deepEqual(revealPlan(['mother', 'father'], new Set(['mother']), false), { loaded: ['mother'], fetch: true });
  assert.deepEqual(revealPlan(['mother', 'father'], new Set(['mother']), true), { loaded: ['mother'], fetch: false });
});

test('show parents reveals fetched parents and marks ones that never arrive as unavailable', () => {
  const outcome = revealOutcome('me', ['mother', 'father'], new Set(['mother']), ['father', 'grandmother']);
  assert.deepEqual(outcome.show.sort(), ['father', 'grandmother', 'mother']);
  assert.deepEqual(outcome.unavailable, []);
  // A parent recorded in another tree: listed as a relative, never returned.
  assert.deepEqual(revealOutcome('me', ['mother', 'other-tree-father'], new Set(), ['mother']), { show: ['mother'], unavailable: ['other-tree-father'] });
});

test('show children works the same way, including when none of them can be loaded', () => {
  assert.deepEqual(revealOutcome('me', ['child-a', 'child-b'], new Set(['child-a']), []), { show: ['child-a'], unavailable: ['child-b'] });
  assert.deepEqual(revealOutcome('me', ['gone'], new Set(), []), { show: [], unavailable: ['gone'] });
  assert.deepEqual(revealOutcome('me', ['gone'], new Set(), ['me']), { show: [], unavailable: ['gone'] });
});
