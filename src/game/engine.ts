import type { Challenge, GameAction, GameConfig, GameMode, GameState, Named, RevealResult, Song, Team } from './types';

export const BUY_CARD_COST = 3;
export const MAX_TOKENS = 5;

export interface ModeRules {
  label: string;
  summary: string;
  startingTokens: number;
  /** Se gana una ficha al acertar artista y título (solo modo original). */
  canEarn: boolean;
  needsNames: boolean;
  needsYear: boolean;
  coop: boolean;
}

/** Reglas oficiales por modo (hitstergame.com, «Cómo jugar»). */
export const MODE_RULES: Record<GameMode, ModeRules> = {
  original: {
    label: 'Original',
    summary: 'Coloca la canción en tu línea del tiempo. Acertar artista y título da una ficha extra.',
    startingTokens: 2,
    canEarn: true,
    needsNames: false,
    needsYear: false,
    coop: false,
  },
  pro: {
    label: 'Pro',
    summary: 'Para quedarte la carta, colócala bien y di artista y título. 5 fichas, no se ganan más.',
    startingTokens: 5,
    canEarn: false,
    needsNames: true,
    needsYear: false,
    coop: false,
  },
  experto: {
    label: 'Experto',
    summary: 'Colócala, di artista, título y el año exacto. 3 fichas, no se ganan más.',
    startingTokens: 3,
    canEarn: false,
    needsNames: true,
    needsYear: true,
    coop: false,
  },
  coop: {
    label: 'Cooperativo',
    summary: 'Todos en un equipo. Cada fallo cuesta una ficha: llegad a la meta antes de quedaros sin ninguna.',
    startingTokens: 5,
    canEarn: false,
    needsNames: false,
    needsYear: false,
    coop: true,
  },
};

export const DEFAULT_CONFIG: GameConfig = {
  mode: 'original',
  yearFrom: 1950,
  yearTo: new Date().getFullYear(),
  genres: [],
  countries: [],
  source: 'catalog',
  cardsToWin: 10,
  challenges: true,
  turnSeconds: 0,
  yearTolerance: 0,
};

export function rulesOf(state: { config: GameConfig }): ModeRules {
  return MODE_RULES[state.config.mode] ?? MODE_RULES.original;
}

export function challengesEnabled(state: GameState): boolean {
  return state.config.challenges && !rulesOf(state).coop && state.teams.length > 1;
}

/** Cartas mínimas para poder arrancar: una inicial por equipo + margen de juego. */
export function minDeckSize(teamCount: number, cardsToWin: number): number {
  return teamCount * cardsToWin + 5;
}

/** Inserta respetando el orden cronológico (estable: tras los del mismo año). */
export function insertSorted(timeline: Song[], song: Song): Song[] {
  const idx = timeline.findIndex((s) => s.year > song.year);
  const copy = timeline.slice();
  copy.splice(idx === -1 ? copy.length : idx, 0, song);
  return copy;
}

/** ¿Es correcto colocar `song` en el hueco `slot` (0 = antes de la primera carta)? */
export function isSlotCorrect(timeline: Song[], slot: number, song: Song, tolerance = 0): boolean {
  if (slot < 0 || slot > timeline.length) return false;
  const left = slot > 0 ? timeline[slot - 1].year : -Infinity;
  const right = slot < timeline.length ? timeline[slot].year : Infinity;
  return song.year >= left - tolerance && song.year <= right + tolerance;
}

export function correctSlots(timeline: Song[], song: Song, tolerance = 0): number[] {
  const slots: number[] = [];
  for (let i = 0; i <= timeline.length; i++) if (isSlotCorrect(timeline, i, song, tolerance)) slots.push(i);
  return slots;
}

/** Rango de años plausible para un hueco, para proponer un año por defecto en modo experto. */
export function slotYearRange(timeline: Song[], slot: number, min = 1950, max = new Date().getFullYear()): [number, number] {
  const left = slot > 0 ? timeline[slot - 1].year : min;
  const right = slot < timeline.length ? timeline[slot].year : max;
  return [Math.min(left, right), Math.max(left, right)];
}

export function activeTeam(state: GameState): Team {
  return state.teams[state.activeIdx];
}

