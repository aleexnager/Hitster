import { describe, expect, it } from 'vitest';
import {
  canPerform,
  createGame,
  DEFAULT_CONFIG,
  filterSongs,
  freshFirst,
  gameReducer,
  insertSorted,
  isSlotCorrect,
  MODE_RULES,
  outcome,
  redactForGuests,
  rememberPlayed,
} from './engine';
import type { GameConfig, GameState, Song } from './types';

const song = (year: number, id = `s${year}`): Song => ({
  id,
  title: `T${year}`,
  artist: `A${year}`,
  year,
  genres: ['pop'],
  countries: ['ES'],
});

const teams = [
  { id: 'a', name: 'A', color: '#f00', members: [] },
  { id: 'b', name: 'B', color: '#0f0', members: [] },
];

function setup(deckYears: number[], cfg: Partial<GameConfig> = {}): GameState {
  return createGame({ ...DEFAULT_CONFIG, ...cfg }, teams, deckYears.map((y, i) => song(y, `s${i}`)), 0);
}

describe('colocación', () => {
  const tl = [song(1970), song(1990)];
  it('valida huecos en extremos y entre cartas', () => {
    expect(isSlotCorrect(tl, 0, song(1960))).toBe(true);
    expect(isSlotCorrect(tl, 1, song(1980))).toBe(true);
    expect(isSlotCorrect(tl, 2, song(2000))).toBe(true);
    expect(isSlotCorrect(tl, 0, song(1980))).toBe(false);
  });
  it('acepta años iguales a ambos lados', () => {
    expect(isSlotCorrect(tl, 0, song(1970))).toBe(true);
    expect(isSlotCorrect(tl, 1, song(1970))).toBe(true);
  });
  it('aplica la tolerancia', () => {
    expect(isSlotCorrect(tl, 0, song(1972), 2)).toBe(true);
    expect(isSlotCorrect(tl, 0, song(1973), 2)).toBe(false);
  });
  it('inserta ordenado', () => {
    expect(insertSorted(tl, song(1980)).map((s) => s.year)).toEqual([1970, 1980, 1990]);
  });
});

describe('flujo de turno', () => {
  it('reparte una carta inicial por equipo', () => {
    const s = setup([1980, 1990, 2000, 1970]);
    expect(s.timelines.a.map((x) => x.year)).toEqual([1980]);
    expect(s.timelines.b.map((x) => x.year)).toEqual([1990]);
    expect(s.current?.year).toBe(2000);
    expect(s.phase).toBe('turn');
  });

  it('acierto sin desafíos: la carta va al equipo activo', () => {
    let s = setup([1980, 1990, 2000, 1970], { challenges: false });
    s = gameReducer(s, { type: 'SELECT_SLOT', slot: 1 });
    s = gameReducer(s, { type: 'CONFIRM' });
    expect(s.phase).toBe('reveal');
    expect(s.result?.placementCorrect).toBe(true);
    expect(outcome(s)?.winnerId).toBe('a');
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.timelines.a.map((x) => x.year)).toEqual([1980, 2000]);
    expect(s.activeIdx).toBe(1);
    expect(s.current?.year).toBe(1970);
  });

  it('desafío correcto: la carta va al desafiante y cuesta ficha', () => {
    let s = setup([1980, 1990, 2000, 1970]);
    s = gameReducer(s, { type: 'SELECT_SLOT', slot: 0 });
    s = gameReducer(s, { type: 'CONFIRM' });
    expect(s.phase).toBe('challenge');
    s = gameReducer(s, { type: 'CHALLENGE', teamId: 'b', slot: 1 });
    expect(s.teams[1].tokens).toBe(MODE_RULES.original.startingTokens - 1);
    // No se puede desafiar el mismo hueco que el activo
    expect(gameReducer(s, { type: 'CHALLENGE', teamId: 'b', slot: 0 })).toBe(s);
    s = gameReducer(s, { type: 'REVEAL' });
    expect(s.result?.placementCorrect).toBe(false);
    expect(outcome(s)?.winnerId).toBe('b');
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.timelines.b.map((x) => x.year)).toEqual([1990, 2000]);
    expect(s.timelines.a.map((x) => x.year)).toEqual([1980]);
  });

  it('saltar cuesta ficha y comprar carta cuesta 3', () => {
    let s = setup([1980, 1990, 2000, 1970, 1960, 1950], { mode: 'experto' });
    s = gameReducer(s, { type: 'SKIP' });
    expect(s.current?.year).toBe(1970);
    expect(s.teams[0].tokens).toBe(2);
    s = { ...s, teams: s.teams.map((t, i) => (i === 0 ? { ...t, tokens: 3 } : t)) };
    s = gameReducer(s, { type: 'BUY_CARD' });
    expect(s.teams[0].tokens).toBe(0);
    expect(s.timelines.a.map((x) => x.year)).toEqual([1960, 1980]);
    // Sin fichas no puede saltar, salvo salto gratuito (audio no disponible)
    expect(gameReducer(s, { type: 'SKIP' })).toBe(s);
    expect(gameReducer(s, { type: 'SKIP', free: true }).current?.year).toBe(1950);
  });

  it('tiempo agotado sin colocar = fallo', () => {
    let s = setup([1980, 1990, 2000, 1970]);
    s = gameReducer(s, { type: 'TIMEOUT' });
    expect(s.phase).toBe('reveal');
    expect(s.result?.timedOut).toBe(true);
    expect(outcome(s)?.winnerId).toBeNull();
  });

  it('modo original: artista y título dan ficha aunque falle, con tope de 5', () => {
    let s = setup([1980, 1990, 2000, 1970, 1960], { challenges: false });
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 0 }), { type: 'CONFIRM' });
    s = gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'artist' });
    s = gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'title' });
    expect(outcome(s)).toMatchObject({ winnerId: null, earnsToken: true });
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.teams[0].tokens).toBe(3);
    expect(s.timelines.a).toHaveLength(1);
  });

  it('gana quien llega a las cartas objetivo', () => {
    let s = setup([1980, 1990, 2000, 1970], { challenges: false, cardsToWin: 2 });
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 1 }), { type: 'CONFIRM' });
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.phase).toBe('finished');
    expect(s.winnerIds).toEqual(['a']);
  });

  it('si se acaba el mazo gana quien más cartas tiene', () => {
    let s = setup([1980, 1990, 2000], { challenges: false });
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 1 }), { type: 'CONFIRM' });
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.phase).toBe('finished');
    expect(s.winnerIds).toEqual(['a']);
  });
});

