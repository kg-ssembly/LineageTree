import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, useTheme } from 'react-native-paper';

/**
 * A label that looks like a compact Paper Chip but is plain text, not a button.
 * Use it for status labels inside pressable rows and cards: Paper renders every
 * Chip as a <button> on web, even without onPress, and a button inside a button
 * is invalid HTML (React warns, and screen readers announce nonsense).
 */
export function StatusBadge({ children, icon, compact = true, selected = false, style, textStyle, accessibilityLabel }: {
  children: React.ReactNode;
  icon?: string;
  compact?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const color = theme.colors.onSecondaryContainer;
  // Same measurements as a flat MD3 Paper Chip (compact or regular), so swapping one for the other keeps the look.
  const spacing = compact ? 6 : 8;
  const leading = selected || icon;
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[styles.badge, leading ? styles.withIcon : null, { backgroundColor: theme.colors.secondaryContainer }, style]}
    >
      {selected ? <MaterialCommunityIcons name="check" size={18} color={color} /> : null}
      {icon ? <MaterialCommunityIcons name={icon as never} size={18} color={color} /> : null}
      <Text
        variant="labelLarge"
        numberOfLines={1}
        style={[styles.label, { color, marginLeft: leading ? spacing : spacing * 2, marginRight: spacing * 2 }, textStyle]}
      >
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 8, flexShrink: 1 },
  withIcon: { paddingLeft: 8 },
  label: { flexShrink: 1, marginVertical: 6 },
});
