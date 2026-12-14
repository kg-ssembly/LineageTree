// GEDCOM 5.5.1 export and import for family trees.
// Pure functions, shared by the app (export) and the importGedcom Cloud Function (import).
import type { PersonGender, PersonRecord } from './dto/person';
import type { RelationshipRecord } from './dto/relationship';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MAX_LINE_VALUE = 200;

export type GedcomExportInput = {
  treeName: string;
  people: PersonRecord[];
  relationships: RelationshipRecord[];
  exportedAt?: Date;
  /** Leave out living people's dates and notes, for sharing outside the family. */
  privacy?: 'full' | 'hide-living-details';
};

/** ISO date (YYYY, YYYY-MM or YYYY-MM-DD) to a GEDCOM date such as "8 APR 1962". */
export function toGedcomDate(value: string | undefined | null) {
  const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(value ?? '');
  if (!match) return '';
  const [, year, month, day] = match;
  const parts = [day ? String(Number(day)) : '', month ? MONTHS[Number(month) - 1] ?? '' : '', year].filter(Boolean);
  return parts.join(' ');
}

/** GEDCOM date to ISO. Keeps exact dates, month-year and year; qualifiers like ABT/BEF/AFT keep the year. */
export function fromGedcomDate(value: string | undefined | null) {
  const text = (value ?? '').toUpperCase().replace(/^(ABT|ABOUT|EST|CAL|BEF|AFT|INT)\.?\s+/, '').replace(/^FROM\s+|^BET\s+/, '').trim();
  const exact = /^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})/.exec(text);
  if (exact && MONTHS.includes(exact[2])) {
    return `${exact[3]}-${String(MONTHS.indexOf(exact[2]) + 1).padStart(2, '0')}-${exact[1].padStart(2, '0')}`;
  }
  const monthYear = /^([A-Z]{3})\s+(\d{4})/.exec(text);
  if (monthYear && MONTHS.includes(monthYear[1])) return `${monthYear[2]}-${String(MONTHS.indexOf(monthYear[1]) + 1).padStart(2, '0')}`;
  const year = /(\d{4})/.exec(text);
  return year ? year[1] : '';
}

