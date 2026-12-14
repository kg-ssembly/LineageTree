import assert from 'node:assert/strict';
import test from 'node:test';
import { isQuickSearchShortcut, matchScreens, moveSelection, quickSearchResults } from '../components/quick-search';

const screens = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'tree', label: 'Tree', icon: 'tree', keywords: ['family tree', 'canvas'] },
  { name: 'members', label: 'Members', icon: 'people' },
  { name: 'notifications', label: 'Notifications', icon: 'bell', keywords: ['activity'] },
];

test('Ctrl+K and Cmd+K open quick search; other keys do not', () => {
  assert.equal(isQuickSearchShortcut({ key: 'k', ctrlKey: true }), true);
  assert.equal(isQuickSearchShortcut({ key: 'K', metaKey: true }), true);
  assert.equal(isQuickSearchShortcut({ key: 'k' }), false);
  assert.equal(isQuickSearchShortcut({ key: 'k', ctrlKey: true, shiftKey: true }), false);
  assert.equal(isQuickSearchShortcut({ key: 'j', ctrlKey: true }), false);
});

test('screens match on label and keywords, prefix matches first', () => {
  assert.deepEqual(matchScreens(screens, '').map((s) => s.name), ['home', 'tree', 'members', 'notifications']);
  assert.deepEqual(matchScreens(screens, 'act').map((s) => s.name), ['notifications']);
  assert.deepEqual(matchScreens(screens, 'canvas').map((s) => s.name), ['tree']);
  assert.deepEqual(matchScreens(screens, 'zzz'), []);
});

test('people come after screens, local first, each once', () => {
  const local = [{ id: 'a', firstName: 'Thandiwe', lastName: 'Khumalo' }];
  const remote = [{ id: 'a', firstName: 'Thandiwe', lastName: 'Khumalo' }, { id: 'b', firstName: 'Thandi', lastName: 'Ndlovu' }];
  const results = quickSearchResults('thand', screens, local, remote);
  assert.deepEqual(results.map((r) => r.key), ['person:a', 'person:b']);
  const tree = quickSearchResults('tree', screens, local, remote);
  assert.equal(tree[0].key, 'screen:tree');
  assert.equal(quickSearchResults('', screens, local, remote, 3).length, 3);
});

test('selection wraps at both ends', () => {
  assert.equal(moveSelection(0, -1, 4), 3);
  assert.equal(moveSelection(3, 1, 4), 0);
  assert.equal(moveSelection(1, 1, 4), 2);
  assert.equal(moveSelection(5, 1, 0), 0);
});
