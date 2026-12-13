import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';

type TabBarPropFn = NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>;
type FloatingTabBarProps = Parameters<TabBarPropFn>[0];

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_META: Record<
  string,
  { label: string; icon: IconName; activeIcon: IconName }
> = {
  index: {
    label: 'Library',
    icon: 'library-outline',
    activeIcon: 'library',
  },
  stats: {
    label: 'Stats',
    icon: 'bar-chart-outline',
    activeIcon: 'bar-chart',
  },
  discover: {
    label: 'Discover',
    icon: 'compass-outline',
    activeIcon: 'compass',
  },
  settings: {
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
};

export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets: tabInsets,
}: FloatingTabBarProps) {
  const { colors } = useAppTheme();
  const safeInsets = useSafeAreaInsets();
  const bottomInset = tabInsets?.bottom ?? safeInsets.bottom;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.tabBarBorder,
          paddingBottom: Math.max(bottomInset, 12) + 4,
        },
      ]}>
      {state.routes.map((route, index) => {
        const meta = TAB_META[route.name];
        if (!meta) return null;

        const { options } = descriptors[route.key];
        const isFocused = state.index === index;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {});
            }
            navigateToTab(route.key);
          }
        };

        const onLongPress = () => {
          emitter.emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        const tint = isFocused ? colors.tabActiveText : colors.tabInactiveText;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? meta.label}
            onPress={onPress}
            onLongPress={onLongPress}
            style={styles.tabSlot}>
            <View
              style={[
                styles.tabPill,
                isFocused && { backgroundColor: colors.tabActivePill },
              ]}>
              <Ionicons
                name={isFocused ? meta.activeIcon : meta.icon}
                size={20}
                color={tint}
              />
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: tint,
                    fontFamily: isFocused ? FONTS.bodySemiBold : FONTS.bodyMedium,
                  },
                ]}
                numberOfLines={1}>
                {meta.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export const TAB_BAR_CLEARANCE = 32;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 12,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 999,
    gap: 3,
    minWidth: 72,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.15,
  },
});
