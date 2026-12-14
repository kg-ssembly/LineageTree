import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Divider, Icon, Text, useTheme } from 'react-native-paper';
import { SectionCard } from '../../../../../components';
import type { PersonRecord } from '../../../../../components/dto/person';
import { formatPersonName } from '../../../../../components/person-formatting';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

export type NextStepInfo = {
  title: string;
  buttonLabel: string;
  action: () => void;
  onHide?: () => void;
};

export type UpcomingOccasion = {
  person: PersonRecord;
  next: Date;
  daysUntil: number;
  birthday: boolean;
  title: string;
};

type ComingUpCardProps = {
  occasion: UpcomingOccasion | undefined;
  onOpenOccasions: () => void;
  nextStep?: NextStepInfo | null;
};

export function describeDaysUntil(daysUntil: number, t: (key: string, params?: Record<string, string | number>) => string) {
  if (daysUntil <= 0) return t(K.dashboard.today);
  if (daysUntil === 1) return t(K.dashboard.tomorrow);
  return t(K.dashboard.inDays, { count: daysUntil });
}

/** One side card: the next family occasion and, when useful, one next step. */
export function ComingUpCard({ occasion, onOpenOccasions, nextStep }: ComingUpCardProps) {
  const theme = useTheme();
  const { t, language } = useI18n();
  return (
    <SectionCard style={styles.card}>
      <View style={styles.header}>
        <Icon source="calendar-heart" size={20} color={theme.colors.primary} />
        <Text variant="titleMedium">{t(K.dashboard.daysThatMatter)}</Text>
      </View>
      {occasion ? (
        <View style={styles.block}>
          <Text variant="titleSmall">
            {occasion.birthday ? t(K.dashboard.personsBirthday, { name: formatPersonName(occasion.person) }) : occasion.title}
          </Text>
          {!occasion.birthday ? <Text>{formatPersonName(occasion.person)}</Text> : null}
          <Text style={{ color: theme.colors.onSurfaceVariant }}>
            {occasion.next.toLocaleDateString(language, { month: 'long', day: 'numeric' })} · {describeDaysUntil(occasion.daysUntil, t)}
          </Text>
        </View>
      ) : <Text style={{ color: theme.colors.onSurfaceVariant }}>{t(K.dashboard.noOccasionsSoon)}</Text>}
      <Button mode="text" icon="chevron-right" contentStyle={styles.linkContent} style={styles.link} onPress={onOpenOccasions}>
        {t(K.dashboard.familyOccasions)}
      </Button>
      {nextStep ? (
        <>
          <Divider />
          <View style={styles.block}>
            <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.dashboard.oneUsefulNextStep)}</Text>
            <Text variant="titleSmall">{nextStep.title}</Text>
          </View>
          <View style={styles.actions}>
            <Button mode="outlined" onPress={nextStep.action}>{nextStep.buttonLabel}</Button>
            {nextStep.onHide ? <Button onPress={nextStep.onHide}>{t(K.dashboard.notNow)}</Button> : null}
          </View>
        </>
      ) : null}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  block: { gap: 4 },
  link: { alignSelf: 'flex-start' },
  linkContent: { flexDirection: 'row-reverse' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
