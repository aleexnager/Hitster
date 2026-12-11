import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG, parseSongLines } from '../data/catalog';
import { TEAM_COLORS } from '../data/taxonomy';
import {
  canPerform,
  createGame,
  DEFAULT_CONFIG,
  filterSongs,
  freshFirst,
  gameReducer,
  MODE_RULES,
  redactForGuests,
  rememberPlayed,
} from '../game/engine';
import type { GameAction, GameConfig, GameState, Song } from '../game/types';
import { HostSession, type PlayerInfo } from '../net/session';
import { load, save } from '../storage';

export interface TeamDraft {
  id: string;
  name: string;
  color: string;
  members: string[];
}

export type RoomStatus = 'closed' | 'opening' | 'open' | 'error';

/** single: un dispositivo «maestro» para todos; multi: cada equipo se une desde su móvil. */
export type PlayMode = 'single' | 'multi';

export const COOP_TEAM_ID = 'coop';

const K = {
  config: 'temazos.config',
  teams: 'temazos.teams',
  custom: 'temazos.customSongs',
  game: 'temazos.game',
  room: 'temazos.room',
  playMode: 'temazos.playMode',
  /** Ids de las canciones que ya han sonado en este dispositivo, de la más antigua a la más reciente. */
  played: 'temazos.played',
};

/** Las partidas guardadas por versiones anteriores no tienen los campos de los modos. */
function loadGame(): GameState | null {
  const g = load<GameState | null>(K.game, null);
  return g && g.named && g.config?.mode ? g : null;
}

const DEFAULT_TEAMS: TeamDraft[] = [
  { id: 't1', name: 'Equipo Rosa', color: TEAM_COLORS[0], members: [] },
  { id: 't2', name: 'Equipo Azul', color: TEAM_COLORS[1], members: [] },
];

export function newTeam(existing: TeamDraft[]): TeamDraft {
  const used = new Set(existing.map((t) => t.color));
  const color = TEAM_COLORS.find((c) => !used.has(c)) ?? TEAM_COLORS[existing.length % TEAM_COLORS.length];
  return { id: `t${Date.now().toString(36)}`, name: `Equipo ${existing.length + 1}`, color, members: [] };
}

/** Canciones de la fuente elegida (catálogo, propias o ambas), antes de aplicar filtros. */
export function sourceSongs(config: GameConfig, customRaw: string): Song[] {
  const custom = parseSongLines(customRaw, true).songs;
  return config.source === 'catalog' ? CATALOG : config.source === 'custom' ? custom : [...CATALOG, ...custom];
}

export function buildPool(config: GameConfig, customRaw: string): Song[] {
  return filterSongs(sourceSongs(config, customRaw), config);
}

interface RoomPersist {
  code: string;
  players: PlayerInfo[];
}

