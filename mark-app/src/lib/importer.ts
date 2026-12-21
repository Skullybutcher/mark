import Papa from 'papaparse';

import { ApiError, MissingApiKeyError } from './api';
import { getProviderKey } from './credentials';
import { auth } from './firebase';
import { extractImdbHtmlIds, imdbIdSource, logListExtraction, parsePublicListUrl, publicListMobileUserAgent } from './import-links';
import { storeLibraryImport, type LibraryImportItem } from './library';
import { TmdbClient } from './tmdb/client';
import { snapshotOf, yearOf, type RawListItem } from './tmdb/mappers';

export type ImportCandidate = { imdbId?: string; title?: string; year?: string };
export type ImportProgress = {
  total: number;
  processed: number;
  matched: number;
  skipped: number;
  failed: number;
  statusText: string;
};

type ImportOptions = {
  targetStatus: 'watchlist' | 'watched';
  skipExisting: boolean;
  signal?: AbortSignal;
};

const imdbPattern = new RegExp(String.raw`\b${imdbIdSource}\b`, 'i');
const exactImdbPattern = new RegExp(`^${imdbIdSource}$`, 'i');
const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ');
const cleanTitle = (value: string) => normalize(value).replace(/^\d+[.)]\s+/, '').trim();
const isTitle = (value: string) => /\p{L}/u.test(value) && !/^(?:\w+:\/\/|\/\/|www\.)/i.test(value);
const headerKey = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, '');
const nonTitleHeaders = /^(?:date|created|modified|const|id|url|uri|link|rating|score|note|notes|comment|tags|year|releaseyear|releasedate|type|position)$/;

export function uniqueImportCandidates(values: readonly ImportCandidate[]): ImportCandidate[] {
  const seen = new Set<string>();
  const result: ImportCandidate[] = [];
  for (const value of values) {
    const imdbId = value.imdbId?.match(exactImdbPattern)?.[0].toLowerCase();
    const title = value.title ? cleanTitle(value.title) : '';
    const year = value.year?.match(/^\d{4}$/)?.[0];
    if (!imdbId && !isTitle(title)) continue;
    const key = imdbId ?? title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(imdbId ? { imdbId } : { title, year });
  }
  return result;
}

export function parseLibraryCsv(csvText: string) {
  const { data, errors } = Papa.parse<Record<string, string | string[] | undefined>>(csvText.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: true,
  });
  if (errors.some(({ type }) => type === 'Quotes')) throw new Error('This CSV has an unclosed quoted field. Check the file and try again.');

  const candidates = data.flatMap((row): ImportCandidate[] => {
    const cells = Object.values(row).flatMap((value) => value ?? []);
    const imdbId = cells.find((cell) => imdbPattern.test(cell))?.match(imdbPattern)?.[0];
    if (imdbId) return [{ imdbId }];

    const fields = Object.entries(row).flatMap(([key, value]) => typeof value === 'string'
      ? [{ key: headerKey(key), value: value.trim() }]
      : []);
    const namedTitle = fields.find(({ key, value }) => (key === 'title' || key === 'name') && isTitle(value));
    const firstText = fields.find(({ key, value }) => !nonTitleHeaders.test(key) && isTitle(value));
    const title = (namedTitle ?? firstText)?.value;
    const year = fields.find(({ key }) => key === 'year' || key === 'releaseyear')?.value;
    return title ? [{ title, year }] : [];
  });

  return { rowCount: data.length, candidates: uniqueImportCandidates(candidates) };
}

export function parseCsvToCandidates(csvText: string): ImportCandidate[] {
  return parseLibraryCsv(csvText).candidates;
}

