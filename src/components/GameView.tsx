import { Check, Clock, Crown, Flag, Frown, Layers, LogOut, Mic, ShoppingBag, SkipForward, Swords, Trophy, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { resolvePreview } from '../audio/preview';
import {
  activeTeam,
  BUY_CARD_COST,
  insertSorted,
  canPerform,
  deckLeft,
  MAX_TOKENS,
  namedOf,
  outcome,
  rulesOf,
  slotYearRange,
} from '../game/engine';
import type { GameAction, GameState, Song, Team } from '../game/types';
import { Confetti } from './Confetti';
import { Modal } from './Modal';
import { Player, prefetch, stopAudio } from './Player';
import { MysteryCard, SongCard } from './SongCard';
import { Timeline, type SlotMark } from './Timeline';
import { Tokens } from './Tokens';
import { YearPicker } from './YearPicker';

interface Props {
  game: GameState;
  /** null = dispositivo anfitrión (control total). */
  myTeamId: string | null;
  isHost: boolean;
  dispatch: (action: GameAction) => void;
  onExit: () => void;
  onRematch?: () => void;
}

const ease = [0.16, 1, 0.3, 1] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function useArtwork(song: Song | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  const id = song?.id;
  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    if (song && song.id !== 'hidden') resolvePreview(song).then((p) => !cancelled && setSrc(p?.artwork ?? null));
    return () => {
      cancelled = true;
    };
    // El objeto se recrea en cada sincronización: lo identificamos por id
  }, [id]);
  return src;
}

function useCountdown(deadline: number | null): number | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

