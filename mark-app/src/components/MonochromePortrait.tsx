import { Canvas, ColorMatrix, Image, useImage } from '@shopify/react-native-skia';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

export type MonochromePortraitProps = {
  uri: string;
  size: number;
  fallback: ReactNode;
};

const grayscale = [
  0.2126, 0.7152, 0.0722, 0, 0,
  0.2126, 0.7152, 0.0722, 0, 0,
  0.2126, 0.7152, 0.0722, 0, 0,
  0, 0, 0, 1, 0,
];

export function MonochromePortrait({ uri, size, fallback }: MonochromePortraitProps) {
  const image = useImage(uri);

  if (!image) return fallback;

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Image image={image} x={0} y={0} width={size} height={size} fit="cover">
        <ColorMatrix matrix={grayscale} />
      </Image>
    </Canvas>
  );
}
