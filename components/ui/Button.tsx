import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { Brand } from '@/constants/brand';

type Variant = 'primary' | 'secondary' | 'outline';
type Size = 'sm' | 'md' | 'lg';

type Props = {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  style,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'outline' && styles.outline,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'outline' ? Brand.indigo600 : '#fff'} />
      ) : (
        <Text
          style={[
            styles.text,
            variant === 'outline' && styles.outlineText,
            size === 'sm' && styles.textSm,
            size === 'lg' && styles.textLg,
          ]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  sm: { paddingVertical: 10, paddingHorizontal: 16 },
  md: { paddingVertical: 13, paddingHorizontal: 22 },
  lg: { paddingVertical: 16, paddingHorizontal: 30 },
  primary: { backgroundColor: Brand.indigo600 },
  secondary: { backgroundColor: '#4b5563' },
  outline: {
    backgroundColor: Brand.white,
    borderWidth: 2,
    borderColor: Brand.slate200,
  },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.9 },
  text: { color: '#fff', fontWeight: '800', fontSize: 15 },
  textSm: { fontSize: 12 },
  textLg: { fontSize: 16 },
  outlineText: { color: Brand.slate900 },
});
