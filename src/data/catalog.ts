import type { Song } from '../game/types';
import RAW from './canciones.csv?raw';

/**
 * Catálogo curado en `canciones.csv` (una canción por línea): Título;Artista;Año;Géneros;Países
 * - Año: primera publicación de la versión que suena (álbum o single, lo que salga antes).
 * - Géneros y países separados por comas (claves de taxonomy.ts).
 * El audio no se distribuye: se buscan vistas previas de 30 s en tiempo de ejecución.
 */

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Cabecera del CSV (o la que alguien pegue al importar sus canciones). */
function isHeader(line: string): boolean {
  return /^t[íi]tulo;artista;a[ñn]o/i.test(line);
}

export function parseSongLines(raw: string, custom = false): { songs: Song[]; errors: string[] } {
  const songs: Song[] = [];
  const errors: string[] = [];
  raw
    .replace(/^\uFEFF/, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !isHeader(l))
    .forEach((line, i) => {
      const [title, artist, yearStr, genres = '', countries = ''] = line.split(';').map((p) => p.trim());
      const year = Number(yearStr);
      if (!title || !artist || !Number.isInteger(year) || year < 1900 || year > 2100) {
        errors.push(`Línea ${i + 1}: «${line}»`);
        return;
      }
      songs.push({
        id: `${custom ? 'c-' : ''}${slugify(artist)}--${slugify(title)}`,
        title,
        artist,
        year,
        genres: genres ? genres.split(',').map((g) => g.trim().toLowerCase()).filter(Boolean) : [],
        countries: countries ? countries.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean) : [],
        ...(custom ? { custom: true } : {}),
      });
    });
  return { songs, errors };
}

export const CATALOG: Song[] = parseSongLines(RAW).songs;