export function createGame(
  config: GameConfig,
  teams: Omit<Team, 'tokens'>[],
  shuffledDeck: Song[],
  now: number,
): GameState {
  const rules = MODE_RULES[config.mode] ?? MODE_RULES.original;
  const playing = rules.coop ? teams.slice(0, 1) : teams;
  const deck = shuffledDeck.slice();
  const timelines: Record<string, Song[]> = {};
  for (const t of playing) timelines[t.id] = deck.length ? [deck.shift()!] : [];
  const current = deck.shift() ?? null;
  return {
    config,
    teams: playing.map((t) => ({ ...t, tokens: rules.startingTokens })),
    timelines,
    deck,
    current,
    activeIdx: 0,
    phase: current ? 'turn' : 'finished',
    slot: null,
    yearGuess: null,
    challenges: [],
    result: null,
    named: {},
    winnerIds: [],
    lost: false,
    turn: 1,
    deadline: config.turnSeconds > 0 ? now + config.turnSeconds * 1000 : null,
  };
}

function updateTeam(state: GameState, teamId: string, fn: (t: Team) => Team): Team[] {
  return state.teams.map((t) => (t.id === teamId ? fn(t) : t));
}

const NOT_NAMED: Named = { artist: false, title: false };

export function namedOf(state: GameState, teamId: string): Named {
  return state.named?.[teamId] ?? NOT_NAMED;
}

/** ¿Cumple el equipo los requisitos del modo, además de colocar bien? */
function meetsRequirements(state: GameState, teamId: string, yearGuess: number | null | undefined): boolean {
  const rules = rulesOf(state);
  const named = namedOf(state, teamId);
  if (rules.needsNames && !(named.artist && named.title)) return false;
  if (rules.needsYear && yearGuess !== state.current?.year) return false;
  return true;
}

export interface Outcome {
  /** Equipo que se queda la carta, o null si se descarta. */
  winnerId: string | null;
  /** El equipo activo colocó bien pero le faltó artista/título/año. */
  activeMissedRequirements: boolean;
  /** Ficha extra del modo original por acertar artista y título. */
  earnsToken: boolean;
  /** Ficha perdida en cooperativo por fallar. */
  losesToken: boolean;
}

/** Desenlace del turno a partir de la revelación y lo que se ha marcado de viva voz. */
export function outcome(state: GameState): Outcome | null {
  const result = state.result;
  if (!result || !state.current) return null;
  const rules = rulesOf(state);
  const active = activeTeam(state);
  const activeWins = result.placementCorrect && meetsRequirements(state, active.id, state.yearGuess);
  let winnerId: string | null = activeWins ? active.id : null;
  if (!winnerId) {
    for (const c of state.challenges) {
      const placed = result.challengeResults.find((r) => r.teamId === c.teamId)?.correct;
      if (placed && meetsRequirements(state, c.teamId, c.yearGuess)) {
        winnerId = c.teamId;
        break;
      }
    }
  }
  const named = namedOf(state, active.id);
  return {
    winnerId,
    activeMissedRequirements: result.placementCorrect && !activeWins,
    earnsToken: rules.canEarn && !result.timedOut && named.artist && named.title && active.tokens < MAX_TOKENS,
    losesToken: rules.coop && !activeWins,
  };
}

function reveal(state: GameState, timedOut: boolean): GameState {
  const song = state.current;
  if (!song) return state;
  const timeline = state.timelines[activeTeam(state).id];
  const tol = state.config.yearTolerance;
  const result: RevealResult = {
    placementCorrect: state.slot !== null && !timedOut && isSlotCorrect(timeline, state.slot, song, tol),
    correctSlots: correctSlots(timeline, song, tol),
    challengeResults: state.challenges.map((c) => ({ teamId: c.teamId, correct: isSlotCorrect(timeline, c.slot, song, tol) })),
    timedOut,
  };
  return { ...state, phase: 'reveal', result, deadline: null };
}

function computeWinners(state: GameState, deckExhausted: boolean): string[] {
  const reached = state.teams.filter((t) => state.timelines[t.id].length >= state.config.cardsToWin);
  if (reached.length) return reached.map((t) => t.id);
  if (!deckExhausted || rulesOf(state).coop) return [];
  const max = Math.max(...state.teams.map((t) => state.timelines[t.id].length));
  return state.teams.filter((t) => state.timelines[t.id].length === max).map((t) => t.id);
}

