import { Image } from 'expo-image';

import { useTheme } from '@/context/ThemeContext';

const glyphs = {
  dark: require('@/assets/brand/mark-glyph-dark.png'),
  light: require('@/assets/brand/mark-glyph-light.png'),
};

export function MarkGlyph({ size, decorative = false }: { size: number; decorative?: boolean }) {
  const { theme } = useTheme();

  return (
    <Image
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : 'Mark'}
      source={glyphs[theme.mode]}
      contentFit="contain"
      style={{ width: size, height: size }}
    />
  );
}
