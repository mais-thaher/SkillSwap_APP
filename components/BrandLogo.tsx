import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Brand } from '@/constants/brand';
import { BRAND_ASSETS } from '@/constants/brandAssets';

type Props = {
  size?: number;
  showLabel?: boolean;
  compact?: boolean;
  style?: ViewStyle;
};

export function BrandLogo({ size = 56, showLabel = true, compact = false, style }: Props) {
  const iconSize = compact ? Math.max(36, Math.round(size * 0.72)) : size;

  return (
    <View style={[styles.root, compact && styles.compact, style]}>
      <View style={[styles.iconWrap, { width: iconSize + 12, height: iconSize + 12, borderRadius: (iconSize + 12) / 2 }]}>
        <Image source={BRAND_ASSETS.iconSquare} style={{ width: iconSize, height: iconSize, borderRadius: iconSize * 0.25 }} contentFit="cover" />
      </View>
      {showLabel ? (
        <View style={styles.textWrap}>
          <Text style={[styles.name, compact && styles.nameCompact]}>SkillSwap</Text>
          <Text style={styles.tagline}>Learn, share, and grow together</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  compact: {
    gap: 10,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Brand.white,
    borderWidth: 1,
    borderColor: Brand.slate200,
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  textWrap: {
    flexShrink: 1,
  },
  name: {
    fontSize: 24,
    fontWeight: '900',
    color: Brand.slate950,
    letterSpacing: -0.3,
  },
  nameCompact: {
    fontSize: 20,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '700',
    color: Brand.slate500,
    marginTop: 1,
  },
});