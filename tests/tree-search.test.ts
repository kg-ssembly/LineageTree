import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesTreeSearch, searchTreePeople } from '../components/tree-search';

const people = [
  { id: 'a', firstName: 'Sarah', lastName: 'Mfubha', maidenName: 'Dingaan', nicknames: ['Ouma'], birthDate: '1970-03-02' },
  { id: 'b', firstName: 'Thabo', middleNames: 'Sello', lastName: 'Mfubha', birthDate: '1995' },
  { id: 'c', firstName: 'Zoë', lastName: 'Nkosi', birthDate: '2001-07-01' },
];

test('tree search matches names, maiden names, nicknames and birth years', () => {
  assert.deepEqual(searchTreePeople(people, 'dingaan').map(p => p.id), ['a']);
  assert.deepEqual(searchTreePeople(people, 'ouma').map(p => p.id), ['a']);
  assert.deepEqual(searchTreePeople(people, '1995').map(p => p.id), ['b']);
  assert.deepEqual(searchTreePeople(people, 'sello').map(p => p.id), ['b']);
  assert.deepEqual(searchTreePeople(people, 'zoe').map(p => p.id), ['c']);
  assert.ok(matchesTreeSearch(people[0], 'sarah 1970'));
  assert.equal(matchesTreeSearch(people[0], 'sarah 1971'), false);
  assert.deepEqual(searchTreePeople(people, '   '), []);
});

test('tree search ranks name-prefix matches first and returns up to 20 results', () => {
  const many = Array.from({ length: 30 }, (_, index) => ({ id: `p${index}`, firstName: `Mpho${index}`, lastName: 'Molefe' }));
  assert.equal(searchTreePeople(many, 'molefe').length, 20);
  const ranked = searchTreePeople([{ id: 'maiden', firstName: 'Anna', lastName: 'Smith', maidenName: 'Mfubha' }, { id: 'name', firstName: 'Kabelo', lastName: 'Mfubha' }], 'mfubha');
  assert.deepEqual(ranked.map(p => p.id), ['name', 'maiden']);
});
