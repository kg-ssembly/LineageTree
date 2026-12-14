import assert from 'node:assert/strict';
import test from 'node:test';
import { skeletonWidths } from '../components/skeleton-layout';

test('skeleton widths are stable, varied and in range', () => {
  const widths = skeletonWidths(8, 7);
  assert.deepEqual(widths, skeletonWidths(8, 7));
  assert.equal(widths.length, 8);
  assert.ok(widths.every((width) => width >= 45 && width <= 85));
  assert.ok(new Set(widths).size > 1);
  assert.deepEqual(skeletonWidths(0), []);
  assert.deepEqual(skeletonWidths(-3), []);
});
