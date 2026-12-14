import type { PersonRecord, PersonLifeEventType } from './dto/person';

/** Life events worth marking on the timeline bar. */
export type TimelineEventKind = 'birth' | 'marriage' | 'move' | 'death' | 'milestone';

export interface TimelineEvent {
  year: number;
  kind: TimelineEventKind;
  personId: string;
  title: string;
}

export type LifeStateInYear = 'alive' | 'not-born' | 'passed' | 'unknown';

const YEAR_PATTERN = /^~?(\d{4})/;

/** The year of a genealogy date ("1950", "~1950" or "1950-04-12"), or null when there is none. */
export function dateYear(value: string | undefined): number | null {
  const match = YEAR_PATTERN.exec((value ?? '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  return year > 0 ? year : null;
}

/** Whether a person was alive in a year, judged only from the dates that are recorded. */
export function lifeStateInYear(person: Pick<PersonRecord, 'birthDate' | 'deathDate'>, year: number): LifeStateInYear {
  const born = dateYear(person.birthDate);
  const died = dateYear(person.deathDate);
  if (born !== null && year < born) return 'not-born';
  if (died !== null && year > died) return 'passed';
  if (born === null && died === null) return 'unknown';
  return 'alive';
}

/** People to fade out for a year: those not yet born or already gone. People with no dates stay visible. */
export function fadedIdsForYear(people: Array<Pick<PersonRecord, 'id' | 'birthDate' | 'deathDate'>>, year: number): Set<string> {
  const ids = new Set<string>();
  people.forEach((person) => {
    const state = lifeStateInYear(person, year);
    if (state === 'not-born' || state === 'passed') ids.add(person.id);
  });
  return ids;
}

const EVENT_KINDS: Partial<Record<PersonLifeEventType, TimelineEventKind>> = {
  married: 'marriage',
  moved: 'move',
  death: 'death',
  graduated: 'milestone',
  retired: 'milestone',
  milestone: 'milestone',
};

/** Births, marriages, moves, milestones and deaths that have a year, oldest first. */
export function timelineEvents(people: PersonRecord[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  people.forEach((person) => {
    const born = dateYear(person.birthDate);
    if (born !== null) events.push({ year: born, kind: 'birth', personId: person.id, title: '' });
    const died = dateYear(person.deathDate);
    let deathListed = false;
    (person.lifeEvents ?? []).forEach((event) => {
      const kind = EVENT_KINDS[event.type];
      const year = dateYear(event.date);
      if (!kind || year === null) return;
      if (kind === 'death') deathListed = true;
      events.push({ year, kind, personId: person.id, title: event.title ?? '' });
    });
    if (died !== null && !deathListed) events.push({ year: died, kind: 'death', personId: person.id, title: '' });
  });
  return events.sort((a, b) => a.year - b.year || a.kind.localeCompare(b.kind));
}

/** The span the slider covers: the earliest recorded year to the latest year or this year. */
export function timelineRange(events: TimelineEvent[], currentYear: number): { min: number; max: number } | null {
  if (!events.length) return null;
  const min = events[0].year;
  const max = Math.max(currentYear, events[events.length - 1].year);
  return { min, max: Math.max(max, min + 1) };
}

/** Clamp and round a slider position (0..1) to a year inside the range. */
export function yearAtFraction(range: { min: number; max: number }, fraction: number): number {
  const clamped = Math.min(1, Math.max(0, fraction));
  return Math.round(range.min + clamped * (range.max - range.min));
}

export function fractionForYear(range: { min: number; max: number }, year: number): number {
  return Math.min(1, Math.max(0, (year - range.min) / (range.max - range.min)));
}

/** Group events into marker buckets so a long history does not draw thousands of ticks. */
export function eventMarkers(events: TimelineEvent[], range: { min: number; max: number }, buckets = 60): Array<{ fraction: number; kind: TimelineEventKind; count: number; year: number }> {
  const byBucket = new Map<string, { fraction: number; kind: TimelineEventKind; count: number; year: number }>();
  events.forEach((event) => {
    const bucket = Math.round(fractionForYear(range, event.year) * buckets);
    const key = `${bucket}:${event.kind}`;
    const existing = byBucket.get(key);
    if (existing) existing.count += 1;
    else byBucket.set(key, { fraction: bucket / buckets, kind: event.kind, count: 1, year: event.year });
  });
  return [...byBucket.values()].sort((a, b) => a.fraction - b.fraction);
}

/** The events that happened in exactly this year, for the caption under the slider. */
export function eventsInYear(events: TimelineEvent[], year: number): TimelineEvent[] {
  return events.filter((event) => event.year === year);
}
