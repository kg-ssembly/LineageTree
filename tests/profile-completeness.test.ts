import assert from 'node:assert/strict';
import test from 'node:test';
import { missingFields, nextMissingField, ringSegments } from '../components/profile-completeness';

test('the ring points at the first missing detail, in profile order', () => {
  assert.deepEqual(missingFields([true, false, true, false, true, true]), ['birthPlace', 'photo']);
  assert.equal(nextMissingField([true, false, true, false, true, true]), 'birthPlace');
  assert.equal(nextMissingField([false, false, false, false, false, false]), 'birthDate');
  assert.equal(nextMissingField([true, true, true, true, true, true]), null);
  assert.equal(nextMissingField([]), 'birthDate');
});

test('the ring has one segment per detail, clockwise from the top', () => {
  const segments = ringSegments([true, false]);
  assert.equal(segments.length, 6);
  assert.deepEqual(segments.map((segment) => segment.angle), [0, 60, 120, 180, 240, 300]);
  assert.deepEqual(segments.map((segment) => segment.done), [true, false, false, false, false, false]);
  assert.equal(segments[3].field, 'photo');
});
