// Web has no local scheduled notifications; birthdays show in "Days that matter" on Home instead.
import type { BirthdayReminder } from './birthday-reminders';

export const BIRTHDAY_REMINDERS_SUPPORTED = false;

export async function requestBirthdayReminderPermission() {
  return false;
}

export async function scheduleBirthdayReminders(_reminders: BirthdayReminder[], _text: (reminder: BirthdayReminder) => { title: string; body: string }) {
  return 0;
}

export async function cancelBirthdayReminders() {}
