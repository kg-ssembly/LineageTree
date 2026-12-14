import { Platform } from 'react-native';

/**
 * One shadow description for every platform. React Native Web has deprecated the
 * shadow* style props in favour of boxShadow; native keeps shadow* (iOS) and
 * elevation (Android).
 */
import { toBoxShadow, type ShadowSpec } from './shadow-values';

export { toBoxShadow, withAlpha, type ShadowSpec } from './shadow-values';

/**
 * One shadow description for every platform. React Native Web has deprecated the
 * shadow* style props in favour of boxShadow; native keeps shadow* (iOS) and
 * elevation (Android).
 */

export type ShadowStyle = {
  boxShadow?: string;
  shadowColor?: string;
  shadowOpacity?: number;
  shadowRadius?: number;
  shadowOffset?: { width: number; height: number };
  elevation?: number;
};

export function shadow(spec: ShadowSpec): ShadowStyle {
  if (Platform.OS === 'web') return { boxShadow: toBoxShadow(spec) };
  return {
    shadowColor: spec.color ?? '#000000',
    shadowOpacity: spec.opacity,
    shadowRadius: spec.radius,
    shadowOffset: { width: spec.x ?? 0, height: spec.y ?? 0 },
    elevation: spec.elevation ?? 0,
  };
}

export const noShadow: ShadowStyle = shadow({ opacity: 0, radius: 0 });
