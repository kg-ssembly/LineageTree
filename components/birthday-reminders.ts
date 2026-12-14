// Plans local birthday notifications: the next birthdays of living family members.
// Pure, so it is tested without a device. The scheduling lives in birthday-notifications(.native).ts.
import type { PersonRecord } from './dto/person';

export type BirthdayReminder = {
  personId: string;
  name: string;
  /** Local time the reminder fires (the birthday, at `hour`). */
  fireAt: Date;
  /** Age they turn, when the birth year is known. */
  turning: number | null;
};

/** iOS keeps at most 64 pending local notifications per app; stay well under it. */
export const MAX_BIRTHDAY_REMINDERS = 50;

export function planBirthdayReminders(
  people: Pick<PersonRecord, 'id' | 'firstName' | 'lastName' | 'birthDate' | 'deathDate' | 'lifeStatus'>[],
  now: Date,
  { hour = 9, daysAhead = 366, limit = MAX_BIRTHDAY_REMINDERS }: { hour?: number; daysAhead?: number; limit?: number } = {},
): BirthdayReminder[] {
  const horizon = now.getTime() + daysAhead * 86_400_000;
  const reminders: BirthdayReminder[] = [];
  for (const person of people) {
    if (person.deathDate || person.lifeStatus === 'deceased') continue;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(person.birthDate ?? '');
    if (!match) continue; // a month and day are needed
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    let fireAt = birthdayInYear(now.getFullYear(), month, day, hour);
    if (fireAt.getTime() <= now.getTime()) fireAt = birthdayInYear(now.getFullYear() + 1, month, day, hour);
    if (fireAt.getTime() > horizon) continue;
    const name = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
    reminders.push({ personId: person.id, name, fireAt, turning: year > 1800 ? fireAt.getFullYear() - year : null });
  }
  return reminders
    .sort((left, right) => left.fireAt.getTime() - right.fireAt.getTime() || left.personId.localeCompare(right.personId))
    .slice(0, limit);
}

/** 29 February birthdays are celebrated on 28 February in other years. */
function birthdayInYear(year: number, month: number, day: number, hour: number) {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const safeDay = month === 2 && day === 29 && !isLeap ? 28 : day;
  return new Date(year, month - 1, safeDay, hour, 0, 0, 0);
}
