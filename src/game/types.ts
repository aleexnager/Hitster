export interface Song {
  id: string;
  title: string;
  artist: string;
  year: number;
  genres: string[];
  countries: string[];
  custom?: boolean;
}

export type SongSource = 'catalog' | 'custom' | 'both';

/**
 * Modos oficiales de Hitster:
 * - original: basta con colocar bien la carta.
 * - pro: colocar + decir artista y título.
 * - experto: colocar + artista + título + año exacto.
 * - coop: un único equipo contra el juego; cada fallo cuesta una ficha.
 */
export type GameMode = 'original' | 'pro' | 'experto' | 'coop';

export interface GameConfig {
  mode: GameMode;
  yearFrom: number;
  yearTo: number;
  /** Vacío = todos los géneros. */
  genres: string[];
  /** Vacío = todos los países. */
  countries: string[];
  source: SongSource;
  cardsToWin: number;
  /** Permite a otros equipos desafiar la colocación gastando una ficha (no aplica en cooperativo). */
  challenges: boolean;
  /** 0 = sin límite de tiempo. */
  turnSeconds: number;
  /** Margen de años aceptado al colocar una carta (0 = exacto). */
  yearTolerance: number;
}

export interface Team {
  id: string;
  name: string;
  color: string;
  members: string[];
  tokens: number;
}

export type Phase = 'turn' | 'challenge' | 'reveal' | 'finished';

export interface Challenge {
  teamId: string;
  slot: number;
  /** Año propuesto por el desafiante (solo modo experto). */
  yearGuess?: number;
}

export interface Named {
  artist: boolean;
  title: boolean;
}

/** Resultado de la colocación al revelar. Quién se queda la carta se deriva con `outcome()`. */
export interface RevealResult {
  placementCorrect: boolean;
  correctSlots: number[];
  challengeResults: { teamId: string; correct: boolean }[];
  timedOut: boolean;
}

export interface GameState {
  config: GameConfig;
  teams: Team[];
  timelines: Record<string, Song[]>;
  deck: Song[];
  /** Solo presente en vistas redactadas (invitados), donde `deck` va vacío. */
  deckLeft?: number;
  current: Song | null;
  activeIdx: number;
  phase: Phase;
  slot: number | null;
  /** Año exacto propuesto por el equipo activo (modo experto). */
  yearGuess: number | null;
  challenges: Challenge[];
  result: RevealResult | null;
  /** Qué ha acertado cada equipo de viva voz; lo marca el anfitrión al revelar. */
  named: Record<string, Named>;
  winnerIds: string[];
  /** Modo cooperativo: se han agotado las fichas. */
  lost: boolean;
  turn: number;
  /** Epoch ms en el que vence el turno; null sin temporizador. */
  deadline: number | null;
}

export type GameAction =
  | { type: 'SELECT_SLOT'; slot: number }
  | { type: 'SET_YEAR'; year: number }
  | { type: 'CONFIRM' }
  | { type: 'SKIP'; free?: boolean }
  | { type: 'BUY_CARD' }
  | { type: 'CHALLENGE'; teamId: string; slot: number; yearGuess?: number }
  | { type: 'CANCEL_CHALLENGE'; teamId: string }
  | { type: 'REVEAL' }
  | { type: 'TOGGLE_NAMED'; teamId: string; field: keyof Named }
  | { type: 'NEXT'; now: number }
  | { type: 'TIMEOUT' };
