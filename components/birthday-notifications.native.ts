import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { BirthdayReminder } from './birthday-reminders';

export const BIRTHDAY_REMINDERS_SUPPORTED = true;
const CHANNEL_ID = 'birthdays';
const KIND = 'birthday-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function requestBirthdayReminderPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: 'Birthdays', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** Removes only this app's birthday reminders, leaving any other scheduled notifications. */
export async function cancelBirthdayReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter((request) => request.content.data?.kind === KIND)
    .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)));
}

/** Replaces the scheduled birthday reminders with this plan. Returns how many were scheduled. */
export async function scheduleBirthdayReminders(reminders: BirthdayReminder[], text: (reminder: BirthdayReminder) => { title: string; body: string }) {
  await cancelBirthdayReminders();
  for (const reminder of reminders) {
    const { title, body } = text(reminder);
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { kind: KIND, personId: reminder.personId } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.fireAt, channelId: CHANNEL_ID },
    });
  }
  return reminders.length;
}
