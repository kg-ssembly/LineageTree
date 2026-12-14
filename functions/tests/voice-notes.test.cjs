const test = require('node:test');
const assert = require('node:assert/strict');
const { voiceNoteCleanup } = require('../lib/functions/src/services/approval-decision-function');
const { normaliseVoiceNotes } = require('../lib/components/dto/person');

const note = (path, extra = {}) => ({ id: path, path, url: `https://x/${path}`, title: 't', durationMs: 1000, recordedByUserId: 'u', createdAt: '2026-01-01', ...extra });

test('rejecting a change deletes only the new recordings', () => {
  const before = { voiceNotes: [note('treeAudio/t/p/u-1.m4a')] };
  const after = { voiceNotes: [note('treeAudio/t/p/u-1.m4a'), note('treeAudio/t/p/u-2.m4a')] };
  assert.deepEqual(voiceNoteCleanup({ beforePerson: before, afterPerson: after }, 'reject').map((p) => p.path), ['treeAudio/t/p/u-2.m4a']);
  assert.deepEqual(voiceNoteCleanup({ beforePerson: before, afterPerson: after }, 'approve'), []);
});

test('applying a removal deletes the removed recording; changes without voice notes touch nothing', () => {
  const before = { voiceNotes: [note('treeAudio/t/p/u-1.m4a'), note('treeAudio/t/p/u-2.m4a')] };
  const after = { voiceNotes: [note('treeAudio/t/p/u-2.m4a')] };
  assert.deepEqual(voiceNoteCleanup({ beforePerson: before, afterPerson: after }, 'approve').map((p) => p.path), ['treeAudio/t/p/u-1.m4a']);
  assert.deepEqual(voiceNoteCleanup({ beforePerson: before, afterPerson: {} }, 'approve'), []);
});

test('normaliseVoiceNotes keeps only notes in this profile\'s audio folder and clamps values', () => {
  const kept = normaliseVoiceNotes([
    note('treeAudio/t/p/u-1.m4a', { durationMs: 999_999_999, title: 'x'.repeat(300) }),
    note('treePhotos/t/p/u-1.jpg'),
    note('treeAudio/t/other/u-1.m4a'),
    note('treeAudio/t/p/../q/u-1.m4a'),
    null,
  ], { treeId: 't', personId: 'p' });
  assert.equal(kept.length, 1);
  assert.equal(kept[0].durationMs, 180_000);
  assert.equal(kept[0].title.length, 120);
});
