import assert from 'node:assert/strict';
import test from 'node:test';
import { celebrationUpdate } from '../components/celebrations';

test('an existing tree records what it has quietly the first time', () => {
  const first = celebrationUpdate({ people: 30, hasPhoto: true, hasVoice: false }, null);
  assert.deepEqual(first.show, []);
  assert.deepEqual(first.next.seen.sort(), ['first-photo', 'people-10', 'people-25']);
  assert.equal(first.changed, true);
});

test('new milestones are celebrated once', () => {
  const start = celebrationUpdate({ people: 9, hasPhoto: false, hasVoice: false }, null).next;
  const ten = celebrationUpdate({ people: 10, hasPhoto: true, hasVoice: false }, start);
  assert.deepEqual(ten.show, ['first-photo', 'people-10']);
  const again = celebrationUpdate({ people: 11, hasPhoto: true, hasVoice: false }, ten.next);
  assert.deepEqual(again.show, []);
  assert.equal(again.changed, false);
});

test('unknown facts wait; several people milestones at once show only the biggest', () => {
  const start = celebrationUpdate({ people: 3, hasPhoto: null, hasVoice: null }, null).next;
  assert.deepEqual(start.known, ['people']);
  const jump = celebrationUpdate({ people: 60, hasPhoto: true, hasVoice: true }, start);
  // Photo and voice are seen for the first time here, so they are recorded quietly.
  assert.deepEqual(jump.show, ['people-50']);
  const voice = celebrationUpdate({ people: 60, hasPhoto: true, hasVoice: true }, jump.next);
  assert.deepEqual(voice.show, []);
});