function Scoreboard({ game, onSelect }: { game: GameState; onSelect: (id: string) => void }) {
  return (
    <div className="scoreboard" role="list" aria-label="Marcador">
      {game.teams.map((t, i) => {
        const count = game.timelines[t.id].length;
        const isActive = i === game.activeIdx && game.phase !== 'finished';
        return (
          <button
            key={t.id}
            role="listitem"
            type="button"
            className="score"
            style={{ '--team': t.color } as CSSProperties}
            onClick={() => onSelect(t.id)}
            aria-current={isActive}
          >
            {isActive && <motion.span layoutId="active-score" className="active-bg" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
            <span className="name">
              <span className="dot" />
              {t.name}
            </span>
            <span className="row spread" style={{ flexWrap: 'nowrap' }}>
              <span className="count">
                <motion.span key={count} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ display: 'inline-block' }}>
                  {count}
                </motion.span>
                <small>/{game.config.cardsToWin}</small>
              </span>
              <Tokens n={t.tokens} />
            </span>
            <div className="bar">
              <div style={{ width: `${Math.min(100, (count / game.config.cardsToWin) * 100)}%` }} />
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Finished({ game, isHost, onExit, onRematch }: Pick<Props, 'game' | 'isHost' | 'onExit' | 'onRematch'>) {
  const rules = rulesOf(game);
  const byId = Object.fromEntries(game.teams.map((t) => [t.id, t]));
  const winners = game.winnerIds.map((id) => byId[id]).filter(Boolean);
  const won = winners.length > 0 && !game.lost;
  const title = rules.coop
    ? won
      ? '¡Lo habéis conseguido!'
      : 'Sin fichas…'
    : winners.length > 1
      ? '¡Empate!'
      : `¡Gana ${winners[0]?.name ?? ''}!`;
  const sorted = [...game.teams].sort((a, b) => game.timelines[b.id].length - game.timelines[a.id].length);
  return (
    <div className="game">
      {won && <Confetti count={110} originY={0.3} />}
      <motion.div className="podium" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
        <motion.div
          className="trophy"
          style={{ '--team': winners[0]?.color } as CSSProperties}
          initial={{ scale: 0.3, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}
        >
          {won ? <Trophy size={48} strokeWidth={1.8} /> : <Frown size={48} strokeWidth={1.8} />}
        </motion.div>
        <h1>{title}</h1>
        <p className="text-2">
          {rules.coop
            ? `${game.timelines[game.teams[0].id].length} de ${game.config.cardsToWin} cartas en ${plural(game.turn, 'turno', 'turnos')}`
            : winners.length > 1
              ? winners.map((w) => w.name).join(' y ')
              : `${plural(game.turn, 'turno', 'turnos')} · modo ${rules.label}`}
        </p>
        {isHost && (
          <div className="actions" style={{ marginTop: 12 }}>
            {onRematch && (
              <button className="btn primary big" onClick={onRematch}>
                Revancha
              </button>
            )}
            <button className="btn ghost big" onClick={onExit}>
              Nueva partida
            </button>
          </div>
        )}
      </motion.div>
      {sorted.map((t, i) => (
        <motion.section
          key={t.id}
          className="rank"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease, delay: 0.25 + i * 0.08 }}
        >
          <div className="rank-head">
            <span className="rank-pos">{i + 1}</span>
            <span className="dot" style={{ '--team': t.color } as CSSProperties} />
            <strong className="grow">{t.name}</strong>
            {game.winnerIds.includes(t.id) && <Crown size={18} color="var(--gold)" />}
            <span className="num muted">{plural(game.timelines[t.id].length, 'carta', 'cartas')}</span>
          </div>
          <Timeline cards={game.timelines[t.id]} />
        </motion.section>
      ))}
      {!isHost && (
        <button className="btn ghost" onClick={onExit}>
          Salir
        </button>
      )}
    </div>
  );
}

/** La carta oculta se da la vuelta: el único gran momento animado de cada turno. */
function RevealCard({ song, artwork }: { song: Song; artwork: string | null }) {
  return (
    <div className="reveal-stage">
      <motion.div
        className="flip"
        initial={{ rotateY: 0, scale: 0.9 }}
        animate={{ rotateY: 180, scale: 1 }}
        transition={{ duration: 0.9, ease, delay: 0.1 }}
      >
        <div className="face">
          <MysteryCard big />
        </div>
        <div className="face back">
          <SongCard song={song} big artwork={artwork} />
        </div>
      </motion.div>
    </div>
  );
}

function Requirement({ ok, label }: { ok: boolean | null; label: string }) {
  return (
    <span className={ok === null ? '' : ok ? 'yes' : 'no'}>
      {ok === null ? null : ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
      {label}
    </span>
  );
}

export function GameView({ game, myTeamId, isHost, dispatch, onExit, onRematch }: Props) {
  const active = activeTeam(game);
  const rules = rulesOf(game);
  const [viewTeam, setViewTeam] = useState<string | null>(null);
  const [challenger, setChallenger] = useState<string | null>(null);
  const [challengeSlot, setChallengeSlot] = useState<number | null>(null);
  const [challengeYear, setChallengeYear] = useState(1990);
  const [confirmExit, setConfirmExit] = useState(false);
  const secondsLeft = useCountdown(game.phase === 'turn' ? game.deadline : null);
  const artwork = useArtwork(game.phase === 'reveal' ? game.current : null);
  const can = (a: GameAction) => canPerform(game, a, myTeamId);
  const teamById = useMemo(() => Object.fromEntries(game.teams.map((t) => [t.id, t])), [game.teams]);

  useEffect(() => {
    setChallenger(null);
    setChallengeSlot(null);
  }, [game.phase, game.turn]);
  useEffect(() => {
    if (isHost) prefetch(game.deck[0]);
  }, [isHost, game.deck]);
  useEffect(() => {
    if (game.phase === 'finished') stopAudio();
  }, [game.phase]);

  if (game.phase === 'finished') return <Finished game={game} isHost={isHost} onExit={onExit} onRematch={onRematch} />;

  const timeline = game.timelines[active.id];
  const isMyTurn = myTeamId === null || myTeamId === active.id;
  const out = outcome(game);
  const result = game.result;
  const winner = out?.winnerId ? teamById[out.winnerId] : null;
  // En cooperativo, el turno rota entre los jugadores del único equipo
  const speaker = rules.coop && active.members.length ? active.members[(game.turn - 1) % active.members.length] : null;

  const marks: SlotMark[] = game.challenges.map((c) => ({ slot: c.slot, label: teamById[c.teamId]?.name ?? '?', color: teamById[c.teamId]?.color ?? '#fff' }));
  if (game.phase !== 'turn' && game.slot !== null) marks.unshift({ slot: game.slot, label: active.name, color: active.color });

  const selectingChallenge = game.phase === 'challenge' && challenger !== null;
  const timelineSelectable = (game.phase === 'turn' && can({ type: 'SELECT_SLOT', slot: 0 })) || selectingChallenge;

  const onSlot = (slot: number) => {
    if (game.phase === 'turn') {
      dispatch({ type: 'SELECT_SLOT', slot });
      if (rules.needsYear) {
        // Propuesta de año por defecto: el centro del hueco elegido
        const [lo, hi] = slotYearRange(timeline, slot, game.config.yearFrom, game.config.yearTo);
        dispatch({ type: 'SET_YEAR', year: Math.round((lo + hi) / 2) });
      }
    } else if (selectingChallenge) {
      if (rules.needsYear) {
        setChallengeSlot(slot);
        const [lo, hi] = slotYearRange(timeline, slot, game.config.yearFrom, game.config.yearTo);
        setChallengeYear(Math.round((lo + hi) / 2));
      } else {
        dispatch({ type: 'CHALLENGE', teamId: challenger!, slot });
        setChallenger(null);
      }
    }
  };

  // Equipos cuyo acierto de viva voz decide algo en esta revelación
  const judged: Team[] = [];
  if (result && !result.timedOut && !rules.coop) {
    if (rules.needsNames) {
      if (result.placementCorrect) judged.push(active);
      for (const c of result.challengeResults) if (c.correct && teamById[c.teamId]) judged.push(teamById[c.teamId]);
    } else if (rules.canEarn && active.tokens < MAX_TOKENS) {
      judged.push(active);
    }
  }

  let verdict: { tone: 'ok' | 'bad' | 'neutral'; text: string } | null = null;
  if (game.phase === 'reveal' && result && out) {
    if (result.timedOut) verdict = { tone: 'bad', text: rules.coop ? 'Se acabó el tiempo: perdéis una ficha' : 'Se acabó el tiempo' };
    else if (winner && winner.id === active.id) verdict = { tone: 'ok', text: rules.coop ? '¡Bien colocada!' : `¡${active.name} se queda la carta!` };
    else if (winner) verdict = { tone: 'ok', text: `¡${winner.name} roba la carta!` };
    else if (out.activeMissedRequirements)
      verdict = { tone: 'neutral', text: rules.needsYear ? 'Bien colocada… ¿acertaron artista, título y año?' : 'Bien colocada… ¿acertaron artista y título?' };
    else verdict = { tone: 'bad', text: rules.coop ? 'Fallo: perdéis una ficha' : 'Fallo: la carta se descarta' };
  }
  const celebrate = game.phase === 'reveal' && !!result && (result.placementCorrect || result.challengeResults.some((c) => c.correct));

  return (
    <div className="game">
      <div className="topbar">
        <div className="meta">
          <span>Turno {game.turn}</span>
          <span>
            <Layers size={15} /> {deckLeft(game)}
          </span>
          <span className="pill">{rules.label}</span>
        </div>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          {secondsLeft !== null && (
            <span className={`timer${secondsLeft <= 10 ? ' low' : ''}`}>
              <Clock size={18} /> {secondsLeft}s
            </span>
          )}
          <button className="icon-btn" onClick={() => setConfirmExit(true)} aria-label="Salir de la partida">
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <Scoreboard game={game} onSelect={setViewTeam} />

      <AnimatePresence mode="wait">
        <motion.div
          key={`head-${game.turn}`}
          className="turn-head"
          style={{ '--team': active.color } as CSSProperties}
          initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
          transition={{ duration: 0.45, ease }}
        >
          <h2>
            {rules.coop ? (
              speaker ? (
                <>
                  Le toca a <span className="team">{speaker}</span>
                </>
              ) : (
                'Vuestro turno'
              )
            ) : (
              <>
                Turno de <span className="team">{active.name}</span>
              </>
            )}
          </h2>
          {!rules.coop && active.members.length > 0 && <span className="who">{active.members.join(' · ')}</span>}
          {myTeamId && myTeamId === active.id && game.phase === 'turn' && (
            <span className="badge-go">
              <Mic size={16} /> ¡Os toca!
            </span>
          )}
        </motion.div>
      </AnimatePresence>

      {game.phase === 'reveal' && game.current ? (
        <div className="stack" style={{ alignItems: 'center' }}>
          {celebrate && <Confetti key={game.turn} />}
          <RevealCard key={game.turn} song={game.current} artwork={artwork} />
          {verdict && (
            <motion.div
              key={verdict.text}
              className={`verdict ${verdict.tone}`}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease, delay: 0.55 }}
              role="status"
            >
              {verdict.tone === 'ok' ? <Check size={20} strokeWidth={3} /> : verdict.tone === 'bad' ? <X size={20} strokeWidth={3} /> : <Flag size={18} />}
              {verdict.text}
            </motion.div>
          )}
        </div>
      ) : (
        game.current &&
        (isHost ? (
          <Player song={game.current} onMissing={() => dispatch({ type: 'SKIP', free: true })} />
        ) : (
          <div className="player">
            <div className="disc-wrap">
              <div className="disc spin" />
            </div>
            <span className="disc-hint">La música suena en el dispositivo principal</span>
          </div>
        ))
      )}

      {game.phase === 'turn' && (
        <p className="hint">
          {isMyTurn
            ? game.slot === null
              ? 'Toca el hueco donde creéis que va la canción'
              : rules.needsYear
                ? 'Decid artista y título en voz alta, elegid el año y confirmad'
                : rules.needsNames
                  ? 'Decid artista y título en voz alta y confirmad'
                  : 'Si estáis seguros, confirmad'
            : `Esperando a que ${active.name} coloque la carta…`}
        </p>
      )}
      {game.phase === 'challenge' && (
        <p className="hint">
          {selectingChallenge
            ? challengeSlot === null
              ? `${teamById[challenger!].name}: toca el hueco donde creéis que va de verdad`
              : `${teamById[challenger!].name}: ¿en qué año salió?`
            : 'Antes de revelar… ¿alguien cree que está mal?'}
        </p>
      )}

      {game.phase === 'reveal' && game.current && winner?.id === active.id ? (
        // Acierto: la carta entra en la línea del tiempo del equipo
        <Timeline cards={insertSorted(timeline, game.current)} newCardId={game.current.id} />
      ) : (
        <Timeline
          cards={timeline}
          selectable={timelineSelectable}
          selectedSlot={game.phase === 'turn' ? game.slot : null}
          onSelect={onSlot}
          marks={game.phase === 'turn' ? [] : marks}
          correctSlots={game.phase === 'reveal' ? result?.correctSlots : undefined}
          revealSlot={game.phase === 'reveal' ? game.slot : null}
        />
      )}

      {game.phase === 'turn' && rules.needsYear && game.slot !== null && game.yearGuess !== null && can({ type: 'SET_YEAR', year: 0 }) && (
        <YearPicker value={game.yearGuess} onChange={(year) => dispatch({ type: 'SET_YEAR', year })} />
      )}

      {game.phase === 'turn' && (
        <div className="actions">
          {can({ type: 'CONFIRM' }) && (
            <button
              className="btn primary big"
              disabled={game.slot === null || (rules.needsYear && game.yearGuess === null)}
              onClick={() => dispatch({ type: 'CONFIRM' })}
            >
              <Check size={20} strokeWidth={3} /> Confirmar
            </button>
          )}
          {can({ type: 'SKIP' }) && (
            <button className="btn ghost" disabled={active.tokens < 1 || deckLeft(game) === 0} onClick={() => dispatch({ type: 'SKIP' })}>
              <SkipForward size={18} /> Saltar <Tokens n={1} />
            </button>
          )}
          {can({ type: 'BUY_CARD' }) && (
            <button className="btn ghost" disabled={active.tokens < BUY_CARD_COST || deckLeft(game) === 0} onClick={() => dispatch({ type: 'BUY_CARD' })}>
              <ShoppingBag size={18} /> Comprar carta <Tokens n={BUY_CARD_COST} />
            </button>
          )}
        </div>
      )}

      {game.phase === 'challenge' && (
        <div className="challenge-panel">
          <h3 className="row" style={{ gap: 8 }}>
            <Swords size={22} /> ¡Temazo!
          </h3>
          <p className="muted small center" style={{ maxWidth: '44ch' }}>
            Gastad una ficha y elegid otro hueco. Si {active.name} falla y vosotros acertáis, os quedáis la carta.
          </p>
          <div className="actions">
            {game.teams
              .filter((t) => t.id !== active.id && can({ type: 'CHALLENGE', teamId: t.id, slot: 0 }))
              .map((t) => {
                const existing = game.challenges.find((c) => c.teamId === t.id);
                if (existing)
                  return (
                    <button
                      key={t.id}
                      className="btn sm challenger on"
                      style={{ '--team': t.color } as CSSProperties}
                      onClick={() => dispatch({ type: 'CANCEL_CHALLENGE', teamId: t.id })}
                    >
                      <Check size={16} /> {t.name} desafía · retirar
                    </button>
                  );
                return (
                  <button
                    key={t.id}
                    className={`btn sm ghost challenger${challenger === t.id ? ' on' : ''}`}
                    style={{ '--team': t.color } as CSSProperties}
                    disabled={t.tokens < 1}
                    onClick={() => {
                      setChallengeSlot(null);
                      setChallenger(challenger === t.id ? null : t.id);
                    }}
                  >
                    <span className="dot" /> {t.name} <Tokens n={t.tokens} />
                  </button>
                );
              })}
          </div>
          {selectingChallenge && challengeSlot !== null && rules.needsYear && (
            <>
              <YearPicker value={challengeYear} onChange={setChallengeYear} />
              <button
                className="btn cyan"
                onClick={() => {
                  dispatch({ type: 'CHALLENGE', teamId: challenger!, slot: challengeSlot, yearGuess: challengeYear });
                  setChallenger(null);
                  setChallengeSlot(null);
                }}
              >
                <Swords size={18} /> Desafiar con {challengeYear}
              </button>
            </>
          )}
          {isHost ? (
            <button className="btn primary big" onClick={() => dispatch({ type: 'REVEAL' })}>
              Revelar carta
            </button>
          ) : (
            <span className="muted small">El dispositivo principal revelará la carta</span>
          )}
        </div>
      )}

      {game.phase === 'reveal' && result && (
        <motion.div
          className="stack"
          style={{ alignItems: 'center' }}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease, delay: 0.7 }}
        >
          {judged.length > 0 && (
            <div className="judge">
              <span className="label center" style={{ display: 'block' }}>
                {rules.needsNames ? '¿Qué acertaron en voz alta?' : `¿${active.name} acertó artista y título? Ganan una ficha`}
              </span>
              {judged.map((t) => {
                const named = namedOf(game, t.id);
                const yearGuess = t.id === active.id ? game.yearGuess : game.challenges.find((c) => c.teamId === t.id)?.yearGuess;
                return (
                  <div key={t.id} className="judge-row">
                    <span className="row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
                      <span className="dot" style={{ '--team': t.color } as CSSProperties} />
                      <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</strong>
                      {rules.needsYear && yearGuess != null && (
                        <span className={`pill num`} style={{ color: yearGuess === game.current?.year ? 'var(--ok)' : '#ff8a8a' }}>
                          {yearGuess}
                        </span>
                      )}
                    </span>
                    {(['artist', 'title'] as const).map((field) => (
                      <button
                        key={field}
                        type="button"
                        className="toggle-chip"
                        aria-pressed={named[field]}
                        disabled={!isHost}
                        onClick={() => dispatch({ type: 'TOGGLE_NAMED', teamId: t.id, field })}
                      >
                        {named[field] ? <Check size={15} strokeWidth={3} /> : null}
                        {field === 'artist' ? 'Artista' : 'Título'}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
          {rules.needsNames && result.placementCorrect && (
            <div className="req" aria-label={`Requisitos de ${active.name}`}>
              <Requirement ok label="Posición" />
              <Requirement ok={namedOf(game, active.id).artist} label="Artista" />
              <Requirement ok={namedOf(game, active.id).title} label="Título" />
              {rules.needsYear && <Requirement ok={game.yearGuess === game.current?.year} label={`Año (${game.yearGuess ?? '—'})`} />}
            </div>
          )}
          {out?.earnsToken && <span className="pill" style={{ color: 'var(--gold)' }}>+1 ficha para {active.name}</span>}
          {isHost ? (
            <button className="btn primary big" onClick={() => dispatch({ type: 'NEXT', now: Date.now() })}>
              Siguiente turno
            </button>
          ) : (
            <span className="muted small">Esperando al dispositivo principal…</span>
          )}
        </motion.div>
      )}

      <AnimatePresence>
        {viewTeam && teamById[viewTeam] && (
          <Modal key="team" title={teamById[viewTeam].name} onClose={() => setViewTeam(null)}>
            <div className="row spread" style={{ marginBottom: 8 }}>
              <span className="text-2 small">{teamById[viewTeam].members.join(' · ') || 'Sin jugadores apuntados'}</span>
              <Tokens n={teamById[viewTeam].tokens} showEmpty />
            </div>
            <Timeline cards={game.timelines[viewTeam]} />
          </Modal>
        )}
        {confirmExit && (
          <Modal key="exit" title="¿Salir de la partida?" onClose={() => setConfirmExit(false)}>
            <p className="text-2" style={{ marginBottom: 20 }}>
              {isHost ? 'La partida terminará para todos los jugadores.' : 'Podrás volver a entrar con el mismo código.'}
            </p>
            <div className="actions">
              <button className="btn ghost" onClick={() => setConfirmExit(false)}>
                Seguir jugando
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  stopAudio();
                  setConfirmExit(false);
                  onExit();
                }}
              >
                <LogOut size={18} /> Salir
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
