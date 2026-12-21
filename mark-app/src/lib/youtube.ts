const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
export const minimumYouTubePlayerSize = 200;

export function getYouTubeVideoId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const path = url.pathname.replace(/\/$/, '').split('/').slice(1);
  const [section, id] = path;
  const hostname = url.hostname.toLowerCase();
  let candidate: string | null = null;
  if (hostname === 'youtu.be' && path.length === 1) {
    candidate = section;
  } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(hostname)) {
    if (section === 'watch' && path.length === 1) candidate = url.searchParams.get('v');
    if ((section === 'embed' || section === 'shorts') && path.length === 2) candidate = id;
  }
  return candidate && videoIdPattern.test(candidate) ? candidate : null;
}
