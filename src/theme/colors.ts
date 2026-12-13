import type { ThemeMode } from '@/src/types/book';

export interface AppThemeColors {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceSubtle: string;
  elevated: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryPressed: string;
  primaryMuted: string;
  primaryBorder: string;
  onPrimary: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  danger: string;
  dangerMuted: string;
  star: string;
  starInactive: string;
  tabBarBg: string;
  tabBarBorder: string;
  tabActivePill: string;
  tabActiveText: string;
  tabInactiveText: string;
  coverBadgeBg: string;
  coverBadgeText: string;
  backdropOverlay: string;
  inputBg: string;
  shadowColor: string;
}

export const DARK_COLORS: AppThemeColors = {
  mode: 'dark',
  bg: '#0E100F',
  surface: '#161918',
  surfaceSubtle: '#121514',
  elevated: '#1E2321',
  border: 'rgba(255, 255, 255, 0.06)',
  borderStrong: 'rgba(255, 255, 255, 0.12)',
  primary: '#34C386',
  primaryPressed: '#29A872',
  primaryMuted: 'rgba(52, 195, 134, 0.14)',
  primaryBorder: 'rgba(52, 195, 134, 0.25)',
  onPrimary: '#081B12',
  text: '#F4F6F5',
  textSecondary: '#9BA5A0',
  textMuted: '#68736E',
  danger: '#E86363',
  dangerMuted: 'rgba(232, 99, 99, 0.14)',
  star: '#34C386',
  starInactive: '#434E49',
  tabBarBg: '#131615',
  tabBarBorder: 'rgba(255, 255, 255, 0.06)',
  tabActivePill: 'rgba(52, 195, 134, 0.15)',
  tabActiveText: '#34C386',
  tabInactiveText: '#8A948F',
  coverBadgeBg: 'rgba(14, 16, 15, 0.80)',
  coverBadgeText: '#34C386',
  backdropOverlay: 'rgba(14, 16, 15, 0.72)',
  inputBg: '#151917',
  shadowColor: '#000000',
};

export const LIGHT_COLORS: AppThemeColors = {
  mode: 'light',
  bg: '#F9F7F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#F2EFE8',
  elevated: '#EAE6DD',
  border: 'rgba(22, 27, 24, 0.07)',
  borderStrong: 'rgba(22, 27, 24, 0.14)',
  primary: '#1F8A60',
  primaryPressed: '#17714E',
  primaryMuted: 'rgba(31, 138, 96, 0.11)',
  primaryBorder: 'rgba(31, 138, 96, 0.24)',
  onPrimary: '#FFFFFF',
  text: '#161B18',
  textSecondary: '#5E6862',
  textMuted: '#8B948F',
  danger: '#CF4040',
  dangerMuted: 'rgba(207, 64, 64, 0.10)',
  star: '#1F8A60',
  starInactive: '#CBC6BC',
  tabBarBg: '#FFFFFF',
  tabBarBorder: 'rgba(22, 27, 24, 0.07)',
  tabActivePill: 'rgba(31, 138, 96, 0.12)',
  tabActiveText: '#1F8A60',
  tabInactiveText: '#6F7973',
  coverBadgeBg: 'rgba(255, 255, 255, 0.92)',
  coverBadgeText: '#1F8A60',
  backdropOverlay: 'rgba(249, 247, 242, 0.82)',
  inputBg: '#F2EFE8',
  shadowColor: '#161B18',
};

export const FONTS = {
  serifMedium: 'Lora_500Medium',
  serifSemiBold: 'Lora_600SemiBold',
  serifBold: 'Lora_700Bold',
  headingMedium: 'PlusJakartaSans_500Medium',
  headingSemiBold: 'PlusJakartaSans_600SemiBold',
  headingBold: 'PlusJakartaSans_700Bold',
  headingExtraBold: 'PlusJakartaSans_800ExtraBold',
  bodyRegular: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
} as const;

export const LAYOUT = {
  screenPaddingX: 20, // Tuned for Pixel 8 Pro 412dp width
  sectionGap: 24,
} as const;
