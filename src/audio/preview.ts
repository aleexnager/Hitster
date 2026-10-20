import type { Song } from '../game/types';

export type ProviderId = 'itunes' | 'deezer';

export interface Preview {
  url: string;
  artwork?: string;
  source: ProviderId;
}

/** Resultado de un intento con un proveedor, para diagnosticar en pantalla. */
export type AttemptStatus = 'ok' | 'no-match' | 'timeout' | 'network' | 'blocked';

export interface Attempt {
  provider: string;
  status: AttemptStatus;
}

export interface Resolution {
  preview: Preview | null;
  attempts: Attempt[];
}

class FetchError extends Error {
  constructor(readonly status: AttemptStatus) {
    super(status);
  }
}

/**
 * JSONP: plan B cuando la API no devuelve cabeceras CORS. Ambas APIs lo admiten.
 */
let jsonpSeq = 0;
function jsonp<T>(url: string, callbackParam: string, timeoutMs = 7000): Promise<T> {
  return new Promise((resolve, reject) => {
    const name = `__temazos_cb_${Date.now()}_${jsonpSeq++}`;
    const script = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const cleanup = () => {
      clearTimeout(timer);
      // Dejamos un no-op por si la respuesta llega tarde y evitar un ReferenceError
      w[name] = () => undefined;
      script.remove();
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new FetchError('timeout'));
    }, timeoutMs);
    w[name] = (data: T) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new FetchError('blocked'));
    };
    script.src = `${url}${url.includes('?') ? '&' : '?'}${callbackParam}=${name}`;
    document.head.appendChild(script);
  });
}

async function fetchJson<T>(url: string, timeoutMs = 7000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit' });
    if (!res.ok) throw new FetchError('network');
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof FetchError) throw e;
    // Un fallo de CORS y uno de red son indistinguibles desde JS
    throw new FetchError(ctrl.signal.aborted ? 'timeout' : 'blocked');
  } finally {
    clearTimeout(timer);
  }
}

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/feat\..*$|ft\..*$/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Primer artista de créditos tipo «A & B», «A, B y C», «A feat. B». */
export function mainArtist(artist: string): string {
  return normalize(artist.split(/\s*(?:&|,| y | and | feat\.? | ft\.? )\s*/i)[0]);
}

export function matchScore(song: Song, title: string, artist: string): number {
  const wantTitle = normalize(song.title);
  const wantArtist = mainArtist(song.artist);
  const gotTitle = normalize(title);
  const gotArtist = normalize(artist);
  let score = 0;
  if (gotTitle === wantTitle) score += 3;
  else if (gotTitle.includes(wantTitle) || wantTitle.includes(gotTitle)) score += 2;
  if (gotArtist.includes(wantArtist) || wantArtist.includes(gotArtist)) score += 3;
  // Penaliza versiones que suelen sonar distinto o delatar el año
  if (/live|en vivo|en directo|karaoke|instrumental|cover|tribute/i.test(title)) score -= 1;
  return score;
}

const MIN_SCORE = 5;

function pickBest<T>(items: T[], score: (t: T) => number): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const it of items) {
    const s = score(it);
    if (s > bestScore) {
      best = it;
      bestScore = s;
    }
  }
  return best && bestScore >= MIN_SCORE ? best : null;
}

interface ItunesResult {
  results: { trackName: string; artistName: string; previewUrl?: string; artworkUrl100?: string }[];
}
interface DeezerResult {
  data?: { title: string; preview?: string; artist: { name: string }; album?: { cover_big?: string } }[];
}

function itunesUrl(song: Song, country: string): string {
  const term = encodeURIComponent(`${mainArtist(song.artist)} ${normalize(song.title)}`);
  return `https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=25&explicit=Yes&country=${country}`;
}

function fromItunesData(song: Song, data: ItunesResult): Preview | null {
  const best = pickBest(
    (data.results ?? []).filter((r) => r.previewUrl),
    (r) => matchScore(song, r.trackName, r.artistName),
  );
  return best
    ? { url: best.previewUrl!, artwork: best.artworkUrl100?.replace('100x100', '600x600'), source: 'itunes' }
    : null;
}

function deezerUrl(song: Song): string {
  const q = encodeURIComponent(`${mainArtist(song.artist)} ${normalize(song.title)}`);
  return `https://api.deezer.com/search?q=${q}&output=jsonp`;
}

function fromDeezerData(song: Song, data: DeezerResult): Preview | null {
  const best = pickBest(
    (data.data ?? []).filter((r) => r.preview),
    (r) => matchScore(song, r.title, r.artist.name),
  );
  return best ? { url: best.preview!, artwork: best.album?.cover_big, source: 'deezer' } : null;
}

interface Strategy {
  label: string;
  provider: ProviderId;
  run: (song: Song) => Promise<Preview | null>;
}

const STRATEGIES: Strategy[] = [
  // iTunes envía CORS en la mayoría de respuestas: fetch normal, sin depender de scripts
  { label: 'iTunes', provider: 'itunes', run: async (s) => fromItunesData(s, await fetchJson(itunesUrl(s, 'ES'))) },
  { label: 'iTunes (JSONP)', provider: 'itunes', run: async (s) => fromItunesData(s, await jsonp(itunesUrl(s, 'US'), 'callback')) },
  { label: 'Deezer', provider: 'deezer', run: async (s) => fromDeezerData(s, await jsonp(deezerUrl(s), 'callback')) },
];

const cache = new Map<string, Promise<Resolution>>();

async function resolveUncached(song: Song, exclude: ProviderId[]): Promise<Resolution> {
  const attempts: Attempt[] = [];
  for (const strategy of STRATEGIES) {
    if (exclude.includes(strategy.provider)) continue;
    // Si el fetch de iTunes ya obtuvo respuesta sin coincidencias, el JSONP no aportará nada
    if (strategy.label === 'iTunes (JSONP)' && attempts[0]?.status === 'no-match') continue;
    try {
      const preview = await strategy.run(song);
      attempts.push({ provider: strategy.label, status: preview ? 'ok' : 'no-match' });
      if (preview) return { preview, attempts };
    } catch (e) {
      attempts.push({ provider: strategy.label, status: e instanceof FetchError ? e.status : 'network' });
    }
  }
  return { preview: null, attempts };
}

export function resolvePreviewDetailed(song: Song, exclude: ProviderId[] = []): Promise<Resolution> {
  const key = `${song.id}|${exclude.join(',')}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = resolveUncached(song, exclude);
    cache.set(key, pending);
    // No cacheamos fallos para poder reintentar
    pending.then((r) => {
      if (!r.preview) cache.delete(key);
    });
  }
  return pending;
}

export async function resolvePreview(song: Song): Promise<Preview | null> {
  return (await resolvePreviewDetailed(song)).preview;
}

export const ATTEMPT_TEXT: Record<AttemptStatus, string> = {
  ok: 'ok',
  'no-match': 'sin resultados',
  timeout: 'no responde',
  network: 'error de red',
  blocked: 'bloqueado',
};

export function searchLinks(song: Song) {
  const q = encodeURIComponent(`${song.artist} ${song.title}`);
  return {
    spotify: `https://open.spotify.com/search/${q}`,
    youtube: `https://www.youtube.com/results?search_query=${q}`,
  };
}
