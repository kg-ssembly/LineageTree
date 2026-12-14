import { StyleSheet } from 'react-native';
import { noShadow } from '../../../constants/shadow';

export function getFamilyMemberCardStyle(
  theme: { colors: { outlineVariant: string; surface: string } },
  backgroundColor?: string,
) {
  return {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.outlineVariant,
    backgroundColor: backgroundColor ?? theme.colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 14,
    ...noShadow,
  } as const;
}
