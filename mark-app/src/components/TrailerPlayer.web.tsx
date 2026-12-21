import type { TrailerPlayerProps } from './TrailerPlayer';

export const canPlayTrailerInApp = true;

// The site's cross-origin isolation headers also support SQLite on web.
const isolatedFrame = { credentialless: true };

export function TrailerPlayer({ videoId, title, width, height, onError }: TrailerPlayerProps) {
  return (
    <iframe {...isolatedFrame}
      src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
      title={`${title} trailer`} width={width} height={height}
      referrerPolicy="strict-origin-when-cross-origin"
      allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen onError={onError} style={{ border: 0, display: 'block' }} />
  );
}
