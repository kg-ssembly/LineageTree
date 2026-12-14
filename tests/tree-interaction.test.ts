import test from 'node:test';
import assert from 'node:assert/strict';
import type { RelationshipRecord } from '../components/dto/relationship';
import {
  cameraDuration, connectionFromDrop, describePathSteps, easeInOutCubic, familyRoles, interpolateViewport,
  missingRelativeSlots, momentumStep, shouldGlide,
} from '../components/tree-interaction';

const rel = (type: RelationshipRecord['type'], fromPersonId: string, toPersonId: string) => ({ id: `${fromPersonId}-${toPersonId}`, type, fromPersonId, toPersonId }) as RelationshipRecord;
// gp → p → c, p ♥ s, p → sib? no: gp → u (uncle), p → c2
const family = [rel('parent-child', 'gp', 'p'), rel('parent-child', 'gp', 'u'), rel('spouse', 'p', 's'), rel('parent-child', 'p', 'c'), rel('parent-child', 's', 'c')];

test('camera easing starts and ends where asked and glides through the centre', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(0.5), 0.5);
  const from = { pan: { x: 0, y: 0 }, scale: 1 };
  const to = { pan: { x: -400, y: -200 }, scale: 0.5 };
  assert.deepEqual(interpolateViewport(from, to, 0, 800, 600), from);
  const end = interpolateViewport(from, to, 1, 800, 600);
  assert.ok(Math.abs(end.pan.x - to.pan.x) < 1e-9 && Math.abs(end.pan.y - to.pan.y) < 1e-9 && end.scale === 0.5);
  assert.ok(cameraDuration(from, to, 800) <= 650 && cameraDuration(from, from, 800) >= 260);
});

test('momentum slows down and stops; slow releases do not glide', () => {
  assert.equal(shouldGlide({ x: 0.1, y: 0 }), false);
  assert.equal(shouldGlide({ x: 1, y: 0.2 }), true);
  let velocity = { x: 1.2, y: 0 };
  let travelled = 0;
  let frames = 0;
  for (;;) {
    const step = momentumStep(velocity, 16);
    travelled += step.delta.x;
    velocity = step.velocity;
    frames += 1;
    if (step.done) break;
  }
  assert.ok(frames > 10 && frames < 200, `frames ${frames}`);
  assert.ok(travelled > 100 && travelled < 600, `travelled ${travelled}`);
});

test('path steps name each link from one person to the next', () => {
  assert.deepEqual(describePathSteps(['c', 'p', 'gp', 'u'], family).map((step) => step.kind), ['parent', 'parent', 'child']);
  assert.deepEqual(describePathSteps(['p', 's'], family).map((step) => step.kind), ['partner']);
  assert.deepEqual(describePathSteps(['c', 'x'], family).map((step) => step.kind), ['link']);
});

test('family roles light up parents, partners, children and siblings', () => {
  const roles = familyRoles('p', family);
  assert.equal(roles.get('gp'), 'parent');
  assert.equal(roles.get('s'), 'partner');
  assert.equal(roles.get('c'), 'child');
  assert.equal(roles.get('u'), 'sibling');
  assert.equal(roles.has('p'), false);
});

test('"+" placeholders offer only what is missing', () => {
  assert.deepEqual(missingRelativeSlots('p', family), ['parent', 'child']);
  assert.deepEqual(missingRelativeSlots('c', family), ['partner', 'child']);
  assert.deepEqual(missingRelativeSlots('lonely', family), ['parent', 'partner', 'child']);
});

test('dropping one person on another creates the chosen relationship', () => {
  assert.deepEqual(connectionFromDrop('a', 'b', 'parent'), { type: 'parent-child', fromPersonId: 'b', toPersonId: 'a' });
  assert.deepEqual(connectionFromDrop('a', 'b', 'child'), { type: 'parent-child', fromPersonId: 'a', toPersonId: 'b' });
  assert.deepEqual(connectionFromDrop('a', 'b', 'partner'), { type: 'spouse', fromPersonId: 'a', toPersonId: 'b' });
});
