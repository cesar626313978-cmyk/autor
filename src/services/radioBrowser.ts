import { FALLBACK_RADIO_DIRECTORY } from '../data/presets';
import { RadioBrowserStation } from '../types/radio';

const RADIO_BROWSER_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const resolvedQueryCache = new Map<string, RadioBrowserStation[]>();

/**
 * Searches the global Radio Browser open directory (+35,000 stations)
 * across redundant mirrors with instant local fallback if offline.
 */
export async function searchRadioBrowserStations(
  query: string,
  limit = 25
): Promise<RadioBrowserStation[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return FALLBACK_RADIO_DIRECTORY;

  const cacheKey = `${cleanQuery.toLowerCase()}:${limit}`;
  if (resolvedQueryCache.has(cacheKey)) {
    return resolvedQueryCache.get(cacheKey)!;
  }

  for (const mirror of RADIO_BROWSER_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4500);

      const url = `${mirror}/json/stations/search?name=${encodeURIComponent(
        cleanQuery
      )}&hidebroken=true&order=votes&reverse=true&limit=${limit}`;

      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      });
      window.clearTimeout(timeoutId);

      if (!response.ok) continue;

      const data = (await response.json()) as RadioBrowserStation[];
      const validStations = data.filter(
        (s) =>
          (s.url_resolved || s.url) &&
          (s.url_resolved?.startsWith('https://') || s.url?.startsWith('https://'))
      );

      if (validStations.length > 0) {
        resolvedQueryCache.set(cacheKey, validStations);
        return validStations;
      }
    } catch {
      // Try next mirror silently
    }
  }

  // Fallback to local curated directory filtered by query
  const qLower = cleanQuery.toLowerCase();
  const localMatches = FALLBACK_RADIO_DIRECTORY.filter(
    (s) =>
      s.name.toLowerCase().includes(qLower) ||
      s.tags.toLowerCase().includes(qLower) ||
      s.country.toLowerCase().includes(qLower)
  );

  return localMatches.length > 0 ? localMatches : FALLBACK_RADIO_DIRECTORY;
}

/**
 * Resolves the highest-voted HTTPS stream from Radio Browser for an artist preset
 * so factory buttons automatically tune into live artist-dedicated streams when available.
 */
export async function resolveBestArtistStream(
  artistQuery: string,
  fallbackUrl: string
): Promise<{ streamUrl: string; stationName?: string; country?: string }> {
  try {
    const results = await searchRadioBrowserStations(artistQuery, 10);
    const best = results.find(
      (s) =>
        s.url_resolved &&
        s.url_resolved.startsWith('https://') &&
        !s.url_resolved.endsWith('.m3u') &&
        !s.url_resolved.endsWith('.pls')
    );

    if (best && best.url_resolved) {
      return {
        streamUrl: best.url_resolved,
        stationName: best.name,
        country: best.country,
      };
    }
  } catch {
    // Use fallbackUrl
  }
  return { streamUrl: fallbackUrl };
}
