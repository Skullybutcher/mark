import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { lazy, type ComponentType } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';
import type { YoutubeIframeProps } from 'react-native-youtube-iframe';

import { minimumYouTubePlayerSize } from '@/lib/youtube';

// YouTube uses the app identifier as the Referer for locally generated embeds.
const applicationId = requireOptionalNativeModule<{ applicationId?: string }>('ExpoApplication')?.applicationId
  ?? (Platform.OS === 'ios' ? Constants.expoConfig?.ios?.bundleIdentifier : Constants.expoConfig?.android?.package);
const origin = applicationId ? `https://${applicationId.toLowerCase()}/` : undefined;
export const canPlayTrailerInApp = !!TurboModuleRegistry.get('RNCWebViewModule');
const YoutubePlayer = lazy<ComponentType<YoutubeIframeProps>>(() => import('react-native-youtube-iframe'));
const playerParams = { rel: false };
// The wrapper's HTML otherwise fixes the iframe to 16:9, even on narrow screens.
const playerSizing = `
  const style = document.createElement('style');
  style.textContent = '#player { min-height: ${minimumYouTubePlayerSize}px; }';
  document.head.appendChild(style);
  true;
`;

export type TrailerPlayerProps = {
  videoId: string;
  title: string;
  width: number;
  height: number;
  onError: () => void;
};

export function TrailerPlayer({ videoId, width, height, onError }: TrailerPlayerProps) {
  return (
    <YoutubePlayer videoId={videoId} width={width} height={height} play
      useLocalHTML baseUrlOverride={origin} initialPlayerParams={playerParams}
      onError={onError} webViewProps={{ onError, injectedJavaScript: playerSizing }} />
  );
}
