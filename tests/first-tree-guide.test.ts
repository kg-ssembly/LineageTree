import assert from 'node:assert/strict';
import test from 'node:test';
import { guideProgress, guideSteps, nextGuideStep } from '../components/first-tree-guide';

const pc = (from: string, to: string) => ({ type: 'parent-child', fromPersonId: from, toPersonId: to });

test('the guide asks for your parents first, one at a time', () => {
  assert.deepEqual(nextGuideStep('me', []), { key: 'parent:me:0', kind: 'parent', childId: 'me', parentsSoFar: 0 });
  const oneParent = [pc('mum', 'me')];
  assert.deepEqual(guideSteps('me', oneParent).map((step) => step.key), ['parent:me:1', 'grandparent:mum:0']);
  assert.equal(nextGuideStep('me', oneParent)?.key, 'parent:me:1');
});

test('then each parent’s parents, skipping what was skipped', () => {
  const rels = [pc('mum', 'me'), pc('dad', 'me'), pc('gran', 'mum'), { type: 'spouse', fromPersonId: 'mum', toPersonId: 'dad' }];
  assert.deepEqual(guideSteps('me', rels).map((step) => step.key), ['grandparent:mum:1', 'grandparent:dad:0']);
  assert.equal(nextGuideStep('me', rels, ['grandparent:mum:1'])?.childId, 'dad');
  assert.equal(nextGuideStep('me', rels, ['grandparent:mum:1', 'grandparent:dad:0']), null);
  assert.deepEqual(guideProgress('me', rels), { filled: 3, total: 6 });
});

test('a full set of grandparents finishes the guide', () => {
  const rels = [pc('mum', 'me'), pc('dad', 'me'), pc('a', 'mum'), pc('b', 'mum'), pc('c', 'dad'), pc('d', 'dad'), pc('a', 'mum')];
  assert.equal(nextGuideStep('me', rels), null);
  assert.deepEqual(guideProgress('me', rels), { filled: 6, total: 6 });
});
