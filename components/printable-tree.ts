// A printable "family book": everyone grouped by generation, with dates, parents and partners.
// Pure: returns a complete HTML document with its own print stylesheet, printed by
// tree-file-io (a hidden frame on web, expo-print on native).
import type { PersonRecord } from './dto/person';
import type { RelationshipRecord } from './dto/relationship';

export type PrintableTreeLabels = {
  title: string;
  generation: string; // "Generation {count}"
  parents: string;
  partners: string;
  children: string;
  generatedOn: string; // "Printed on {date}"
  peopleCount: string; // "{count} people"
  nee: string;
};

export type PrintableTreeInput = {
  treeName: string;
  people: PersonRecord[];
  relationships: RelationshipRecord[];
  labels: PrintableTreeLabels;
  generatedAt?: Date;
  locale?: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

function fullName(person: PersonRecord) {
  return [person.firstName, person.middleNames, person.lastName].map((part) => (part ?? '').trim()).filter(Boolean).join(' ');
}

function lifeSpan(person: PersonRecord) {
  const birth = person.birthDate?.slice(0, 4) ?? '';
  const death = person.deathDate?.slice(0, 4) ?? '';
  if (!birth && !death) return '';
  return death ? `${birth || '?'} – ${death}` : birth;
}

/** Generation numbers: people without recorded parents start at 1, children are one below their
 *  deepest parent, and partners share the deeper of their two generations. */
export function assignGenerations(people: PersonRecord[], relationships: RelationshipRecord[]) {
  const ids = new Set(people.map((person) => person.id));
  const parents = new Map<string, string[]>();
  const partners = new Map<string, string[]>();
  relationships.forEach((relationship) => {
    if (!ids.has(relationship.fromPersonId) || !ids.has(relationship.toPersonId)) return;
    if (relationship.type === 'parent-child') {
      parents.set(relationship.toPersonId, [...(parents.get(relationship.toPersonId) ?? []), relationship.fromPersonId]);
    } else {
      partners.set(relationship.fromPersonId, [...(partners.get(relationship.fromPersonId) ?? []), relationship.toPersonId]);
      partners.set(relationship.toPersonId, [...(partners.get(relationship.toPersonId) ?? []), relationship.fromPersonId]);
    }
  });
  const generation = new Map(people.map((person) => [person.id, 1]));
  // Relax until stable; bounded so a cycle in bad data cannot loop forever.
  for (let pass = 0; pass < people.length + 2; pass += 1) {
    let changed = false;
    for (const person of people) {
      const fromParents = Math.max(0, ...(parents.get(person.id) ?? []).map((id) => generation.get(id)!)) + 1;
      const fromPartners = Math.max(0, ...(partners.get(person.id) ?? []).map((id) => generation.get(id)!));
      const next = Math.min(people.length + 1, Math.max(fromParents, fromPartners, 1));
      if (next !== generation.get(person.id)) {
        generation.set(person.id, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return { generation, parents, partners };
}

export function buildPrintableTreeHtml({ treeName, people, relationships, labels, generatedAt = new Date(), locale = 'en' }: PrintableTreeInput) {
  const { generation, parents, partners } = assignGenerations(people, relationships);
  const byId = new Map(people.map((person) => [person.id, person]));
  const childrenOf = new Map<string, string[]>();
  parents.forEach((parentIds, childId) => parentIds.forEach((parentId) => childrenOf.set(parentId, [...(childrenOf.get(parentId) ?? []), childId])));
  const names = (ids: string[] = []) => ids.map((id) => byId.get(id)).filter(Boolean).map((person) => escapeHtml(fullName(person!))).join(', ');

  const groups = new Map<number, PersonRecord[]>();
  people.forEach((person) => groups.set(generation.get(person.id)!, [...(groups.get(generation.get(person.id)!) ?? []), person]));
  const sections = [...groups.entries()].sort(([left], [right]) => left - right).map(([number, members]) => {
    const cards = [...members]
      .sort((left, right) => (left.birthDate || '9999').localeCompare(right.birthDate || '9999') || fullName(left).localeCompare(fullName(right)))
      .map((person) => {
        const maiden = person.maidenName?.trim() && person.maidenName.trim() !== person.lastName?.trim()
          ? ` <span class="nee">(${escapeHtml(labels.nee)} ${escapeHtml(person.maidenName.trim())})</span>` : '';
        const rows = [
          [labels.parents, names(parents.get(person.id))],
          [labels.partners, names(partners.get(person.id))],
          [labels.children, names(childrenOf.get(person.id))],
        ].filter(([, value]) => value).map(([label, value]) => `<div class="row"><span class="label">${escapeHtml(label)}</span> ${value}</div>`).join('');
        const place = person.birthPlace?.trim() ? ` · ${escapeHtml(person.birthPlace.trim())}` : '';
        return `<article class="person"><h3>${escapeHtml(fullName(person))}${maiden}</h3><div class="dates">${escapeHtml(lifeSpan(person))}${place}</div>${rows}</article>`;
      }).join('');
    return `<section><h2>${escapeHtml(labels.generation.replace('{count}', String(number)))}</h2><div class="grid">${cards}</div></section>`;
  }).join('');

  const printedOn = labels.generatedOn.replace('{date}', generatedAt.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }));
  return `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(treeName)} · ${escapeHtml(labels.title)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #1f2a1a; background: #F9FBF6; margin: 0; padding: 24px; }
  header { border-bottom: 3px solid #477B25; padding-bottom: 10px; margin-bottom: 18px; }
  header h1 { margin: 0; font-size: 26px; color: #477B25; }
  header p { margin: 4px 0 0; color: #5b6655; font-size: 12px; }
  h2 { font-size: 15px; color: #477B25; text-transform: uppercase; letter-spacing: .06em; margin: 22px 0 8px; break-after: avoid; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
  .person { background: #fff; border: 1px solid #d8e2cf; border-left: 4px solid #477B25; border-radius: 6px; padding: 8px 10px; break-inside: avoid; }
  .person h3 { margin: 0; font-size: 13.5px; }
  .nee { font-weight: 400; color: #5b6655; }
  .dates { font-size: 11.5px; color: #5b6655; margin: 2px 0 4px; }
  .row { font-size: 11px; margin-top: 2px; }
  .label { color: #477B25; font-weight: 600; }
  @media print {
    body { background: #fff; padding: 0; }
    .person { border-color: #bbb; }
    a { color: inherit; text-decoration: none; }
  }
</style>
</head>
<body>
<header><h1>${escapeHtml(treeName)}</h1><p>${escapeHtml(labels.title)} · ${escapeHtml(labels.peopleCount.replace('{count}', String(people.length)))} · ${escapeHtml(printedOn)}</p></header>
${sections}
</body>
</html>`;
}
