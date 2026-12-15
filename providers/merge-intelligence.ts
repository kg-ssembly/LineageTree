import type { MergeConflict, MergeMatchSignal, MergePersonMatch, MergePreview } from '../components/dto/merge';
import { getMatchStrengthLabel } from '../components/dto/merge';
import type { PersonRecord } from '../components/dto/person';
import type { RelationshipRecord } from '../components/dto/relationship';
import type { FamilyTree, SurnameVariantGroup } from '../components/dto/tree';

type TreeBundle = {
  tree: FamilyTree;
  people: PersonRecord[];
  relationships: RelationshipRecord[];
};

type PersonMergeFacts = {
  person: PersonRecord;
  displayName: string;
  fullName: string;
  firstName: string;
  middleNames: Set<string>;
  surnames: Set<string>;
  birthYear: number | null;
  relations: RelationNames;
  birthPlace: string;
  hometown: string;
  clanName: string;
  familyBranch: string;
};

type RelationNames = {
  parentNames: Set<string>;
  childNames: Set<string>;
  spouseNames: Set<string>;
};

function normalise(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.'’_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function tokenize(value: string) {
  return normalise(value)
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean);
}

function getDisplayName(person: PersonRecord) {
  return [person.firstName, person.middleNames ?? '', person.lastName].join(' ').replace(/\s+/g, ' ').trim();
}

function getBirthYear(person: PersonRecord) {
  return /^\d{4}(?:-|$)/.test(person.birthDate) ? Number.parseInt(person.birthDate.slice(0, 4), 10) : null;
}

function buildSurnameSet(person: PersonRecord, groups: SurnameVariantGroup[]) {
  const values = new Set<string>();
  const rawValues = [
    person.lastName,
    ...(person.surnameVariantHints ?? []),
  ];

  rawValues.forEach((value) => {
    const normalized = normalise(value);
    if (normalized) {
      values.add(normalized);
    }
  });

  groups.forEach((group) => {
    const variants = [group.primarySurname, ...group.variants].map(normalise);
    if (variants.some((variant) => values.has(variant))) {
      variants.forEach((variant) => {
        if (variant) {
          values.add(variant);
        }
      });
    }
  });

  return values;
}

function buildRelationshipNamesByPersonId(
  peopleById: Map<string, PersonRecord>,
  relationships: RelationshipRecord[],
) {
  const relationNamesByPersonId = new Map<string, RelationNames>();

  peopleById.forEach((_person, personId) => {
    relationNamesByPersonId.set(personId, {
      parentNames: new Set(),
      childNames: new Set(),
      spouseNames: new Set(),
    });
  });

  relationships.forEach((relationship) => {
    if (relationship.type === 'parent-child') {
      const parent = peopleById.get(relationship.fromPersonId);
      const child = peopleById.get(relationship.toPersonId);
      if (!parent || !child) {
        return;
      }

      relationNamesByPersonId.get(child.id)?.parentNames.add(normalise(getDisplayName(parent)));
      relationNamesByPersonId.get(parent.id)?.childNames.add(normalise(getDisplayName(child)));
      return;
    }

    const left = peopleById.get(relationship.fromPersonId);
    const right = peopleById.get(relationship.toPersonId);
    if (!left || !right) {
      return;
    }

    relationNamesByPersonId.get(left.id)?.spouseNames.add(normalise(getDisplayName(right)));
    relationNamesByPersonId.get(right.id)?.spouseNames.add(normalise(getDisplayName(left)));
  });

  return relationNamesByPersonId;
}

function buildPersonMergeFacts(
  person: PersonRecord,
  tree: FamilyTree,
  relationNamesByPersonId: Map<string, RelationNames>,
): PersonMergeFacts {
  const displayName = getDisplayName(person);

  return {
    person,
    displayName,
    fullName: normalise(displayName),
    firstName: normalise(person.firstName),
    middleNames: new Set(tokenize(person.middleNames ?? '')),
    surnames: buildSurnameSet(person, tree.surnameVariantGroups),
    birthYear: getBirthYear(person),
    relations: relationNamesByPersonId.get(person.id) ?? {
      parentNames: new Set(),
      childNames: new Set(),
      spouseNames: new Set(),
    },
    birthPlace: normalise(person.birthPlace ?? ''),
    hometown: normalise(person.hometown ?? ''),
    clanName: normalise(person.clanName ?? ''),
    familyBranch: normalise(person.familyBranch ?? ''),
  };
}

function buildTreeMergeFacts(bundle: TreeBundle) {
  const peopleById = new Map(bundle.people.map((person) => [person.id, person]));
  const relationNamesByPersonId = buildRelationshipNamesByPersonId(peopleById, bundle.relationships);

  return bundle.people.map((person) => buildPersonMergeFacts(person, bundle.tree, relationNamesByPersonId));
}