export function useHostGame() {
  const [config, setConfig] = useState<GameConfig>(() => ({ ...DEFAULT_CONFIG, ...load(K.config, {}) }));
  const [teams, setTeams] = useState<TeamDraft[]>(() => load(K.teams, DEFAULT_TEAMS));
  const [customRaw, setCustomRaw] = useState<string>(() => load(K.custom, ''));
  const [game, setGame] = useState<GameState | null>(loadGame);
  const [playMode, setPlayMode] = useState<PlayMode>(() => load(K.playMode, 'single'));
  const [players, setPlayers] = useState<PlayerInfo[]>(() => load<RoomPersist | null>(K.room, null)?.players ?? []);
  const [roomStatus, setRoomStatus] = useState<RoomStatus>('closed');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [played, setPlayed] = useState<string[]>(() => load(K.played, []));
  const session = useRef<HostSession | null>(null);
  const playersRef = useRef(players);
  playersRef.current = players;

  useEffect(() => save(K.config, config), [config]);
  useEffect(() => save(K.teams, teams), [teams]);
  useEffect(() => save(K.custom, customRaw), [customRaw]);
  useEffect(() => save(K.playMode, playMode), [playMode]);
  useEffect(() => save(K.game, game), [game]);
  useEffect(() => save(K.room, code ? { code, players } : null), [code, players]);
  useEffect(() => save(K.played, played), [played]);

  const pool = useMemo(() => buildPool(config, customRaw), [config, customRaw]);
  const freshCount = useMemo(() => {
    const seen = new Set(played);
    return pool.filter((s) => !seen.has(s.id)).length;
  }, [pool, played]);

  // Historial: cada canción que llega a sonar (o que se reparte de inicio) se recuerda para
  // que las próximas partidas empiecen por las que todavía no han salido.
  const recorded = useRef(new Set<string>());
  useEffect(() => {
    if (!game) return;
    const ids = [...Object.values(game.timelines).flat(), ...(game.current ? [game.current] : [])]
      .map((s) => s.id)
      .filter((id) => !recorded.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => recorded.current.add(id));
    setPlayed((p) => rememberPlayed(p, ids));
  }, [game]);

  const openRoom = useCallback((reuseCode?: string) => {
    if (session.current) return;
    setRoomError(null);
    session.current = new HostSession(
      {
        onStatus: (status, detail) => {
          setRoomStatus(status);
          if (detail) setRoomError(detail);
        },
        onHello: (clientId, name) =>
          setPlayers((ps) => {
            const known = ps.find((p) => p.clientId === clientId);
            if (known) return ps.map((p) => (p.clientId === clientId ? { ...p, name, connected: true } : p));
            return [...ps, { clientId, name, teamId: null, connected: true }];
          }),
        onPickTeam: (clientId, teamId) =>
          setPlayers((ps) => ps.map((p) => (p.clientId === clientId ? { ...p, teamId: teamId || null } : p))),
        onDisconnect: (clientId) =>
          setPlayers((ps) => ps.map((p) => (p.clientId === clientId ? { ...p, connected: false } : p))),
        onAction: (clientId, action) => {
          const teamId = playersRef.current.find((p) => p.clientId === clientId)?.teamId;
          if (!teamId) return;
          setGame((g) => (g && canPerform(g, action, teamId) ? gameReducer(g, action) : g));
        },
      },
      reuseCode,
    );
    setCode(session.current.code);
  }, []);

  const closeRoom = useCallback(() => {
    session.current?.destroy();
    session.current = null;
    setCode(null);
    setRoomStatus('closed');
    setPlayers([]);
  }, []);

  // Si la página se recarga con una sala abierta, la reabrimos con el mismo código
  useEffect(() => {
    const persisted = load<RoomPersist | null>(K.room, null);
    if (persisted?.code) openRoom(persisted.code);
    return () => {
      session.current?.destroy();
      session.current = null;
    };
  }, [openRoom]);

  // En cooperativo todos juegan en un único equipo
  const effectiveTeams = useMemo<TeamDraft[]>(
    () =>
      MODE_RULES[config.mode]?.coop
        ? [{ id: COOP_TEAM_ID, name: 'Todos juntos', color: '#3df5b0', members: teams.flatMap((t) => t.members) }]
        : teams,
    [config.mode, teams],
  );
  const lobbyTeams = game ? game.teams : effectiveTeams;
  useEffect(() => {
    session.current?.broadcast({
      teams: lobbyTeams.map(({ id, name, color }) => ({ id, name, color })),
      players,
      game: game ? redactForGuests(game) : null,
    });
  }, [lobbyTeams, players, game, code]);

  const dispatch = useCallback((action: GameAction) => {
    setGame((g) => (g ? gameReducer(g, action) : g));
  }, []);

  // Temporizador del turno (solo el anfitrión decide cuándo vence)
  useEffect(() => {
    if (!game?.deadline || game.phase !== 'turn') return;
    const ms = Math.max(0, game.deadline - Date.now());
    const id = setTimeout(() => dispatch({ type: 'TIMEOUT' }), ms);
    return () => clearTimeout(id);
  }, [game?.deadline, game?.phase, dispatch]);

  const startGame = useCallback(() => {
    // Los jugadores conectados desde su móvil aparecen como miembros de su equipo
    const withOnline = effectiveTeams.map((t) => ({
      ...t,
      members: [...t.members, ...playersRef.current.filter((p) => p.teamId === t.id).map((p) => p.name)],
    }));
    recorded.current = new Set();
    setGame(createGame(config, withOnline, freshFirst(pool, played), Date.now()));
  }, [config, effectiveTeams, pool, played]);

  const rematch = useCallback(() => {
    if (!game) return;
    recorded.current = new Set();
    setGame(createGame(game.config, game.teams, freshFirst(buildPool(game.config, customRaw), played), Date.now()));
  }, [game, customRaw, played]);

  const resetPlayed = useCallback(() => setPlayed([]), []);

  const endGame = useCallback(() => setGame(null), []);

  const assignPlayer = useCallback((clientId: string, teamId: string | null) => {
    setPlayers((ps) => ps.map((p) => (p.clientId === clientId ? { ...p, teamId } : p)));
  }, []);

  const removePlayer = useCallback((clientId: string) => {
    setPlayers((ps) => ps.filter((p) => p.clientId !== clientId));
  }, []);

  return {
    config,
    setConfig,
    teams,
    setTeams,
    effectiveTeams,
    playMode,
    setPlayMode,
    customRaw,
    setCustomRaw,
    pool,
    freshCount,
    playedCount: played.length,
    resetPlayed,
    game,
    dispatch,
    startGame,
    rematch,
    endGame,
    room: { code, status: roomStatus, error: roomError, players, open: openRoom, close: closeRoom, assignPlayer, removePlayer },
  };
}

export type HostGame = ReturnType<typeof useHostGame>;
