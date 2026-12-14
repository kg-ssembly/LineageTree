import assert from 'node:assert/strict';
import test from 'node:test';
import { toBoxShadow, withAlpha } from '../constants/shadow-values';

test('colours get the shadow opacity', () => {
  assert.equal(withAlpha('#35432B', 0.12), 'rgba(53, 67, 43, 0.12)');
  assert.equal(withAlpha('#000', 0.2), 'rgba(0, 0, 0, 0.2)');
  assert.equal(withAlpha('#00000080', 1), 'rgba(0, 0, 0, 0.502)');
  assert.equal(withAlpha('rgba(10, 20, 30, 0.5)', 0.5), 'rgba(10, 20, 30, 0.25)');
  assert.equal(withAlpha('transparent', 0.5), 'rgba(0, 0, 0, 0)');
  assert.equal(withAlpha('hotpink', 0.5), 'rgba(0, 0, 0, 0.5)');
});

test('box shadows match the old shadow props', () => {
  assert.equal(toBoxShadow({ color: '#000', opacity: 0.2, radius: 3, y: 1 }), '0px 1px 3px rgba(0, 0, 0, 0.2)');
  assert.equal(toBoxShadow({ opacity: 0, radius: 12 }), 'none');
});
