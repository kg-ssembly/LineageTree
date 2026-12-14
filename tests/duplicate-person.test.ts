import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonRecord } from '../components/dto/person';
import type { RelationshipRecord } from '../components/dto/relationship';
import { findLikelyDuplicatePeople } from '../providers/merge-intelligence';

function makePerson(
  id: string,
  firstName: string,
  lastName: string,
  overrides: Partial<PersonRecord> = {},
): PersonRecord {
  return {
    id,
    treeId: overrides.treeId ?? 'tree-1',
    treeMembershipIds: [overrides.treeId ?? 'tree-1'],
    treeMemberships: [],
    ownerId: 'user-1',
    firstName,
    middleNames: '',
    lastName,
    maidenName: '',
    nicknames: [],
    clanName: '',
    familyBranch: '',
    hometown: '',
    birthPlace: '',
    surnameVariantHints: [],
    canonicalPersonId: '',
    duplicatePersonIds: [],
    birthDate: '',
    deathDate: '',
    gender: 'unspecified',
    notes: '',
    lifeEvents: [],
    photos: [],
    preferredPhotoId: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeRelationship(
  id: string,
  type: RelationshipRecord['type'],
  fromPersonId: string,
  toPersonId: string,
): RelationshipRecord {
  return {
    id,
    treeId: 'tree-1',
    ownerId: 'user-1',
    type,
    fromPersonId,
    toPersonId,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

const people = [
  makePerson('mother', 'Busisiwe', 'Ndlovu', { birthDate: '1943-06-18' }),
  makePerson('sello', 'Sello', 'Ndlovu', { birthDate: '1962-04-08' }),
  makePerson('other-sello', 'Sello', 'Khumalo', { birthDate: '1990-01-01' }),
  makePerson('thandi', 'Thandi', 'Ndlovu', { birthDate: '1965-01-01' }),
];
const relationships = [makeRelationship('r1', 'parent-child', 'mother', 'sello')];

test('a new person with the same name, surname, birth year and parent is flagged first', () => {
  const candidate = makePerson('__new-person__', 'Sello', 'Ndlovu', { birthDate: '1963-01-01' });
  const pending = [...relationships, makeRelationship('pending', 'parent-child', 'mother', '__new-person__')];
  const matches = findLikelyDuplicatePeople(candidate, people, pending);
  assert.equal(matches[0]?.person.id, 'sello');
  assert.ok(matches[0].score >= 60);
  assert.ok(matches[0].matchedSignals.includes('Parents'));
  assert.ok(matches[0].matchedSignals.includes('Birth year'));
  assert.ok(!matches.some((match) => match.person.id === 'other-sello'), 'same first name only is below the threshold');
});

test('a shared surname alone never warns, and short names are ignored', () => {
  assert.deepEqual(findLikelyDuplicatePeople(makePerson('__new-person__', 'Lerato', 'Ndlovu'), people, relationships), []);
  assert.deepEqual(findLikelyDuplicatePeople(makePerson('__new-person__', 'S', 'Ndlovu'), people, relationships), []);
});

test('surname variant groups count as the same surname', () => {
  const candidate = makePerson('__new-person__', 'Thandi', 'Ndhlovu', { birthDate: '1965-05-05' });
  assert.deepEqual(findLikelyDuplicatePeople(candidate, people, []), []);
  const withVariants = findLikelyDuplicatePeople(candidate, people, [], {
    surnameVariantGroups: [{ id: 'g1', primarySurname: 'Ndlovu', variants: ['Ndhlovu'] }] as never,
  });
  assert.equal(withVariants[0]?.person.id, 'thandi');
});
