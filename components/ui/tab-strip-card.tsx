import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Surface, useTheme } from 'react-native-paper';
import { noShadow, shadow } from '../../constants/shadow';

type TabStripCardProps = {
  children: ReactNode;
  nested?: boolean;
  elevation?: 0 | 1 | 2 | 3 | 4 | 5;
  style?: any;
};

export function TabStripCard({ children, nested = false, elevation = 0, style }: TabStripCardProps) {
  const theme = useTheme();

  return (
    <Surface
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
        nested ? styles.nestedCard : null,
        nested ? { borderColor: theme.colors.outlineVariant } : null,
        style,
      ]}
      elevation={nested ? 0 : elevation}
    >
      {children}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    marginTop: 8,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    ...shadow({ color: '#1F2C1B', opacity: 0.02, radius: 12, y: 4, elevation: 0 }),
  },
  nestedCard: {
    ...noShadow,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
