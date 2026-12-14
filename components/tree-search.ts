/**
 * Family-tree search shared by the canvas (client) and the tree-graph Cloud Function.
 * Matches given names, surname, maiden name, nicknames and birth year; every word of the
 * query must match something ("sarah 1970", "ouma dlamini").
 */
export type SearchablePerson = {
  id: string;
  firstName?: string;
  middleNames?: string;
  lastName?: string;
  maidenName?: string;
  nicknames?: string[];
  birthDate?: string;
};

export const TREE_SEARCH_RESULT_LIMIT = 20;

function normalise(value: string | undefined | null) {
  return (value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();
}

function fullName(person: SearchablePerson) {
  return normalise([person.firstName, person.middleNames, person.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' '));
}

/** 0 = no match; higher is better. */
export function scoreTreeSearchMatch(person: SearchablePerson, query: string) {
  const tokens = normalise(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  const name = fullName(person);
  const maiden = normalise(person.maidenName);
  const nicknames = (person.nicknames ?? []).map(normalise).filter(Boolean);
  const birthYear = (person.birthDate ?? '').slice(0, 4);
  let score = 0;
  for (const token of tokens) {
    const nameWords = name.split(' ');
    if (nameWords.some(word => word.startsWith(token))) score += 4;
    else if (name.includes(token)) score += 3;
    else if (maiden && maiden.includes(token)) score += 2;
    else if (nicknames.some(nickname => nickname.includes(token))) score += 2;
    else if (/^\d{3,4}$/.test(token) && birthYear.startsWith(token)) score += 2;
    else return 0;
  }
  if (name.startsWith(normalise(query))) score += 2;
  return score;
}

export function matchesTreeSearch(person: SearchablePerson, query: string) {
  return scoreTreeSearchMatch(person, query) > 0;
}

export function searchTreePeople<T extends SearchablePerson>(people: T[], query: string, limit = TREE_SEARCH_RESULT_LIMIT): T[] {
  if (!normalise(query)) return [];
  return people
    .map(person => ({ person, score: scoreTreeSearchMatch(person, query) }))
    .filter(entry => entry.score > 0)
    .sort((left, right) => right.score - left.score || fullName(left.person).localeCompare(fullName(right.person)))
    .slice(0, limit)
    .map(entry => entry.person);
}