function hasOverlap(left: Set<string>, right: Set<string>) {
  const smaller = left.size <= right.size ? left : right;
  const larger = left.size <= right.size ? right : left;
  for (const value of smaller) {
    if (larger.has(value)) {
      return true;
    }
  }
  return false;
}

function createSignal(label: string, weight: number, matched: boolean, detail: string): MergeMatchSignal {
  return { label, weight, matched, detail };
}

function comparePeople(source: PersonMergeFacts, target: PersonMergeFacts): MergePersonMatch {
  const sourcePerson = source.person;
  const targetPerson = target.person;
  const signals: MergeMatchSignal[] = [];

  signals.push(createSignal(
    'Full name',
    24,
    source.fullName === target.fullName || source.firstName === target.firstName,
    `${source.displayName} vs ${target.displayName}`,
  ));
  signals.push(createSignal(
    'Middle names',
    6,
    source.middleNames.size > 0 && target.middleNames.size > 0 && hasOverlap(source.middleNames, target.middleNames),
    `${sourcePerson.middleNames ?? 'Unknown'} vs ${targetPerson.middleNames ?? 'Unknown'}`,
  ));
  signals.push(createSignal(
    'Surname variants',
    18,
    hasOverlap(source.surnames, target.surnames),
    `${sourcePerson.lastName} vs ${targetPerson.lastName}`,
  ));
  signals.push(createSignal(
    'Gender',
    4,
    sourcePerson.gender !== 'unspecified' && sourcePerson.gender === targetPerson.gender,
    `${sourcePerson.gender} vs ${targetPerson.gender}`,
  ));
  signals.push(createSignal(
    'Birth year',
    10,
    source.birthYear !== null && target.birthYear !== null && Math.abs(source.birthYear - target.birthYear) <= 2,
    `${source.birthYear ?? 'Unknown'} vs ${target.birthYear ?? 'Unknown'}`,
  ));
  signals.push(createSignal(
    'Parents',
    12,
    hasOverlap(source.relations.parentNames, target.relations.parentNames),
    `${source.relations.parentNames.size} vs ${target.relations.parentNames.size} parent links`,
  ));
  signals.push(createSignal(
    'Spouse',
    10,
    hasOverlap(source.relations.spouseNames, target.relations.spouseNames),
    `${source.relations.spouseNames.size} vs ${target.relations.spouseNames.size} spouse links`,
  ));
  signals.push(createSignal(
    'Children',
    7,
    hasOverlap(source.relations.childNames, target.relations.childNames),
    `${source.relations.childNames.size} vs ${target.relations.childNames.size} child links`,
  ));
  signals.push(createSignal(
    'Birthplace / hometown',
    5,
    Boolean(sourcePerson.birthPlace && targetPerson.birthPlace && source.birthPlace === target.birthPlace)
    || Boolean(sourcePerson.hometown && targetPerson.hometown && source.hometown === target.hometown),
    `${sourcePerson.birthPlace || sourcePerson.hometown || 'Unknown'} vs ${targetPerson.birthPlace || targetPerson.hometown || 'Unknown'}`,
  ));
  signals.push(createSignal(
    'Clan / branch',
    4,
    Boolean(sourcePerson.clanName && targetPerson.clanName && source.clanName === target.clanName)
    || Boolean(sourcePerson.familyBranch && targetPerson.familyBranch && source.familyBranch === target.familyBranch),
    `${sourcePerson.clanName || sourcePerson.familyBranch || 'Unknown'} vs ${targetPerson.clanName || targetPerson.familyBranch || 'Unknown'}`,
  ));
  signals.push(createSignal(
    'Photos',
    4,
    sourcePerson.photos.length > 0 && targetPerson.photos.length > 0,
    `${sourcePerson.photos.length} vs ${targetPerson.photos.length} photos`,
  ));

  const baseScore = signals.reduce((sum, signal) => sum + (signal.matched ? signal.weight : 0), 0);
  const guidedQuestions = [
    {
      id: `same-person-${sourcePerson.id}-${targetPerson.id}`,
      prompt: `Is ${source.displayName} the same person as ${target.displayName}?`,
    },
    {
      id: `same-parent-${sourcePerson.id}-${targetPerson.id}`,
      prompt: `Do these two people belong to the same family branch or share the same parents?`,
    },
  ];

  const conflicts: MergeConflict[] = [];
  if (sourcePerson.birthDate && targetPerson.birthDate && sourcePerson.birthDate !== targetPerson.birthDate) {
    conflicts.push({
      matchId: `${sourcePerson.id}:${targetPerson.id}`,
      field: 'birthDate',
      sourceValue: sourcePerson.birthDate,
      targetValue: targetPerson.birthDate,
    });
  }
  if (sourcePerson.lastName && targetPerson.lastName && normalise(sourcePerson.lastName) !== normalise(targetPerson.lastName)) {
    conflicts.push({
      matchId: `${sourcePerson.id}:${targetPerson.id}`,
      field: 'surname',
      sourceValue: sourcePerson.lastName,
      targetValue: targetPerson.lastName,
    });
  }
  if (sourcePerson.hometown && targetPerson.hometown && source.hometown !== target.hometown) {
    conflicts.push({
      matchId: `${sourcePerson.id}:${targetPerson.id}`,
      field: 'hometown',
      sourceValue: sourcePerson.hometown,
      targetValue: targetPerson.hometown,
    });
  }

  return {
    id: `${sourcePerson.id}:${targetPerson.id}`,
    sourcePersonId: sourcePerson.id,
    targetPersonId: targetPerson.id,
    confidenceScore: Math.max(0, Math.min(99, baseScore)),
    confidenceLabel: getMatchStrengthLabel(baseScore),
    signals,
    guidedQuestions,
    conflicts,
  };
}

