import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { SectionCard } from '../../../../../components';
import { useI18n } from '../../../../../hooks/use-i18n';
import { I18N_KEYS as K } from '../../../../../i18n/keys';

export type SetupChecklistItem = { id: string; title: string; description?: string; done?: boolean; action: () => void };

/**
 * Setup / empty-tree hero: exactly one primary action, then the remaining steps as a compact
 * list. Replaces the competing "Complete your tree", "Next recommended action", "Setup wizard"
 * and "One useful next step" cards while a tree is being started.
 */
export function SetupChecklistCard({ primary, items }: { primary: SetupChecklistItem; items: SetupChecklistItem[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  const all = [primary, ...items];
  const doneCount = all.filter(item => item.done).length;
  const others = items.filter(item => item.id !== primary.id);
  return (
    <SectionCard elevation={0} backgroundColor={theme.colors.primaryContainer} style={styles.card}>
      <View style={styles.header}>
        <Text variant="labelLarge">{t(K.dashboard.getYourTreeStarted)}</Text>
        {all.length > 1 ? <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.dashboard.stepsDoneCount, { done: doneCount, total: all.length })}</Text> : null}
      </View>
      <Text variant="headlineSmall" style={{ color: theme.colors.onPrimaryContainer }}>{primary.title}</Text>
      {primary.description ? <Text style={{ color: theme.colors.onPrimaryContainer }}>{primary.description}</Text> : null}
      <Button mode="contained" style={styles.primaryButton} onPress={primary.action}>{primary.title}</Button>
      {others.length ? (
        <View style={styles.list}>
          <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>{t(K.dashboard.alsoToDo)}</Text>
          {others.map(item => (
            <Button
              key={item.id}
              mode="text"
              icon={() => <Icon source={item.done ? 'check-circle' : 'circle-outline'} size={18} color={item.done ? theme.colors.primary : theme.colors.onSurfaceVariant} />}
              disabled={item.done}
              onPress={item.action}
              style={styles.listItem}
              contentStyle={styles.listItemContent}
            >
              {item.title}
            </Button>
          ))}
        </View>
      ) : null}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 24, gap: 12, flexGrow: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  primaryButton: { alignSelf: 'flex-start' },
  list: { gap: 2, marginTop: 4 },
  listItem: { alignSelf: 'flex-start' },
  listItemContent: { justifyContent: 'flex-start' },
});
