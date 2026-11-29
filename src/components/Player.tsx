import { Loader2, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { ATTEMPT_TEXT, resolvePreviewDetailed, type Attempt, type ProviderId } from '../audio/preview';
import type { Song } from '../game/types';

type LoadState = 'loading' | 'ready' | 'missing';

// Un único <audio> para toda la sesión: en iOS, una vez reproducido dentro de un toque,
// se puede cambiar el src y reproducir más tarde sin nuevos gestos.
let sharedAudio: HTMLAudioElement | null = null;
/** true mientras un <Player> tiene una canción lista para sonar. */
let activeSong = false;
/** Fallos de reproducción por proveedor: tras 2, se salta en el resto de la sesión. */
const audioFailures: Partial<Record<ProviderId, number>> = {};
const skippedProviders = () => (Object.keys(audioFailures) as ProviderId[]).filter((p) => (audioFailures[p] ?? 0) >= 2);
function audioEl(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.loop = true;
    sharedAudio.setAttribute('playsinline', '');
  }
  return sharedAudio;
}

// 0,1 s de silencio (WAV PCM 8 kHz mono)
const SILENCE =
  'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

/**
 * Debe llamarse dentro de un toque/clic (p. ej. «Empezar partida»): desbloquea el
 * elemento de audio para que la canción pueda arrancar sola cuando termine de cargar.
 */
export function unlockAudio() {
  const audio = audioEl();
  if (audio.dataset.unlocked || !audio.paused) return;
  if (activeSong) {
    // Hay una canción cargada esperando un toque: este toque sirve para que suene
    audio.play().then(() => (audio.dataset.unlocked = '1'), () => undefined);
    return;
  }
  audio.src = SILENCE;
  audio.play().then(
    () => {
      audio.dataset.unlocked = '1';
      // Si mientras tanto ya se cargó una canción, no la paramos
      if (audio.src === SILENCE) audio.pause();
    },
    () => undefined,
  );
}

export function stopAudio() {
  sharedAudio?.pause();
}

/** Precarga la búsqueda de la vista previa de la siguiente canción. */
export function prefetch(song: Song | undefined) {
  if (song) void resolvePreviewDetailed(song);
}

export function Player({ song, onMissing, autoPlay = true }: { song: Song; onMissing?: () => void; autoPlay?: boolean }) {
  const [state, setState] = useState<LoadState>('loading');
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [progress, setProgress] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const audio = audioEl();
    const exclude: ProviderId[] = skippedProviders();
    let current: ProviderId | null = null;
    audio.pause();
    setState('loading');
    setPlaying(false);
    setBlocked(false);
    setProgress(0);
    setAttempts([]);

    const load = () =>
      resolvePreviewDetailed(song, exclude.slice()).then(({ preview, attempts }) => {
        if (cancelled) return;
        setAttempts((prev) => [...prev, ...attempts]);
        if (!preview) {
          setState('missing');
          return;
        }
        current = preview.source;
        audio.src = preview.url;
        activeSong = true;
        setState('ready');
        if (autoPlay)
          audio.play().then(
            () => {
              audio.dataset.unlocked = '1';
              if (!cancelled) setBlocked(false);
            },
            (err: DOMException) => {
              // NotAllowedError = el navegador exige un toque antes de sonar
              if (!cancelled && err?.name === 'NotAllowedError') setBlocked(true);
            },
          );
      });

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
    const onError = () => {
      if (cancelled || !current || audio.src.startsWith('data:')) return;
      // El audio de este proveedor no carga: probamos con el siguiente
      setAttempts((prev) => [...prev, { provider: `Audio ${current}`, status: 'blocked' }]);
      audioFailures[current] = (audioFailures[current] ?? 0) + 1;
      exclude.push(current);
      current = null;
      setState('loading');
      void load();
    };
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('error', onError);
    void load();
    return () => {
      cancelled = true;
      activeSong = false;
      audio.pause();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('error', onError);
    };
    // `song` se identifica por id: el objeto se recrea en cada sincronización
  }, [song.id, autoPlay, retry]);

  const toggle = () => {
    const audio = audioEl();
    if (audio.paused)
      audio.play().then(
        () => {
          audio.dataset.unlocked = '1';
          setBlocked(false);
        },
        () => setBlocked(true),
      );
    else audio.pause();
  };

  return (
    <div className="player">
      <div className="disc-wrap" style={{ '--p': progress } as CSSProperties}>
        <div className="disc-ring" />
        <button
          type="button"
          className={`disc${playing ? ' spin' : ''}`}
          onClick={toggle}
          disabled={state !== 'ready'}
          aria-label={playing ? 'Pausar' : 'Reproducir'}
        >
          {state === 'ready' && !playing && <Play className="play-icon" size={30} fill="currentColor" />}
          {state === 'loading' && <Loader2 className="play-icon spin-icon" size={26} />}
        </button>
      </div>
      {state === 'loading' && <span className="disc-hint">Buscando la canción…</span>}
      {state === 'ready' &&
        (blocked && !playing ? (
          <button type="button" className="btn primary pulse" onClick={toggle}>
            <Play size={18} fill="currentColor" /> Toca para escuchar
          </button>
        ) : (
          <button type="button" className="btn quiet sm" onClick={toggle}>
            {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? 'Pausar' : 'Reproducir'}
          </button>
        ))}
      {state === 'missing' && (
        <div className="notice error" style={{ flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <strong>No hemos podido cargar el audio de esta carta</strong>
          {attempts.length > 0 && (
            <span className="tiny">{attempts.map((a) => `${a.provider}: ${ATTEMPT_TEXT[a.status]}`).join(' · ')}</span>
          )}
          <div className="actions" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                for (const k of Object.keys(audioFailures)) delete audioFailures[k as ProviderId];
                setRetry((n) => n + 1);
              }}
            >
              <RotateCcw size={16} /> Reintentar
            </button>
            {onMissing && (
              <button type="button" className="btn sm" onClick={onMissing}>
                <SkipForward size={16} /> Otra canción (gratis)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