export type ActivePersonLink = { personId: string; treeId: string; treeName: string };

/**
 * A person can be linked to only one other tree at a time. Marks matches where either person
 * already has an active link, so they are shown with the reason and never selected.
 */
export function markLinkedMatches<T extends { sourcePersonId: string; targetPersonId: string }>(matches: T[], linked: Map<string, ActivePersonLink>): Array<T & { linkedElsewhere?: ActivePersonLink }> {
  return matches.map((match) => {
    const existing = linked.get(match.sourcePersonId) ?? linked.get(match.targetPersonId);
    if (!existing) {
      const { linkedElsewhere: _ignored, ...rest } = match as T & { linkedElsewhere?: ActivePersonLink };
      return rest as T;
    }
    return { ...match, linkedElsewhere: existing };
  });
}

export function buildMergePreview(source: TreeBundle, target: TreeBundle): MergePreview {
  const sourceFacts = buildTreeMergeFacts(source);
  const targetFacts = buildTreeMergeFacts(target);
  const matches = sourceFacts
    .flatMap((sourcePerson) => targetFacts.map((targetPerson) => comparePeople(sourcePerson, targetPerson)))
    .filter((match) => match.confidenceScore >= 35)
    .sort((left, right) => right.confidenceScore - left.confidenceScore)
    .slice(0, 25);

  return {
    sourceTree: {
      treeId: source.tree.id,
      treeName: source.tree.name,
      personCount: source.people.length,
    },
    targetTree: {
      treeId: target.tree.id,
      treeName: target.tree.name,
      personCount: target.people.length,
    },
    matches,
    duplicateCount: matches.filter((match) => match.confidenceScore >= 65).length,
    connectedRelationshipCount: matches.reduce((sum, match) => sum + match.signals.filter((signal) => signal.matched).length, 0),
    newBranchCount: Math.max(0, source.people.length - matches.length),
    conflicts: matches.flatMap((match) => match.conflicts),
    combinedAssetCount: source.people.reduce((sum, person) => sum + person.photos.length + person.lifeEvents.length, 0)
      + target.people.reduce((sum, person) => sum + person.photos.length + person.lifeEvents.length, 0),
  };
}

export type LikelyDuplicatePerson = {
  person: PersonRecord;
  score: number;
  matchedSignals: string[];
};

/**
 * Before a new person is saved: which people already in the tree look like the same person?
 * Reuses the merge scoring (name, surname variants, birth year, parents, spouse, children...).
 * Only people whose first or full name matches are considered, so a shared surname alone never warns;
 * the default threshold (42) is first name plus surname, and other shared facts rank matches higher.
 */
export function findLikelyDuplicatePeople(
  candidate: PersonRecord,
  people: PersonRecord[],
  relationships: RelationshipRecord[],
  options: { surnameVariantGroups?: SurnameVariantGroup[]; minScore?: number; limit?: number } = {},
): LikelyDuplicatePerson[] {
  const { surnameVariantGroups = [], minScore = 42, limit = 3 } = options;
  if (normalise(candidate.firstName).length < 2) return [];
  const peopleById = new Map(people.filter((person) => person.id !== candidate.id).map((person) => [person.id, person]));
  peopleById.set(candidate.id, candidate);
  const relationNames = buildRelationshipNamesByPersonId(peopleById, relationships);
  const tree = { surnameVariantGroups } as unknown as FamilyTree;
  const candidateFacts = buildPersonMergeFacts(candidate, tree, relationNames);

  return [...peopleById.values()]
    .filter((person) => person.id !== candidate.id)
    .map((person) => comparePeople(candidateFacts, buildPersonMergeFacts(person, tree, relationNames)))
    .filter((match) => match.signals[0]?.matched && match.confidenceScore >= minScore)
    .sort((left, right) => right.confidenceScore - left.confidenceScore || left.targetPersonId.localeCompare(right.targetPersonId))
    .slice(0, limit)
    .map((match) => ({
      person: peopleById.get(match.targetPersonId)!,
      score: match.confidenceScore,
      matchedSignals: match.signals.filter((signal) => signal.matched).map((signal) => signal.label),
    }));
}
