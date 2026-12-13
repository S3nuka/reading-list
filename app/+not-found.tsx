import { Link } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';

export default function NotFoundScreen() {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Text style={[styles.title, { color: colors.text }]}>Screen not found</Text>
      <Text style={[styles.sub, { color: colors.textSecondary }]}>
        This page doesn’t exist in Reading List.
      </Text>
      <Link href="/" asChild>
        <Pressable style={[styles.btn, { backgroundColor: colors.primary }]}>
          <Text style={[styles.btnText, { color: colors.onPrimary }]}>Back to Library</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: 20,
  },
  sub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  btn: {
    marginTop: 8,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  btnText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14,
  },
});
