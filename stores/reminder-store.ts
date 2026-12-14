import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const STORAGE_KEY = 'lineagetree-birthday-reminders';

interface ReminderState {
  birthdayRemindersEnabled: boolean;
  hydrated: boolean;
  setBirthdayRemindersEnabled: (enabled: boolean) => Promise<void>;
  hydrate: () => Promise<void>;
}

/** Device-local opt-in for birthday notifications (off by default). */
export const useReminderStore = create<ReminderState>((set, get) => ({
  birthdayRemindersEnabled: false,
  hydrated: false,
  setBirthdayRemindersEnabled: async (enabled) => {
    set({ birthdayRemindersEnabled: enabled });
    try {
      await AsyncStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    } catch {
      // Keep the in-memory choice when storage is unavailable.
    }
  },
  hydrate: async () => {
    if (get().hydrated) return;
    try {
      set({ birthdayRemindersEnabled: (await AsyncStorage.getItem(STORAGE_KEY)) === 'on' });
    } finally {
      set({ hydrated: true });
    }
  },
}));