function clean(value: string | undefined | null) {
  return (value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** One GEDCOM line, split with CONT (new line) and CONC (continuation) when needed. */
function pushLine(lines: string[], level: number, tag: string, value = '') {
  const valueLines = value.replace(/\r\n?/g, '\n').split('\n');
  valueLines.forEach((valueLine, lineIndex) => {
    const chunks = valueLine.length ? valueLine.match(new RegExp(`.{1,${MAX_LINE_VALUE}}`, 'g'))! : [''];
    chunks.forEach((chunk, chunkIndex) => {
      const isFirst = lineIndex === 0 && chunkIndex === 0;
      const lineTag = isFirst ? tag : chunkIndex === 0 ? 'CONT' : 'CONC';
      const lineLevel = isFirst ? level : level + 1;
      lines.push(`${lineLevel} ${lineTag}${chunk ? ` ${chunk}` : ''}`);
    });
  });
}

function genderCode(gender: PersonGender | undefined) {
  return gender === 'male' ? 'M' : gender === 'female' ? 'F' : 'U';
}

type Family = { id: string; partners: string[]; children: string[] };

/** Groups parents, children and couples into GEDCOM families (FAM records). */
export function buildGedcomFamilies(people: PersonRecord[], relationships: RelationshipRecord[]): Family[] {
  const known = new Set(people.map((person) => person.id));
  const parentsByChild = new Map<string, string[]>();
  relationships.forEach((relationship) => {
    if (relationship.type !== 'parent-child' || !known.has(relationship.fromPersonId) || !known.has(relationship.toPersonId)) return;
    const parents = parentsByChild.get(relationship.toPersonId) ?? [];
    if (!parents.includes(relationship.fromPersonId)) parents.push(relationship.fromPersonId);
    parentsByChild.set(relationship.toPersonId, parents);
  });
  const families = new Map<string, Family>();
  const familyFor = (partners: string[]) => {
    const sorted = [...partners].sort();
    const key = sorted.join('+');
    let family = families.get(key);
    if (!family) {
      family = { id: '', partners: sorted, children: [] };
      families.set(key, family);
    }
    return family;
  };
  relationships.forEach((relationship) => {
    if (relationship.type === 'spouse' && known.has(relationship.fromPersonId) && known.has(relationship.toPersonId)) {
      familyFor([relationship.fromPersonId, relationship.toPersonId]);
    }
  });
  [...parentsByChild.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([childId, parents]) => {
    // A child with more than two recorded parents (e.g. step or foster) goes in one family per pair.
    const groups = parents.length <= 2 ? [parents] : parents.map((parent) => [parent]);
    groups.forEach((group) => familyFor(group).children.push(childId));
  });
  return [...families.values()]
    .sort((left, right) => left.partners.join('+').localeCompare(right.partners.join('+')))
    .map((family, index) => ({ ...family, id: `F${index + 1}` }));
}

function isLiving(person: PersonRecord) {
  return !person.deathDate && person.lifeStatus !== 'deceased';
}

export function exportGedcom({ treeName, people, relationships, exportedAt = new Date(), privacy = 'full' }: GedcomExportInput) {
  const lines: string[] = [];
  const sortedPeople = [...people].sort((left, right) => left.id.localeCompare(right.id));
  const refs = new Map(sortedPeople.map((person, index) => [person.id, `I${index + 1}`]));
  const families = buildGedcomFamilies(sortedPeople, relationships);

  pushLine(lines, 0, 'HEAD');
  pushLine(lines, 1, 'SOUR', 'LINEAGETREE');
  pushLine(lines, 2, 'NAME', 'Lineage Tree');
  pushLine(lines, 1, 'DATE', toGedcomDate(exportedAt.toISOString().slice(0, 10)));
  pushLine(lines, 1, 'FILE', `${clean(treeName) || 'family-tree'}.ged`);
  pushLine(lines, 1, 'GEDC');
  pushLine(lines, 2, 'VERS', '5.5.1');
  pushLine(lines, 2, 'FORM', 'LINEAGE-LINKED');
  pushLine(lines, 1, 'CHAR', 'UTF-8');
  pushLine(lines, 1, 'SUBM', '@U1@');
  pushLine(lines, 0, '@U1@ SUBM');
  pushLine(lines, 1, 'NAME', clean(treeName) || 'Lineage Tree');

  for (const person of sortedPeople) {
    const hideDetails = privacy === 'hide-living-details' && isLiving(person);
    const given = [clean(person.firstName), clean(person.middleNames)].filter(Boolean).join(' ');
    lines.push(`0 @${refs.get(person.id)}@ INDI`);
    pushLine(lines, 1, 'NAME', `${given} /${clean(person.lastName)}/`.trim());
    if (given) pushLine(lines, 2, 'GIVN', given);
    if (clean(person.lastName)) pushLine(lines, 2, 'SURN', clean(person.lastName));
    (person.nicknames ?? []).map(clean).filter(Boolean).forEach((nickname) => pushLine(lines, 2, 'NICK', nickname));
    if (clean(person.maidenName) && clean(person.maidenName) !== clean(person.lastName)) {
      pushLine(lines, 1, 'NAME', `${given} /${clean(person.maidenName)}/`.trim());
      pushLine(lines, 2, 'TYPE', 'birth');
      pushLine(lines, 2, 'SURN', clean(person.maidenName));
    }
    pushLine(lines, 1, 'SEX', genderCode(person.gender));
    if (!hideDetails && (person.birthDate || person.birthPlace)) {
      pushLine(lines, 1, 'BIRT');
      if (toGedcomDate(person.birthDate)) pushLine(lines, 2, 'DATE', toGedcomDate(person.birthDate));
      if (clean(person.birthPlace)) pushLine(lines, 2, 'PLAC', clean(person.birthPlace));
    }
    if (person.deathDate || person.lifeStatus === 'deceased') {
      if (toGedcomDate(person.deathDate)) {
        pushLine(lines, 1, 'DEAT');
        pushLine(lines, 2, 'DATE', toGedcomDate(person.deathDate));
      } else {
        pushLine(lines, 1, 'DEAT', 'Y');
      }
    }
    if (!hideDetails && clean(person.hometown)) {
      pushLine(lines, 1, 'RESI');
      pushLine(lines, 2, 'PLAC', clean(person.hometown));
    }
    if (!hideDetails && person.notes?.trim()) pushLine(lines, 1, 'NOTE', person.notes.trim());
    families.filter((family) => family.partners.includes(person.id)).forEach((family) => pushLine(lines, 1, 'FAMS', `@${family.id}@`));
    families.filter((family) => family.children.includes(person.id)).forEach((family) => pushLine(lines, 1, 'FAMC', `@${family.id}@`));
  }

  const peopleById = new Map(sortedPeople.map((person) => [person.id, person]));
  for (const family of families) {
    lines.push(`0 @${family.id}@ FAM`);
    const partners = family.partners.map((id) => peopleById.get(id)!).filter(Boolean);
    // HUSB/WIFE are GEDCOM 5.5.1's only partner tags; same-gender or unknown couples fill them in order.
    const husband = partners.find((partner) => partner.gender === 'male') ?? partners[0];
    const wife = partners.find((partner) => partner !== husband);
    if (husband) pushLine(lines, 1, 'HUSB', `@${refs.get(husband.id)}@`);
    if (wife) pushLine(lines, 1, 'WIFE', `@${refs.get(wife.id)}@`);
    family.children.forEach((childId) => pushLine(lines, 1, 'CHIL', `@${refs.get(childId)}@`));
  }
  lines.push('0 TRLR');
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export type GedcomPerson = {
  ref: string;
  firstName: string;
  middleNames: string;
  lastName: string;
  maidenName: string;
  nicknames: string[];
  gender: PersonGender;
  birthDate: string;
  birthPlace: string;
  deathDate: string;
  deceased: boolean;
  hometown: string;
  notes: string;
};

export type GedcomRelationship =
  | { type: 'parent-child'; parentRef: string; childRef: string }
  | { type: 'spouse'; leftRef: string; rightRef: string };

export type GedcomImport = { people: GedcomPerson[]; relationships: GedcomRelationship[]; warnings: string[] };

type GedcomNode = { level: number; xref: string; tag: string; value: string; children: GedcomNode[] };

function parseLines(text: string) {
  const roots: GedcomNode[] = [];
  const stack: GedcomNode[] = [];
  const warnings: string[] = [];
  text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const match = /^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/.exec(raw);
    if (!match) {
      warnings.push(`Line ${index + 1} was skipped.`);
      return;
    }
    const node: GedcomNode = { level: Number(match[1]), xref: match[2] ?? '', tag: match[3].toUpperCase(), value: match[4] ?? '', children: [] };
    if (node.tag === 'CONT' || node.tag === 'CONC') {
      const parent = stack[node.level - 1];
      if (parent) parent.value += (node.tag === 'CONT' ? '\n' : '') + node.value;
      return;
    }
    while (stack.length > node.level) stack.pop();
    const parent = stack[node.level - 1];
    if (node.level === 0) roots.push(node);
    else if (parent) parent.children.push(node);
    else {
      warnings.push(`Line ${index + 1} was skipped.`);
      return;
    }
    stack[node.level] = node;
    stack.length = node.level + 1;
  });
  return { roots, warnings };
}

const child = (node: GedcomNode, tag: string) => node.children.find((entry) => entry.tag === tag);
const children = (node: GedcomNode, tag: string) => node.children.filter((entry) => entry.tag === tag);

function parseName(node: GedcomNode) {
  const match = /^([^/]*)(?:\/([^/]*)\/?)?(.*)$/.exec(node.value);
  const givenFromValue = clean(`${match?.[1] ?? ''} ${match?.[3] ?? ''}`);
  const given = clean(child(node, 'GIVN')?.value) || givenFromValue;
  const surname = clean(child(node, 'SURN')?.value) || clean(match?.[2]);
  const [firstName = '', ...middle] = given.split(' ');
  return { firstName, middleNames: middle.join(' '), surname, type: clean(child(node, 'TYPE')?.value).toLowerCase(), nicknames: children(node, 'NICK').map((nick) => clean(nick.value)).filter(Boolean) };
}

export const GEDCOM_IMPORT_LIMIT = 5000;

export function parseGedcom(text: string): GedcomImport {
  const { roots, warnings } = parseLines(text);
  const individuals = roots.filter((node) => node.tag === 'INDI' && node.xref);
  if (individuals.length > GEDCOM_IMPORT_LIMIT) {
    throw new Error(`This file has ${individuals.length} people. Import at most ${GEDCOM_IMPORT_LIMIT} at a time.`);
  }
  const people: GedcomPerson[] = individuals.map((node) => {
    const names = children(node, 'NAME').map(parseName);
    const primary = names.find((name) => !['birth', 'maiden'].includes(name.type)) ?? names[0];
    const birthName = names.find((name) => name !== primary && ['birth', 'maiden'].includes(name.type));
    const sex = clean(child(node, 'SEX')?.value).toUpperCase();
    const birth = child(node, 'BIRT');
    const death = child(node, 'DEAT');
    const residence = child(node, 'RESI');
    return {
      ref: node.xref,
      firstName: primary?.firstName || 'Unknown',
      middleNames: primary?.middleNames ?? '',
      lastName: primary?.surname ?? '',
      maidenName: birthName?.surname && birthName.surname !== primary?.surname ? birthName.surname : '',
      nicknames: names.flatMap((name) => name.nicknames),
      gender: sex === 'M' ? 'male' : sex === 'F' ? 'female' : 'unspecified',
      birthDate: fromGedcomDate(birth ? child(birth, 'DATE')?.value : ''),
      birthPlace: clean(birth ? child(birth, 'PLAC')?.value : ''),
      deathDate: fromGedcomDate(death ? child(death, 'DATE')?.value : ''),
      deceased: !!death,
      hometown: clean(residence ? child(residence, 'PLAC')?.value : ''),
      notes: children(node, 'NOTE').map((note) => note.value.trim()).filter((note) => note && !/^@[^@]+@$/.test(note)).join('\n\n'),
    };
  });
  const refs = new Set(people.map((person) => person.ref));
  const relationships: GedcomRelationship[] = [];
  const seen = new Set<string>();
  const add = (relationship: GedcomRelationship) => {
    const key = relationship.type === 'spouse'
      ? `s:${[relationship.leftRef, relationship.rightRef].sort().join('+')}`
      : `p:${relationship.parentRef}>${relationship.childRef}`;
    if (seen.has(key)) return;
    seen.add(key);
    relationships.push(relationship);
  };
  roots.filter((node) => node.tag === 'FAM').forEach((family) => {
    const partners = [...children(family, 'HUSB'), ...children(family, 'WIFE')].map((node) => node.value.trim()).filter((ref) => refs.has(ref));
    const kids = children(family, 'CHIL').map((node) => node.value.trim()).filter((ref) => refs.has(ref));
    if (partners.length === 2 && (child(family, 'MARR') || kids.length || !child(family, 'DIV'))) {
      add({ type: 'spouse', leftRef: partners[0], rightRef: partners[1] });
    }
    kids.forEach((childRef) => partners.forEach((parentRef) => {
      if (parentRef !== childRef) add({ type: 'parent-child', parentRef, childRef });
    }));
  });
  return { people, relationships, warnings };
}
