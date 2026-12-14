// Pure helpers behind the tree's interactive touches: camera moves, momentum, the step-by-step
// relationship path, family highlighting and the "+" placeholders. Tested without a renderer.
import type { RelationshipRecord } from './dto/relationship';

export type Viewport = { pan: { x: number; y: number }; scale: number };

/** Smooth start and stop. */
export function easeInOutCubic(t: number) {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - (-2 * clamped + 2) ** 3 / 2;
}

/**
 * The camera between two viewports at progress t (0..1). It interpolates the point at the
 * centre of the screen and the zoom, so the view glides instead of swinging around a corner.
 */
export function interpolateViewport(from: Viewport, to: Viewport, t: number, viewportWidth: number, viewportHeight: number): Viewport {
  const eased = easeInOutCubic(t);
  const centre = (viewport: Viewport) => ({ x: viewportWidth / 2 / viewport.scale - viewport.pan.x, y: viewportHeight / 2 / viewport.scale - viewport.pan.y });
  const a = centre(from);
  const b = centre(to);
  const scale = from.scale + (to.scale - from.scale) * eased;
  const cx = a.x + (b.x - a.x) * eased;
  const cy = a.y + (b.y - a.y) * eased;
  return { scale, pan: { x: viewportWidth / 2 / scale - cx, y: viewportHeight / 2 / scale - cy } };
}

/** Camera move length: short hops are quick, long trips take a little longer (ms). */
export function cameraDuration(from: Viewport, to: Viewport, viewportWidth: number) {
  const distance = Math.hypot((to.pan.x - from.pan.x) * to.scale, (to.pan.y - from.pan.y) * to.scale);
  const zoomChange = Math.abs(Math.log(to.scale / from.scale));
  return Math.round(Math.min(650, 260 + (distance / Math.max(1, viewportWidth)) * 220 + zoomChange * 160));
}

export const MOMENTUM_MIN_SPEED = 0.25; // screen px per ms
const MOMENTUM_FRICTION = 0.94; // speed kept per 16 ms

/** One momentum step: the distance to move (screen px) and the slower velocity that follows. */
export function momentumStep(velocity: { x: number; y: number }, elapsedMs: number) {
  const decay = MOMENTUM_FRICTION ** (elapsedMs / 16);
  const next = { x: velocity.x * decay, y: velocity.y * decay };
  return {
    delta: { x: velocity.x * elapsedMs, y: velocity.y * elapsedMs },
    velocity: next,
    done: Math.hypot(next.x, next.y) < 0.02,
  };
}

/** A flick fast enough to keep the canvas gliding after the finger lifts. */
export function shouldGlide(velocity: { x: number; y: number }) {
  return Math.hypot(velocity.x, velocity.y) >= MOMENTUM_MIN_SPEED;
}

export type PathStepKind = 'parent' | 'child' | 'partner' | 'link';

/** The link between each pair of neighbours on a relationship path, read left to right:
 *  "parent" means the next person is the parent of the previous one. */
export function describePathSteps(pathIds: string[], relationships: RelationshipRecord[]) {
  const steps: Array<{ fromId: string; toId: string; kind: PathStepKind }> = [];
  for (let index = 1; index < pathIds.length; index += 1) {
    const fromId = pathIds[index - 1];
    const toId = pathIds[index];
    const link = relationships.find((relationship) => (
      (relationship.fromPersonId === fromId && relationship.toPersonId === toId)
      || (relationship.fromPersonId === toId && relationship.toPersonId === fromId)
    ));
    const kind: PathStepKind = !link ? 'link'
      : link.type === 'spouse' ? 'partner'
      : link.fromPersonId === toId ? 'parent' : 'child';
    steps.push({ fromId, toId, kind });
  }
  return steps;
}

export type FamilyRole = 'parent' | 'partner' | 'child' | 'sibling';

/** Close family of one person, for lighting them up while everyone else dims. */
export function familyRoles(personId: string, relationships: RelationshipRecord[]) {
  const roles = new Map<string, FamilyRole>();
  const parents = new Set<string>();
  for (const relationship of relationships) {
    if (relationship.type === 'spouse') {
      if (relationship.fromPersonId === personId) roles.set(relationship.toPersonId, 'partner');
      else if (relationship.toPersonId === personId) roles.set(relationship.fromPersonId, 'partner');
    } else if (relationship.toPersonId === personId) {
      roles.set(relationship.fromPersonId, 'parent');
      parents.add(relationship.fromPersonId);
    } else if (relationship.fromPersonId === personId) {
      roles.set(relationship.toPersonId, 'child');
    }
  }
  for (const relationship of relationships) {
    if (relationship.type === 'parent-child' && parents.has(relationship.fromPersonId) && relationship.toPersonId !== personId && !roles.has(relationship.toPersonId)) {
      roles.set(relationship.toPersonId, 'sibling');
    }
  }
  return roles;
}

export type RelativeSlot = 'parent' | 'partner' | 'child';

/** The "+" placeholders worth offering: a parent while fewer than two are recorded,
 *  a partner when none is, and always another child. */
export function missingRelativeSlots(personId: string, relationships: RelationshipRecord[]): RelativeSlot[] {
  const roles = familyRoles(personId, relationships);
  const values = [...roles.values()];
  const slots: RelativeSlot[] = [];
  if (values.filter((role) => role === 'parent').length < 2) slots.push('parent');
  if (!values.includes('partner')) slots.push('partner');
  slots.push('child');
  return slots;
}

/** Which relationship a drag from one person onto another should create, given the menu choice
 *  ("the person I dropped on is my …"). */
export function connectionFromDrop(draggedId: string, targetId: string, choice: 'parent' | 'child' | 'partner') {
  if (choice === 'partner') return { type: 'spouse' as const, fromPersonId: draggedId, toPersonId: targetId };
  return choice === 'parent'
    ? { type: 'parent-child' as const, fromPersonId: targetId, toPersonId: draggedId }
    : { type: 'parent-child' as const, fromPersonId: draggedId, toPersonId: targetId };
}
