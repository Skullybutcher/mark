import type { TextStyle } from 'react-native';

export type ThemeMode = 'dark' | 'light';
export type AppearanceMode = ThemeMode | 'system';

export const sharedColors = {
  likeActive: '#E53935',
  scrim: '#0A0A0A',
  onBackdrop: '#FFFFFF',
  onBackdropMuted: '#B8B8B8',
} as const;

export const themes = {
  dark: {
    mode: 'dark' as const,
    primary: '#FFFFFF',
    onPrimary: '#0A0A0A',
    surface: '#0A0A0A',
    onSurface: '#FFFFFF',
    surfaceCard: '#141414',
    onSurfaceCard: '#FFFFFF',
    surfaceMuted: '#242424',
    onSurfaceMuted: '#9A9A9A',
    onSurfaceVariant: '#9A9A9A',
    outline: '#242424',
    likeActive: sharedColors.likeActive,
    scrim: sharedColors.scrim,
    // Frosted overlays & Liquid Glass navbar tokens
    statusPillBg: 'rgba(10, 10, 10, 0.70)',
    glassBg: 'rgba(15, 15, 15, 0.72)',
    glassBorder: 'rgba(255, 255, 255, 0.18)',
    inactiveIcon: 'rgba(255, 255, 255, 0.65)',
  },
  light: {
    mode: 'light' as const,
    primary: '#0A0A0A',
    onPrimary: '#FFFFFF',
    surface: '#FFFFFF',
    onSurface: '#0A0A0A',
    surfaceCard: '#F5F5F5',
    onSurfaceCard: '#0A0A0A',
    surfaceMuted: '#E5E5E5',
    onSurfaceMuted: '#666666',
    onSurfaceVariant: '#666666',
    outline: '#E5E5E5',
    likeActive: sharedColors.likeActive,
    scrim: sharedColors.scrim,
    // Frosted overlays & Liquid Glass navbar tokens
    statusPillBg: 'rgba(255, 255, 255, 0.70)',
    glassBg: 'rgba(255, 255, 255, 0.78)',
    glassBorder: 'rgba(0, 0, 0, 0.10)',
    inactiveIcon: 'rgba(10, 10, 10, 0.55)',
  },
} as const;

export type AppTheme = (typeof themes)[ThemeMode];

export const typography = {
  headlineLg: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.44,
  },
  headlineMd: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.36,
  },
  titleSm: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.3,
  },
  bodyMd: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.14,
  },
  labelMd: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0,
  },
  caption: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 15,
  },
  labelSm: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.22,
  },
} satisfies Record<string, TextStyle>;

export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const spacing = {
  gutterXs: 4,
  gutterSm: 8,
  gutterMd: 12,
  gutterLg: 16,
  gutterXl: 24,
  pageMargin: 16,
  cardGap: 16,
  tabBarClearance: 110, // Bottom inset for FlashList behind the floating LiquidSplitTabBar
} as const;

export const radius = {
  ratingCell: 6,
  sm: 8,
  default: 12,
  md: 14,
  lg: 16,
  full: 9999,
} as const;

export const elevation = {
  ratingUnderline: 3,
  borderWidth: 1, // Flat planar hairline outlines; zero drop shadows
  backdropAspectRatio: 16 / 9,
} as const;

export const motion = {
  stateChange: {
    duration: 150,
    delay: 0,
    bezier: [0.2, 0, 0, 1] as const, // Use with Reanimated Easing.bezier(...motion.stateChange.bezier)
  },
  cardPress: {
    duration: 120,
    delay: 0,
    scale: 0.985,
  },
} as const;

export const episodeRatingTiers = [
  { key: 'awesome', label: 'Awesome', minimum: 9 },
  { key: 'great', label: 'Great', minimum: 8 },
  { key: 'good', label: 'Good', minimum: 7 },
  { key: 'average', label: 'Average', minimum: 6 },
  { key: 'bad', label: 'Bad', minimum: 5 },
  { key: 'garbage', label: 'Garbage', minimum: 0 },
] as const;

export const episodeRatingPalette = {
  dark: {
    awesome: { fill: 'hsl(153, 51%, 25%)', text: 'hsl(145, 43%, 94%)' },
    great: { fill: 'hsl(153, 52%, 43%)', text: 'hsl(155, 40%, 9%)' },
    good: { fill: 'hsl(46, 66%, 57%)', text: 'hsl(43, 44%, 9%)' },
    average: { fill: 'hsl(30, 68%, 49%)', text: 'hsl(27, 52%, 8%)' },
    bad: { fill: 'hsl(5, 48%, 35%)', text: 'hsl(5, 53%, 95%)' },
    garbage: { fill: 'hsl(285, 25%, 34%)', text: 'hsl(286, 38%, 95%)' },
  },
  light: {
    awesome: { fill: 'hsl(153, 47%, 29%)', text: 'hsl(145, 43%, 96%)' },
    great: { fill: 'hsl(151, 37%, 68%)', text: 'hsl(155, 49%, 12%)' },
    good: { fill: 'hsl(46, 67%, 69%)', text: 'hsl(42, 50%, 12%)' },
    average: { fill: 'hsl(28, 64%, 71%)', text: 'hsl(27, 60%, 13%)' },
    bad: { fill: 'hsl(5, 43%, 73%)', text: 'hsl(5, 52%, 17%)' },
    garbage: { fill: 'hsl(285, 26%, 75%)', text: 'hsl(285, 42%, 19%)' },
  },
} as const;
