import { Pressable, StyleSheet, View } from 'react-native';
import {
  Icon, Text, useTheme
} from 'react-native-paper';
import type { PersonRecord } from './dto/person';
import { formatPersonDate } from './dto/person';
import { useI18n } from '../hooks/use-i18n';
import { PersonPortrait } from './ui/person-portrait';
import { formatPersonName } from './person-form-model';
import { I18N_KEYS as K } from '../i18n/keys';

export const entryStyles = StyleSheet.create({
  section: { gap: 10 },
  panel: { padding: 14, borderRadius: 16, gap: 10 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  helper: { lineHeight: 19 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, borderWidth: 1, minHeight: 72 },
  memberText: { flex: 1, minWidth: 0, gap: 3 },
  name: { lineHeight: 21 },
  textAction: { alignSelf: 'flex-start', marginLeft: -8 },
  actionLabel: { fontSize: 13, lineHeight: 18 },
});

export function ExistingMemberChoice({ person, onPress, accessibilityLabel, disabled = false }: {
  person: PersonRecord; onPress: () => void; accessibilityLabel: string; disabled?: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const details = [person.birthDate ? formatPersonDate(person.birthDate) : '', person.birthPlace].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [entryStyles.memberRow, { backgroundColor: pressed ? theme.colors.surfaceVariant : theme.colors.surface, borderColor: theme.colors.outlineVariant, opacity: disabled ? 0.5 : 1 }]}>
    <PersonPortrait person={person} size={44} />
    <View style={entryStyles.memberText}>
      <Text variant="titleSmall" style={entryStyles.name}>{formatPersonName(person)}</Text>
      {details ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>{details}</Text> : null}
      <Text variant="labelMedium" style={{ color: theme.colors.primary }}>{t(K.ui.reviewConnection)}</Text>
    </View>
    <Icon source="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
  </Pressable>;
}