describe('modos de juego', () => {
  it('pro: colocar bien no basta sin artista y título; no se ganan fichas', () => {
    let s = setup([1980, 1990, 2000, 1970], { mode: 'pro', challenges: false });
    expect(s.teams[0].tokens).toBe(5);
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 1 }), { type: 'CONFIRM' });
    expect(outcome(s)).toMatchObject({ winnerId: null, activeMissedRequirements: true, earnsToken: false });
    s = gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'artist' });
    expect(outcome(s)?.winnerId).toBeNull();
    s = gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'title' });
    expect(outcome(s)?.winnerId).toBe('a');
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.timelines.a).toHaveLength(2);
    expect(s.teams[0].tokens).toBe(5);
  });

  it('experto: exige año exacto antes de confirmar y para ganar', () => {
    let s = setup([1980, 1990, 2000, 1970], { mode: 'experto', challenges: false });
    expect(s.teams[0].tokens).toBe(3);
    s = gameReducer(s, { type: 'SELECT_SLOT', slot: 1 });
    expect(gameReducer(s, { type: 'CONFIRM' }).phase).toBe('turn');
    s = gameReducer(s, { type: 'SET_YEAR', year: 1999 });
    s = gameReducer(s, { type: 'CONFIRM' });
    s = gameReducer(gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'artist' }), { type: 'TOGGLE_NAMED', teamId: 'a', field: 'title' });
    expect(outcome(s)?.winnerId).toBeNull();
    let exact = setup([1980, 1990, 2000, 1970], { mode: 'experto', challenges: false });
    exact = gameReducer(gameReducer(exact, { type: 'SELECT_SLOT', slot: 1 }), { type: 'SET_YEAR', year: 2000 });
    exact = gameReducer(exact, { type: 'CONFIRM' });
    exact = gameReducer(gameReducer(exact, { type: 'TOGGLE_NAMED', teamId: 'a', field: 'artist' }), { type: 'TOGGLE_NAMED', teamId: 'a', field: 'title' });
    expect(outcome(exact)?.winnerId).toBe('a');
  });

  it('experto: el desafiante también necesita el año exacto', () => {
    let s = setup([1980, 1990, 2000, 1970], { mode: 'experto' });
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 0 }), { type: 'SET_YEAR', year: 1970 });
    s = gameReducer(s, { type: 'CONFIRM' });
    expect(gameReducer(s, { type: 'CHALLENGE', teamId: 'b', slot: 1 })).toBe(s);
    s = gameReducer(s, { type: 'CHALLENGE', teamId: 'b', slot: 1, yearGuess: 2000 });
    s = gameReducer(s, { type: 'REVEAL' });
    s = gameReducer(gameReducer(s, { type: 'TOGGLE_NAMED', teamId: 'b', field: 'artist' }), { type: 'TOGGLE_NAMED', teamId: 'b', field: 'title' });
    expect(outcome(s)?.winnerId).toBe('b');
  });

  it('cooperativo: un solo equipo, cada fallo cuesta ficha y sin fichas se pierde', () => {
    let s = setup([1980, 1990, 2000, 1970, 1960, 1950, 1940, 1930], { mode: 'coop' });
    expect(s.teams).toHaveLength(1);
    expect(s.teams[0].tokens).toBe(5);
    s = { ...s, teams: [{ ...s.teams[0], tokens: 1 }] };
    s = gameReducer(gameReducer(s, { type: 'SELECT_SLOT', slot: 0 }), { type: 'CONFIRM' });
    expect(s.phase).toBe('reveal');
    expect(outcome(s)?.losesToken).toBe(true);
    s = gameReducer(s, { type: 'NEXT', now: 0 });
    expect(s.phase).toBe('finished');
    expect(s.lost).toBe(true);
  });
});

