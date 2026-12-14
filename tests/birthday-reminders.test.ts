import test from 'node:test';
import assert from 'node:assert/strict';
import { planBirthdayReminders } from '../components/birthday-reminders';

const person = (id: string, birthDate: string, extra: Record<string, unknown> = {}) => ({ id, firstName: id, lastName: 'Ndlovu', birthDate, deathDate: '', lifeStatus: 'living' as const, ...extra });

test('upcoming birthdays of living people, soonest first, at 9:00 local time', () => {
  const now = new Date(2026, 11, 14, 12, 0); // 14 Dec 2026, noon
  const plan = planBirthdayReminders([
    person('later', '1960-03-01'),
    person('soon', '1990-12-20'),
    person('today-passed', '1980-12-14'),
    person('deceased', '1950-12-25', { deathDate: '2001' }),
    person('year-only', '1970'),
  ], now);
  assert.deepEqual(plan.map((entry) => entry.personId), ['soon', 'later', 'today-passed']);
  assert.equal(plan[0].fireAt.getHours(), 9);
  assert.equal(plan[0].turning, 36);
  assert.equal(plan[2].fireAt.getFullYear(), 2027, 'a birthday earlier today moves to next year');
});

test('29 February falls back to 28 February outside leap years, and the limit applies', () => {
  const now = new Date(2026, 0, 1);
  const [leap] = planBirthdayReminders([person('leap', '2000-02-29')], now);
  assert.equal(leap.fireAt.getMonth(), 1);
  assert.equal(leap.fireAt.getDate(), 28);
  const many = Array.from({ length: 80 }, (_, index) => person(`p${index}`, `1990-${String((index % 12) + 1).padStart(2, '0')}-10`));
  assert.equal(planBirthdayReminders(many, now).length, 50);
});