/** Aplica el desenlace del turno revelado: reparte la carta y ajusta fichas. */
function settle(state: GameState): GameState {
  const out = outcome(state);
  if (!out || !state.current) return state;
  const active = activeTeam(state);
  let teams = state.teams;
  if (out.earnsToken) teams = teams.map((t) => (t.id === active.id ? { ...t, tokens: Math.min(MAX_TOKENS, t.tokens + 1) } : t));
  if (out.losesToken) teams = teams.map((t) => (t.id === active.id ? { ...t, tokens: Math.max(0, t.tokens - 1) } : t));
  const timelines = out.winnerId
    ? { ...state.timelines, [out.winnerId]: insertSorted(state.timelines[out.winnerId], state.current) }
    : state.timelines;
  return { ...state, teams, timelines };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  const active = activeTeam(state);
  const rules = rulesOf(state);
  switch (action.type) {
    case 'SELECT_SLOT': {
      if (state.phase !== 'turn') return state;
      if (action.slot < 0 || action.slot > state.timelines[active.id].length) return state;
      return { ...state, slot: action.slot };
    }
    case 'SET_YEAR': {
      if (state.phase !== 'turn' || !rules.needsYear || !Number.isInteger(action.year)) return state;
      return { ...state, yearGuess: action.year };
    }
    case 'CONFIRM': {
      if (state.phase !== 'turn' || state.slot === null) return state;
      if (rules.needsYear && state.yearGuess === null) return state;
      const canBeChallenged = challengesEnabled(state) && state.teams.some((t) => t.id !== active.id && t.tokens > 0);
      return canBeChallenged ? { ...state, phase: 'challenge', deadline: null } : reveal(state, false);
    }
    case 'TIMEOUT': {
      if (state.phase !== 'turn') return state;
      return reveal(state, state.slot === null);
    }
    case 'SKIP': {
      if (state.phase !== 'turn' || state.deck.length === 0) return state;
      if (!action.free && active.tokens < 1) return state;
      const [next, ...rest] = state.deck;
      return {
        ...state,
        teams: action.free ? state.teams : updateTeam(state, active.id, (t) => ({ ...t, tokens: t.tokens - 1 })),
        current: next,
        deck: rest,
        slot: null,
        yearGuess: null,
      };
    }
    case 'BUY_CARD': {
      if (state.phase !== 'turn' || active.tokens < BUY_CARD_COST || state.deck.length === 0) return state;
      const [bought, ...rest] = state.deck;
      return {
        ...state,
        teams: updateTeam(state, active.id, (t) => ({ ...t, tokens: t.tokens - BUY_CARD_COST })),
        timelines: { ...state.timelines, [active.id]: insertSorted(state.timelines[active.id], bought) },
        deck: rest,
        // El hueco elegido puede haberse desplazado al insertar la carta comprada.
        slot: null,
      };
    }
    case 'CHALLENGE': {
      if (state.phase !== 'challenge' || action.teamId === active.id) return state;
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team || team.tokens < 1) return state;
      if (action.slot < 0 || action.slot > state.timelines[active.id].length) return state;
      if (action.slot === state.slot) return state;
      if (state.challenges.some((c) => c.teamId === action.teamId || c.slot === action.slot)) return state;
      if (rules.needsYear && !Number.isInteger(action.yearGuess)) return state;
      const challenge: Challenge = { teamId: action.teamId, slot: action.slot };
      if (rules.needsYear) challenge.yearGuess = action.yearGuess;
      return {
        ...state,
        teams: updateTeam(state, action.teamId, (t) => ({ ...t, tokens: t.tokens - 1 })),
        challenges: [...state.challenges, challenge],
      };
    }
    case 'CANCEL_CHALLENGE': {
      if (state.phase !== 'challenge' || !state.challenges.some((c) => c.teamId === action.teamId)) return state;
      return {
        ...state,
        teams: updateTeam(state, action.teamId, (t) => ({ ...t, tokens: t.tokens + 1 })),
        challenges: state.challenges.filter((c) => c.teamId !== action.teamId),
      };
    }
    case 'REVEAL': {
      if (state.phase !== 'challenge') return state;
      return reveal(state, false);
    }
    case 'TOGGLE_NAMED': {
      if (state.phase !== 'reveal' || !state.teams.some((t) => t.id === action.teamId)) return state;
      const prev = namedOf(state, action.teamId);
      return { ...state, named: { ...state.named, [action.teamId]: { ...prev, [action.field]: !prev[action.field] } } };
    }
    case 'NEXT': {
      if (state.phase !== 'reveal') return state;
      const settled = settle(state);
      if (rules.coop && settled.teams[0].tokens <= 0 && settled.timelines[settled.teams[0].id].length < settled.config.cardsToWin) {
        return { ...settled, phase: 'finished', winnerIds: [], lost: true, current: null };
      }
      const winnerIds = computeWinners(settled, settled.deck.length === 0);
      if (winnerIds.length || settled.deck.length === 0) {
        return { ...settled, phase: 'finished', winnerIds, lost: rules.coop && !winnerIds.length, current: null };
      }
      const [next, ...rest] = settled.deck;
      return {
        ...settled,
        activeIdx: (settled.activeIdx + 1) % settled.teams.length,
        current: next,
        deck: rest,
        phase: 'turn',
        slot: null,
        yearGuess: null,
        challenges: [],
        result: null,
        named: {},
        turn: settled.turn + 1,
        deadline: settled.config.turnSeconds > 0 ? action.now + settled.config.turnSeconds * 1000 : null,
      };
    }
  }
}