describe('permisos y redacción', () => {
  it('los invitados solo actúan por su equipo', () => {
    const s = setup([1980, 1990, 2000, 1970]);
    expect(canPerform(s, { type: 'SELECT_SLOT', slot: 0 }, 'a')).toBe(true);
    expect(canPerform(s, { type: 'SELECT_SLOT', slot: 0 }, 'b')).toBe(false);
    expect(canPerform(s, { type: 'CHALLENGE', teamId: 'a', slot: 0 }, 'b')).toBe(false);
    expect(canPerform(s, { type: 'NEXT', now: 0 }, 'a')).toBe(false);
    expect(canPerform(s, { type: 'SKIP', free: true }, 'a')).toBe(false);
    expect(canPerform(s, { type: 'NEXT', now: 0 }, null)).toBe(true);
  });
  it('oculta la carta en juego y el mazo', () => {
    const s = setup([1980, 1990, 2000, 1970]);
    const r = redactForGuests(s);
    expect(r.current?.year).toBe(0);
    expect(r.deck).toEqual([]);
    expect(r.deckLeft).toBe(1);
  });
});

describe('filtros', () => {
  const songs = [
    { ...song(1965, 'x'), genres: ['rock'], countries: ['GB'] },
    { ...song(1985, 'y'), genres: ['pop'], countries: ['ES'] },
    { ...song(2005, 'z'), genres: ['urbano'], countries: ['PR'], custom: true },
  ];
  it('filtra por años, género y país', () => {
    const cfg = { ...DEFAULT_CONFIG, yearFrom: 1960, yearTo: 1990 };
    expect(filterSongs(songs, cfg).map((s) => s.id)).toEqual(['x', 'y']);
    expect(filterSongs(songs, { ...cfg, genres: ['rock'] }).map((s) => s.id)).toEqual(['x']);
    expect(filterSongs(songs, { ...cfg, countries: ['ES'] }).map((s) => s.id)).toEqual(['y']);
  });
  it('las canciones propias ignoran género/país', () => {
    expect(filterSongs(songs, { ...DEFAULT_CONFIG, genres: ['rock'] }).map((s) => s.id)).toEqual(['x', 'z']);
  });
});

describe('historial de canciones', () => {
  const pool = [1960, 1970, 1980, 1990, 2000].map((y) => song(y));
  it('pone primero las que no han sonado y luego las más antiguas', () => {
    const deck = freshFirst(pool, ['s1990', 's1960']);
    expect(deck.slice(0, 3).map((s) => s.id).sort()).toEqual(['s1970', 's1980', 's2000']);
    expect(deck.slice(3).map((s) => s.id)).toEqual(['s1990', 's1960']);
  });
  it('ignora ids del historial que ya no están en el mazo', () => {
    expect(freshFirst(pool, ['otra']).length).toBe(5);
  });
  it('recuerda sin duplicar, mueve al final lo repetido y recorta', () => {
    expect(rememberPlayed(['a', 'b', 'c'], ['a', 'd'])).toEqual(['b', 'c', 'a', 'd']);
    expect(rememberPlayed(['a', 'b', 'c'], ['d'], 3)).toEqual(['b', 'c', 'd']);
    const same = ['a'];
    expect(rememberPlayed(same, [])).toBe(same);
  });
});
