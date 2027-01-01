import type { MediaPage, MediaType } from '@/types/api';
import { getLibraryStates, libraryKey } from './library';
import { getSeasonRatings, getTitleRating } from './omdb';
import { getPublicEpisodeRatings } from './seriesGraph';
import { TmdbClient } from './tmdb/client';
import { ImageUrls } from './tmdb/images';
import { averageRating, TmdbService } from './tmdb/service';

const tmdb = new TmdbService(new TmdbClient(), new ImageUrls(), 'en-US');

async function mergeLibrary(page: MediaPage, uid?: string | null): Promise<MediaPage> {
  const states = await getLibraryStates(page.items, uid);
  return { ...page, items: page.items.map((item) => ({ ...item, user: states.get(libraryKey(item)) ?? item.user })) };
}

export async function loadHome(type: MediaType, page: number, uid?: string | null) {
  return mergeLibrary(await tmdb.trending(type, page), uid);
}

export async function searchMedia(query: string, uid?: string | null) {
  return mergeLibrary(await tmdb.search(query, 1), uid);
}

export async function loadMediaDetail(type: MediaType, id: number, uid?: string | null) {
  const { detail, imdbTtlSeconds } = await tmdb.detail(type, id);
  const [states, ratings] = await Promise.all([
    getLibraryStates([detail], uid),
    detail.imdb_id ? getTitleRating(detail.imdb_id, imdbTtlSeconds) : null,
  ]);
  return { ...detail, ...ratings, user: states.get(libraryKey(detail)) ?? detail.user };
}

export async function loadSeriesEpisodes(id: number) {
  const { data, imdbTtlSeconds } = await tmdb.seriesEpisodes(id);
  const imdbId = data.imdb_id;
  if (!data.seasons.some(season => season.episodes.length)) return data;
  const publicRatings = await getPublicEpisodeRatings(id);
  const seasons = await Promise.all(data.seasons.map(async (season) => {
    if (!season.episodes.length) return season;
    const scores = publicRatings.get(season.season_number);
    const today = new Date().toISOString().slice(0, 10);
    const isAired = (date: string | null) => !date || date <= today;
    const needsFallback = season.episodes.some(episode =>
      isAired(episode.air_date) && !scores?.[episode.episode_number - 1]);
    const fallback = imdbId && needsFallback
      ? await getSeasonRatings(imdbId, season.season_number, imdbTtlSeconds)
      : null;
    const episodes = season.episodes.map((episode) => ({
      ...episode,
      imdb_rating: isAired(episode.air_date)
        ? (scores?.[episode.episode_number - 1] || 0) / 10 || fallback?.get(episode.episode_number) || null
        : null,
    }));
    return { ...season, episodes, imdb_avg: averageRating(episodes.map((episode) => episode.imdb_rating)) };
  }));
  return { ...data, seasons };
}

export function loadTrailer(type: MediaType, id: number) {
  return tmdb.trailer(type, id);
}