/**
 * Quién puede lanzar cada acción. `actorTeamId` null = dispositivo anfitrión (mesa),
 * que puede hacerlo todo. Los invitados solo actúan en nombre de su equipo.
 */
export function canPerform(state: GameState, action: GameAction, actorTeamId: string | null): boolean {
  if (actorTeamId === null) return true;
  const isActive = activeTeam(state).id === actorTeamId;
  switch (action.type) {
    case 'SELECT_SLOT':
    case 'SET_YEAR':
    case 'CONFIRM':
    case 'SKIP':
    case 'BUY_CARD':
      return isActive && !(action.type === 'SKIP' && action.free);
    case 'CHALLENGE':
    case 'CANCEL_CHALLENGE':
      return action.teamId === actorTeamId;
    default:
      return false;
  }
}

const HIDDEN_SONG: Song = { id: 'hidden', title: '???', artist: '???', year: 0, genres: [], countries: [] };

/** Vista para invitados: oculta la carta en juego hasta revelarla y el contenido del mazo. */
export function redactForGuests(state: GameState): GameState {
  const hide = state.current && (state.phase === 'turn' || state.phase === 'challenge');
  return {
    ...state,
    current: hide ? HIDDEN_SONG : state.current,
    deck: [],
    deckLeft: state.deck.length,
  };
}

export function deckLeft(state: GameState): number {
  return state.deckLeft ?? state.deck.length;
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Mazo que prioriza lo que aún no ha sonado: primero las canciones nunca jugadas (barajadas)
 * y, solo cuando se acaban, las ya jugadas, empezando por las que sonaron hace más tiempo.
 * `played` va de la más antigua a la más reciente.
 */
export function freshFirst(pool: Song[], played: string[], rng: () => number = Math.random): Song[] {
  const age = new Map(played.map((id, i) => [id, i]));
  const fresh = pool.filter((s) => !age.has(s.id));
  const stale = pool.filter((s) => age.has(s.id)).sort((a, b) => age.get(a.id)! - age.get(b.id)!);
  return [...shuffle(fresh, rng), ...stale];
}

/** Añade al historial (sin duplicados, lo más reciente al final) y lo recorta. */
export function rememberPlayed(played: string[], ids: string[], max = 5000): string[] {
  if (!ids.length) return played;
  const fresh = new Set(ids);
  return [...played.filter((id) => !fresh.has(id)), ...fresh].slice(-max);
}

export function filterSongs(songs: Song[], config: GameConfig): Song[] {
  return songs.filter((s) => {
    if (s.year < config.yearFrom || s.year > config.yearTo) return false;
    if (s.custom) return true; // las canciones propias solo se filtran por año
    if (config.genres.length && !s.genres.some((g) => config.genres.includes(g))) return false;
    if (config.countries.length && !s.countries.some((c) => config.countries.includes(c))) return false;
    return true;
  });
}
