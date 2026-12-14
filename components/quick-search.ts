import { searchTreePeople, type SearchablePerson } from './tree-search';

/** Quick search (Ctrl+K / Cmd+K on web): jump to a screen or a person. */

export type QuickSearchKeyEvent = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean };

export function isQuickSearchShortcut(event: QuickSearchKeyEvent) {
  return (event.key === 'k' || event.key === 'K') && Boolean(event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
}

export type QuickSearchScreen<Name extends string = string> = { name: Name; label: string; icon: string; keywords?: string[] };

export type QuickSearchResult<Name extends string, Person extends SearchablePerson> =
  | { kind: 'screen'; key: string; screen: QuickSearchScreen<Name> }
  | { kind: 'person'; key: string; person: Person };

function normalise(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();
}

/** Screens whose label or keywords start with (or contain) the query; all screens for an empty query. */
export function matchScreens<Name extends string>(screens: QuickSearchScreen<Name>[], query: string) {
  const term = normalise(query);
  if (!term) return screens;
  const scored = screens.map((screen) => {
    const words = [screen.label, ...(screen.keywords ?? [])].map(normalise);
    const score = words.some((word) => word.startsWith(term) || word.split(/\s+/).some((part) => part.startsWith(term))) ? 2 : words.some((word) => word.includes(term)) ? 1 : 0;
    return { screen, score };
  });
  return scored.filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).map((entry) => entry.screen);
}

/**
 * Screens first, then people. People already on the device come first; people the
 * server found are added after them, each person once.
 */
export function quickSearchResults<Name extends string, Person extends SearchablePerson>(
  query: string,
  screens: QuickSearchScreen<Name>[],
  localPeople: Person[],
  remotePeople: Person[] = [],
  limit = 12,
): QuickSearchResult<Name, Person>[] {
  const screenResults = matchScreens(screens, query).map((screen) => ({ kind: 'screen' as const, key: `screen:${screen.name}`, screen }));
  const seen = new Set<string>();
  const people: Person[] = [];
  for (const person of [...searchTreePeople(localPeople, query, limit), ...searchTreePeople(remotePeople, query, limit)]) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    people.push(person);
  }
  const personResults = people.map((person) => ({ kind: 'person' as const, key: `person:${person.id}`, person }));
  return [...screenResults, ...personResults].slice(0, limit);
}

/** Arrow-key movement through the results, wrapping at both ends. */
export function moveSelection(index: number, delta: number, length: number) {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}
