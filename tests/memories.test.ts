import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonRecord } from '../components/dto/person';
import {
  cleanComment, nextPromptIndex, normaliseTaggedIds, reactionNotifications, reelItems, reelSlideDuration, summariseReactions,
  swipeDirection, taggedPhotosFor, toggleTag, type MemoryReaction,
} from '../components/memories';

const photo = (id: string, createdAt: string, taggedPersonIds?: string[]) => ({ id, url: `${id}.jpg`, path: id, createdAt, ...(taggedPersonIds ? { taggedPersonIds } : {}) });
const person = (id: string, photos: ReturnType<typeof photo>[] = [], voiceNotes: PersonRecord['voiceNotes'] = []) =>
  ({ id, firstName: id, lastName: '', photos, voiceNotes, lifeEvents: [] }) as unknown as PersonRecord;
const reaction = (id: string, kind: MemoryReaction['kind'], userId: string, createdAt: string, memoryId = 'p1'): MemoryReaction =>
  ({ id, kind, userId, createdAt, memoryId, memoryKind: 'photo', treeId: 't', personId: 'gran', text: kind === 'comment' ? id : '', userLabel: userId });

test('tags keep valid ids once and never tag the photo owner', () => {
  assert.deepEqual(normaliseTaggedIds(['a', 'a', 'owner', 'b/c', 3, 'c'], 'owner'), ['a', 'c']);
  assert.deepEqual(normaliseTaggedIds('a'), []);
  const tagged = toggleTag(photo('p', '2020'), 'mum', 'owner');
  assert.deepEqual(tagged.taggedPersonIds, ['mum']);
  assert.deepEqual(toggleTag(tagged, 'mum', 'owner').taggedPersonIds, []);
});

test('a tagged photo shows on the tagged person, and the reel mixes photos and voice in time order', () => {
  const gran = person('gran', [photo('g1', '2021-01-01', ['mum'])], []);
  const mum = person('mum', [photo('m1', '2022-01-01')], [{ id: 'v1', url: 'v', path: 'v', title: 'Song', durationMs: 9000, recordedByUserId: 'u', createdAt: '2020-06-01' }]);
  assert.deepEqual(taggedPhotosFor('mum', [gran, mum]).map(({ owner, photo: p }) => `${owner.id}:${p.id}`), ['gran:g1']);
  assert.deepEqual(taggedPhotosFor('gran', [gran, mum]), []);
  const reel = reelItems(mum, [gran, mum]);
  assert.deepEqual(reel.map(item => item.key), ['voice:mum:v1', 'photo:gran:g1', 'photo:mum:m1']);
  assert.equal(reelSlideDuration(reel[0]), 9800);
  assert.equal(reelSlideDuration(reel[1]), 5000);
});

test('reactions summarise per memory and notify only about other people', () => {
  const reactions = [
    reaction('h1', 'heart', 'me', '2026-01-01'), reaction('h2', 'heart', 'sis', '2026-01-02'),
    reaction('c2', 'comment', 'sis', '2026-01-04'), reaction('c1', 'comment', 'me', '2026-01-03'),
    reaction('h3', 'heart', 'sis', '2026-01-05', 'other'),
  ];
  const summary = summariseReactions(reactions, 'photo', 'p1', 'me');
  assert.equal(summary.hearts, 2);
  assert.equal(summary.heartedByMe, true);
  assert.deepEqual(summary.comments.map(c => c.id), ['c1', 'c2']);
  assert.equal(summariseReactions(reactions, 'voice', 'p1', 'me').hearts, 0);
  assert.deepEqual(reactionNotifications(reactions, 'me', '2026-01-02').map(r => r.id), ['h3', 'c2', 'h2']);
  assert.equal(cleanComment('  hi \n\n\n\nthere  '), 'hi\n\nthere');
  assert.equal(cleanComment('x'.repeat(400)).length, 280);
});

test('prompts wrap both ways and swipes need distance or speed, mostly sideways', () => {
  assert.equal(nextPromptIndex(0, 3, -1), 2);
  assert.equal(nextPromptIndex(2, 3, 1), 0);
  assert.equal(nextPromptIndex(0, 0, 1), 0);
  assert.equal(swipeDirection(-80, 5, 0), 1);
  assert.equal(swipeDirection(80, 5, 0), -1);
  assert.equal(swipeDirection(-20, 2, -0.8), 1);
  assert.equal(swipeDirection(-80, 70, 0), 0);
  assert.equal(swipeDirection(10, 0, 0.1), 0);
});
