import { useEffect, useRef } from 'react';
import { cancelBirthdayReminders, scheduleBirthdayReminders, BIRTHDAY_REMINDERS_SUPPORTED } from '../components/birthday-notifications';
import { planBirthdayReminders } from '../components/birthday-reminders';
import { I18N_KEYS as K } from '../i18n/keys';
import { registerSessionCleanup } from '../stores/session-cleanup';
import { useReminderStore } from '../stores/reminder-store';
import { useTreeStore } from '../stores/tree-store';
import { useI18n } from './use-i18n';

// Signing out must not leave other people's birthdays scheduled on the device.
registerSessionCleanup(async () => {
  await cancelBirthdayReminders().catch(() => undefined);
});

/** Keeps native birthday notifications in step with the selected tree while reminders are on. */
export function useBirthdayReminders() {
  const { t } = useI18n();
  const enabled = useReminderStore((state) => state.birthdayRemindersEnabled);
  const hydrate = useReminderStore((state) => state.hydrate);
  const people = useTreeStore((state) => state.people);
  const lastSignature = useRef<string | null>(null);

  useEffect(() => { void hydrate(); }, [hydrate]);

  useEffect(() => {
    if (!BIRTHDAY_REMINDERS_SUPPORTED) return;
    if (!enabled) {
      if (lastSignature.current !== 'off') void cancelBirthdayReminders().catch(() => undefined);
      lastSignature.current = 'off';
      return;
    }
    const plan = planBirthdayReminders(people, new Date());
    const signature = plan.map((reminder) => `${reminder.personId}@${reminder.fireAt.getTime()}:${reminder.name}`).join('|');
    if (signature === lastSignature.current) return;
    lastSignature.current = signature;
    void scheduleBirthdayReminders(plan, (reminder) => ({
      title: t(K.reminders.title, { name: reminder.name }),
      body: reminder.turning ? t(K.reminders.bodyTurning, { name: reminder.name, age: reminder.turning }) : t(K.reminders.body, { name: reminder.name }),
    })).catch(() => { lastSignature.current = null; });
  }, [enabled, people, t]);
}