export async function tryFetchImdbListDirectly(url: string, signal?: AbortSignal): Promise<ImportCandidate[] | null> {
  const link = parsePublicListUrl(url);
  if (link?.source !== 'imdb' || signal?.aborted) return null;
  const cleanUrl = new URL(link.url);
  for (const name of [...cleanUrl.searchParams.keys()]) {
    if (/^(?:ref_.*|utm_.*|fbclid|gclid)$/i.test(name)) cleanUrl.searchParams.delete(name);
  }

  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 6000);
  try {
    const response = await fetch(cleanUrl.href, {
      headers: { Accept: 'text/html', 'User-Agent': publicListMobileUserAgent },
      credentials: 'omit',
      signal: controller.signal,
    });
    const final = parsePublicListUrl(response.url || cleanUrl.href);
    if (!response.ok || final?.source !== 'imdb'
      || new URL(final.url).pathname.replace(/\/$/, '') !== cleanUrl.pathname.replace(/\/$/, '')) {
      logListExtraction('direct-fetch', { status: response.status, matched: 0 });
      return null;
    }
    const html = await response.text();
    const candidates = extractImdbHtmlIds(html).slice(0, 5000).map((imdbId) => ({ imdbId }));
    logListExtraction('direct-fetch', { status: response.status, matched: candidates.length });
    return candidates.length ? candidates : null;
  } catch {
    if (!signal?.aborted) logListExtraction('direct-fetch', { reason: controller.signal.aborted ? 'timeout' : 'request failed' });
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

const client = new TmdbClient();
type TypedResult = { type: 'movie' | 'tv'; raw: RawListItem };

async function resolveCandidate(candidate: ImportCandidate): Promise<LibraryImportItem | null> {
  let match: TypedResult | undefined;
  if (candidate.imdbId) {
    const found = await client.get<{ movie_results?: RawListItem[]; tv_results?: RawListItem[] }>(
      `/find/${candidate.imdbId}`, { external_source: 'imdb_id' },
    );
    const movie = found.movie_results?.[0];
    const show = found.tv_results?.[0];
    match = movie ? { type: 'movie', raw: movie } : show ? { type: 'tv', raw: show } : undefined;
  } else if (candidate.title) {
    const found = await client.get<{ results: RawListItem[] }>('/search/multi', { query: candidate.title, include_adult: false });
    const titles = found.results.flatMap((raw): TypedResult[] => raw.media_type === 'movie' || raw.media_type === 'tv'
      ? [{ type: raw.media_type, raw }] : []);
    match = (candidate.year ? titles.find(({ raw, type }) => yearOf(raw, type) === candidate.year) : undefined) ?? titles[0];
  }
  return match && Number.isSafeInteger(match.raw.id) && match.raw.id > 0
    ? { media_type: match.type, tmdb_id: match.raw.id, snapshot: snapshotOf(match.raw, match.type) }
    : null;
}

export async function runLibraryImport(
  candidates: readonly ImportCandidate[],
  options: ImportOptions,
  onProgress: (progress: ImportProgress) => void,
): Promise<ImportProgress> {
  const uid = auth?.currentUser?.uid ?? null;
  const assertActive = () => {
    if (options.signal?.aborted) throw new Error('Import canceled.');
    if ((auth?.currentUser?.uid ?? null) !== uid) throw new Error('Your account changed. Start the import again.');
  };
  const source = uniqueImportCandidates(candidates);
  const total = source.length;
  if (!total) throw new Error('No importable titles were found.');
  if (!await getProviderKey('tmdbToken')) throw new MissingApiKeyError('tmdb');
  assertActive();

  const matches: (LibraryImportItem | undefined)[] = Array.from({ length: total });
  const progress: ImportProgress = { total, processed: 0, matched: 0, skipped: 0, failed: 0, statusText: 'Importing titles…' };
  let nextIndex = 0;
  let credentialError: ApiError | undefined;
  const publish = () => onProgress({ ...progress });
  publish();

  async function resolveNext() {
    while (!credentialError && nextIndex < total) {
      assertActive();
      const index = nextIndex++;
      try {
        const item = await resolveCandidate(source[index]);
        if (item) {
          matches[index] = item;
          progress.matched++;
        } else progress.skipped++;
      } catch (error) {
        if (error instanceof MissingApiKeyError || (error instanceof ApiError && (error.status === 401 || error.status === 403))) {
          credentialError = error;
          return;
        }
        if (error instanceof ApiError && error.status === 404) progress.skipped++;
        else progress.failed++;
      }
      assertActive();
      progress.processed++;
      publish();
    }
  }

  // TmdbClient retries HTTP 429 with backoff. Only four lookups run at once.
  await Promise.all(Array.from({ length: Math.min(4, total) }, resolveNext));
  if (credentialError) throw credentialError;
  assertActive();

  const items = matches.filter((item): item is LibraryImportItem => !!item);
  if (items.length) {
    progress.statusText = 'Saving titles…';
    publish();
    progress.matched = await storeLibraryImport(items, options, uid, assertActive);
    progress.skipped += items.length - progress.matched;
  }
  progress.statusText = progress.failed ? 'Import finished with errors' : 'Import complete';
  publish();
  return { ...progress };
}
