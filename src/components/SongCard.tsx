import type { CSSProperties } from 'react';
import type { Song } from '../game/types';

/** Tinta de la carta según la década (ver variables --dNN en styles.css). */
export function decadeVar(year: number): string {
  const d = Math.max(1950, Math.min(2020, Math.floor(year / 10) * 10));
  return `var(--d${String(d).slice(2)})`;
}

export function SongCard({ song, big, artwork }: { song: Song; big?: boolean; artwork?: string | null }) {
  return (
    <div className={`card${big ? ' big' : ''}`} style={{ '--tint': decadeVar(song.year) } as CSSProperties}>
      {artwork && <img className="art" src={artwork} alt="" />}
      <div className="year">{song.year}</div>
      <div className="title">{song.title}</div>
      <div className="artist">{song.artist}</div>
    </div>
  );
}

export function MysteryCard({ big }: { big?: boolean }) {
  return (
    <div className={`card mystery${big ? ' big' : ''}`} aria-label="Carta oculta">
      <span className="q">?</span>
    </div>
  );
}
