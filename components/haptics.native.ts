import * as Haptics from 'expo-haptics';

/** A light confirmation tap when a change is saved. Never throws. */
export function hapticSuccess() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

/** A soft tick for picking something (a drop target, a placeholder). */
export function hapticSelection() {
  void Haptics.selectionAsync().catch(() => undefined);
}
