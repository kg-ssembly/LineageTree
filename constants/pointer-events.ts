import { StyleSheet } from 'react-native';

/**
 * pointerEvents as styles. React Native Web deprecates the pointerEvents prop, and it
 * only honours style.pointerEvents from StyleSheet.create: an inline { pointerEvents }
 * object is silently dropped on web (so a 'box-none' overlay would swallow every click).
 * Always use these instead of writing pointerEvents inline.
 */
export const pointerEvents = StyleSheet.create({
  none: { pointerEvents: 'none' },
  boxNone: { pointerEvents: 'box-none' },
  boxOnly: { pointerEvents: 'box-only' },
  auto: { pointerEvents: 'auto' },
});
