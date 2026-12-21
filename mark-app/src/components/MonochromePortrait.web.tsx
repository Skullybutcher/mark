import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { MonochromePortraitProps } from './MonochromePortrait';
import styles from './monochrome-portrait.module.css';

export function MonochromePortrait({ uri, fallback }: MonochromePortraitProps) {
  const [failed, setFailed] = useState(false);

  if (failed) return fallback;

  return (
    <div className={styles.portrait}>
      <Image source={uri} contentFit="cover" onError={() => setFailed(true)} style={StyleSheet.absoluteFill} />
    </div>
  );
}
