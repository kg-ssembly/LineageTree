import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonRecord } from '../components/dto/person';
import type { RelationshipRecord } from '../components/dto/relationship';
import { assignGenerations, buildPrintableTreeHtml } from '../components/printable-tree';

const person = (id: string, firstName: string, extra: Partial<PersonRecord> = {}) => ({ id, firstName, middleNames: '', lastName: 'Ndlovu', maidenName: '', birthDate: '', deathDate: '', birthPlace: '', ...extra }) as PersonRecord;
const rel = (type: RelationshipRecord['type'], fromPersonId: string, toPersonId: string) => ({ type, fromPersonId, toPersonId }) as RelationshipRecord;

const people = [
  person('gp', 'Themba', { birthDate: '1913-04-07', deathDate: '1995' }),
  person('p', 'Sello', { birthDate: '1942' }),
  person('spouse', 'Busi <b>', { maidenName: 'Dlamini' }),
  person('c', 'Lerato'),
];
const relationships = [rel('parent-child', 'gp', 'p'), rel('spouse', 'p', 'spouse'), rel('parent-child', 'p', 'c'), rel('parent-child', 'spouse', 'c')];

test('generations follow parents, and partners share a generation', () => {
  const { generation } = assignGenerations(people, relationships);
  assert.deepEqual(['gp', 'p', 'spouse', 'c'].map((id) => generation.get(id)), [1, 2, 2, 3]);
});

test('cycles in bad data still finish', () => {
  const { generation } = assignGenerations([person('a', 'A'), person('b', 'B')], [rel('parent-child', 'a', 'b'), rel('parent-child', 'b', 'a')]);
  assert.ok(generation.get('a')! <= 3);
});

test('the printable page groups by generation, escapes names and carries a print stylesheet', () => {
  const html = buildPrintableTreeHtml({
    treeName: 'Ndlovu & family', people, relationships, generatedAt: new Date('2026-12-14'),
    labels: { title: 'Family book', generation: 'Generation {count}', parents: 'Parents', partners: 'Partners', children: 'Children', generatedOn: 'Printed on {date}', peopleCount: '{count} people', nee: 'née' },
  });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('@media print') && html.includes('@page'));
  assert.ok(html.includes('Ndlovu &amp; family'));
  assert.ok(html.includes('Busi &lt;b&gt;') && !html.includes('Busi <b>'));
  assert.ok(html.indexOf('Generation 1') < html.indexOf('Generation 2') && html.indexOf('Generation 2') < html.indexOf('Generation 3'));
  assert.ok(html.includes('(née Dlamini)'));
  assert.ok(html.includes('1913 – 1995'));
  assert.ok(html.includes('4 people'));
});
