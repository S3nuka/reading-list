import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';

const FALLBACK_GRADIENTS: Array<[string, string]> = [
  ['#163529', '#0E1F18'],
  ['#1E2D3B', '#111A22'],
  ['#2E2538', '#17121D'],
  ['#33281E', '#1A140E'],
  ['#193330', '#0D1C1A'],
  ['#2A2E25', '#151813'],
];

function hashTitle(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

interface BookCoverProps {
  uri?: string | null;
  title: string;
  author?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  borderRadius?: number;
  style?: ViewStyle;
  compact?: boolean;
}

export function BookCover({
  uri,
  title,
  author,
  width,
  height,
  aspectRatio,
  borderRadius = 12,
  style,
  compact = false,
}: BookCoverProps) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState(false);

  const gradient = useMemo(() => {
    return FALLBACK_GRADIENTS[hashTitle(title || 'Book') % FALLBACK_GRADIENTS.length];
  }, [title]);

  const sizeStyle: ViewStyle = {
    width: width ?? '100%',
    ...(height ? { height } : { aspectRatio: aspectRatio ?? 2 / 3 }),
    borderRadius,
  };

  if (uri && !failed) {
    return (
      <View
        style={[
          styles.frame,
          sizeStyle,
          { backgroundColor: colors.elevated },
          style,
        ]}>
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.frame,
        sizeStyle,
        style,
      ]}>
      <LinearGradient colors={gradient} style={styles.placeholder}>
        <View style={styles.spineLine} />
        <View style={styles.placeholderInner}>
          <Text
            style={[
              styles.placeholderTitle,
              compact && styles.placeholderTitleCompact,
            ]}
            numberOfLines={compact ? 3 : 4}>
            {title}
          </Text>
          {!compact && author ? (
            <Text style={styles.placeholderAuthor} numberOfLines={2}>
              {author}
            </Text>
          ) : null}
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
  },
  placeholder: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10,
  },
  spineLine: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  placeholderInner: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 6,
    gap: 4,
  },
  placeholderTitle: {
    color: '#F2F7F4',
    fontFamily: FONTS.headingBold,
    fontSize: 13,
    lineHeight: 17,
  },
  placeholderTitleCompact: {
    fontSize: 9,
    lineHeight: 12,
  },
  placeholderAuthor: {
    color: 'rgba(242, 247, 244, 0.65)',
    fontFamily: FONTS.bodyRegular,
    fontSize: 10,
  },
});
