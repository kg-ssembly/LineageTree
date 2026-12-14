import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonRecord } from '../components/dto/person';
import type { RelationshipRecord } from '../components/dto/relationship';
import { exportGedcom, fromGedcomDate, parseGedcom, toGedcomDate } from '../components/gedcom';

function person(id: string, firstName: string, lastName: string, extra: Partial<PersonRecord> = {}): PersonRecord {
  return {
    id, treeId: 't', treeMembershipIds: ['t'], treeMemberships: [], ownerId: 'u', firstName, middleNames: '', lastName, maidenName: '',
    nicknames: [], clanName: '', familyBranch: '', hometown: '', birthPlace: '', surnameVariantHints: [], canonicalPersonId: '',
    duplicatePersonIds: [], birthDate: '', deathDate: '', gender: 'unspecified', notes: '', lifeEvents: [], photos: [], preferredPhotoId: '',
    createdAt: '', updatedAt: '', ...extra,
  } as PersonRecord;
}
function rel(id: string, type: RelationshipRecord['type'], fromPersonId: string, toPersonId: string): RelationshipRecord {
  return { id, treeId: 't', ownerId: 'u', type, fromPersonId, toPersonId, createdAt: '' } as RelationshipRecord;
}

const people = [
  person('a', 'Themba', 'Ndlovu', { gender: 'male', birthDate: '1913-04-07', deathDate: '1995', birthPlace: 'Soweto', lifeStatus: 'deceased' }),
  person('b', 'Anna', 'Ndlovu', { gender: 'female', maidenName: 'Dlamini', birthDate: '1914-02', nicknames: ['Ouma'], notes: 'Line one\nLine two ' + 'x'.repeat(260) }),
  person('c', 'Sello', 'Ndlovu', { gender: 'male', middleNames: 'Bongani', birthDate: '1942', hometown: 'Mahikeng' }),
  person('d', 'Lerato', 'Mokoena', { gender: 'female' }),
];
const relationships = [rel('r1', 'spouse', 'a', 'b'), rel('r2', 'parent-child', 'a', 'c'), rel('r3', 'parent-child', 'b', 'c'), rel('r4', 'parent-child', 'c', 'd')];

test('GEDCOM dates convert both ways', () => {
  assert.equal(toGedcomDate('1962-04-08'), '8 APR 1962');
  assert.equal(toGedcomDate('1962-04'), 'APR 1962');
  assert.equal(toGedcomDate('1962'), '1962');
  assert.equal(toGedcomDate(''), '');
  assert.equal(fromGedcomDate('8 APR 1962'), '1962-04-08');
  assert.equal(fromGedcomDate('ABT 1900'), '1900');
  assert.equal(fromGedcomDate('APR 1962'), '1962-04');
});

test('export writes a valid 5.5.1 header, people, families and trailer', () => {
  const text = exportGedcom({ treeName: 'Ndlovu Family', people, relationships, exportedAt: new Date('2026-12-14T00:00:00Z') });
  const lines = text.trim().split('\n');
  assert.equal(lines[0], '0 HEAD');
  assert.ok(lines.includes('2 VERS 5.5.1'));
  assert.ok(lines.includes('1 CHAR UTF-8'));
  assert.equal(lines.at(-1), '0 TRLR');
  assert.ok(lines.every((line) => /^\d+ /.test(line) && line.length <= 255), 'every line has a level and fits 255 characters');
  assert.ok(text.includes('1 NAME Sello Bongani /Ndlovu/'));
  assert.ok(text.includes('2 TYPE birth'));
  assert.equal(lines.filter((line) => line.endsWith(' FAM')).length, 2);
});

test('round trip keeps names, dates, places, notes and every relationship', () => {
  const parsed = parseGedcom(exportGedcom({ treeName: 'T', people, relationships }));
  assert.equal(parsed.people.length, 4);
  const byName = new Map(parsed.people.map((entry) => [entry.firstName, entry]));
  const anna = byName.get('Anna')!;
  assert.equal(anna.maidenName, 'Dlamini');
  assert.deepEqual(anna.nicknames, ['Ouma']);
  assert.equal(anna.birthDate, '1914-02');
  assert.equal(anna.notes, people[1].notes);
  const themba = byName.get('Themba')!;
  assert.equal(themba.deathDate, '1995');
  assert.equal(themba.birthPlace, 'Soweto');
  assert.equal(byName.get('Sello')!.middleNames, 'Bongani');
  assert.equal(byName.get('Sello')!.hometown, 'Mahikeng');
  const nameOf = new Map(parsed.people.map((entry) => [entry.ref, entry.firstName]));
  const described = parsed.relationships.map((entry) => entry.type === 'spouse'
    ? `spouse:${[nameOf.get(entry.leftRef), nameOf.get(entry.rightRef)].sort().join('+')}`
    : `parent:${nameOf.get(entry.parentRef)}>${nameOf.get(entry.childRef)}`).sort();
  assert.deepEqual(described, ['parent:Anna>Sello', 'parent:Sello>Lerato', 'parent:Themba>Sello', 'spouse:Anna+Themba']);
});

test('privacy mode leaves out living people\'s dates and notes', () => {
  const text = exportGedcom({ treeName: 'T', people, relationships, privacy: 'hide-living-details' });
  assert.ok(!text.includes('Mahikeng'));
  assert.ok(text.includes('Soweto'), 'deceased people keep their details');
});

test('import reads files from other programs (CRLF, BOM, ABT dates, unknown tags)', () => {
  const file = '\uFEFF0 HEAD\r\n1 GEDC\r\n2 VERS 5.5.1\r\n0 @I1@ INDI\r\n1 NAME John /Smith/\r\n1 SEX M\r\n1 BIRT\r\n2 DATE ABT 1850\r\n1 _CUSTOM x\r\n0 @I2@ INDI\r\n1 NAME Mary /Jones/\r\n0 @F1@ FAM\r\n1 HUSB @I1@\r\n1 WIFE @I2@\r\n1 MARR\r\n0 TRLR\r\n';
  const parsed = parseGedcom(file);
  assert.equal(parsed.people[0].birthDate, '1850');
  assert.equal(parsed.people[0].gender, 'male');
  assert.deepEqual(parsed.relationships, [{ type: 'spouse', leftRef: '@I1@', rightRef: '@I2@' }]);
});
