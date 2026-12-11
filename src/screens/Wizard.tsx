import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  ChevronRight,
  HeartHandshake,
  ListMusic,
  Pencil,
  Play,
  Plus,
  Smartphone,
  Square,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Modal } from '../components/Modal';
import { Player, stopAudio, unlockAudio } from '../components/Player';
import { Stepper } from '../components/Stepper';
import { Switch } from '../components/Switch';
import { Tokens } from '../components/Tokens';
import { CATALOG, parseSongLines } from '../data/catalog';
import { COUNTRIES, COUNTRY_PRESETS, DECADES, GENRES, TEAM_COLORS } from '../data/taxonomy';
import { filterSongs, minDeckSize, MODE_RULES } from '../game/engine';
import type { GameConfig, GameMode, SongSource } from '../game/types';
import { newTeam, sourceSongs, type HostGame, type PlayMode, type TeamDraft } from '../host/useHostGame';

const THIS_YEAR = new Date().getFullYear();
const ease = [0.16, 1, 0.3, 1] as const;

export function joinUrl(code: string): string {
  return `${new URL(import.meta.env.BASE_URL, location.origin).href}?join=${code}`;
}

function toggle(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function Option({ selected, onClick, icon, title, children, tint, aside }: {
  selected: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  children: ReactNode;
  tint: string;
  aside?: ReactNode;
}) {
  return (
    <button type="button" className="option" aria-pressed={selected} onClick={onClick} style={{ '--tint': tint } as CSSProperties}>
      <span className="glyph">{icon}</span>
      <span>
        <h3>{title}</h3>
        <p>{children}</p>
        {aside && <span style={{ display: 'flex', marginTop: 10 }}>{aside}</span>}
      </span>
      <span className="check">{selected && <Check size={16} strokeWidth={3} />}</span>
    </button>
  );
}

/* ---------- Paso 1: dispositivos ---------- */

function DeviceStep({ value, onChange }: { value: PlayMode; onChange: (m: PlayMode) => void }) {
  return (
    <>
      <Option selected={value === 'single'} onClick={() => onChange('single')} icon={<Smartphone size={28} />} title="Un solo dispositivo" tint="var(--primary)">
        Este móvil o portátil es el maestro: suena la música y os lo vais pasando para colocar las cartas.
      </Option>
      <Option selected={value === 'multi'} onClick={() => onChange('multi')} icon={<Wifi size={28} />} title="Cada equipo con su móvil" tint="var(--cyan)">
        Este dispositivo pone la música (conéctalo al altavoz) y cada equipo se une escaneando un QR para jugar desde su móvil.
      </Option>
    </>
  );
}

/* ---------- Paso 2: modo ---------- */

const MODE_META: Record<GameMode, { icon: ReactNode; tint: string }> = {
  original: { icon: <ListMusic size={28} />, tint: 'var(--primary)' },
  pro: { icon: <Zap size={28} />, tint: 'var(--cyan)' },
  experto: { icon: <Brain size={28} />, tint: 'var(--d80)' },
  coop: { icon: <HeartHandshake size={28} />, tint: 'var(--d00)' },
};

function ModeStep({ value, onChange }: { value: GameMode; onChange: (m: GameMode) => void }) {
  return (
    <>
      {(Object.keys(MODE_RULES) as GameMode[]).map((mode) => {
        const rules = MODE_RULES[mode];
        return (
          <Option
            key={mode}
            selected={value === mode}
            onClick={() => onChange(mode)}
            icon={MODE_META[mode].icon}
            title={rules.label}
            tint={MODE_META[mode].tint}
            aside={
              <span className="pill">
                <Tokens n={rules.startingTokens} /> {rules.startingTokens} fichas{rules.canEarn ? ' · se ganan más' : ''}
              </span>
            }
          >
            {rules.summary}
          </Option>
        );
      })}
    </>
  );
}

/* ---------- Paso 3: jugadores ---------- */

function MemberAdder({ onAdd, placeholder = 'Añadir nombre' }: { onAdd: (name: string) => void; placeholder?: string }) {
  const [name, setName] = useState('');
  const submit = () => {
    const n = name.trim();
    if (n) onAdd(n);
    setName('');
  };
  return (
    <form
      className="member-add"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input type="text" value={name} maxLength={24} placeholder={placeholder} onChange={(e) => setName(e.target.value)} aria-label={placeholder} />
      <button type="submit" aria-label="Añadir" disabled={!name.trim()}>
        <Plus size={16} />
      </button>
    </form>
  );
}

function TeamRow({ team, onChange, onRemove, canRemove, online }: {
  team: TeamDraft;
  onChange: (t: TeamDraft) => void;
  onRemove: () => void;
  canRemove: boolean;
  online: string[];
}) {
  const nextColor = () => TEAM_COLORS[(TEAM_COLORS.indexOf(team.color) + 1) % TEAM_COLORS.length];
  return (
    <motion.div
      className="team-row"
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.3, ease }}
    >
      <button
        type="button"
        className="team-swatch"
        style={{ '--team': team.color } as CSSProperties}
        onClick={() => onChange({ ...team, color: nextColor() })}
        aria-label={`Cambiar color de ${team.name}`}
      />
      <input type="text" value={team.name} maxLength={24} onChange={(e) => onChange({ ...team, name: e.target.value })} aria-label="Nombre del equipo" />
      {canRemove ? (
        <button type="button" className="icon-btn" onClick={onRemove} aria-label={`Eliminar ${team.name}`}>
          <Trash2 size={18} />
        </button>
      ) : (
        <span />
      )}
      <div className="members">
        {team.members.map((m, i) => (
          <span key={`${m}-${i}`} className="member">
            {m}
            <button type="button" onClick={() => onChange({ ...team, members: team.members.filter((_, j) => j !== i) })} aria-label={`Quitar a ${m}`}>
              <X size={14} />
            </button>
          </span>
        ))}
        {online.map((m) => (
          <span key={`online-${m}`} className="member online" title="Conectado desde su móvil">
            <Smartphone size={13} /> {m}
          </span>
        ))}
        <MemberAdder onAdd={(n) => onChange({ ...team, members: [...team.members, n] })} placeholder="Añadir jugador" />
      </div>
    </motion.div>
  );
}

function RoomCard({ host }: { host: HostGame }) {
  const { room } = host;
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!room.code) return setQr(null);
    QRCode.toDataURL(joinUrl(room.code), { margin: 1, width: 280, color: { dark: '#0b0716', light: '#ffffff' } }).then(setQr, () => setQr(null));
  }, [room.code]);
  return (
    <div className="room">
      {qr ? <img className="qr" src={qr} alt={`Código QR para unirse a la sala ${room.code}`} /> : <div className="qr" />}
      <div className="stack" style={{ gap: 6 }}>
        <span className="label">Código de sala</span>
        <span className="room-code">{room.code ?? '····'}</span>
        <span className="small text-2">Escanead el QR o entrad en esta web y pulsad «Unirme».</span>
        <span className="row small" style={{ gap: 8 }}>
          <span className={`status-dot ${room.status === 'open' ? 'on' : room.status === 'error' ? 'off' : 'wait'}`} />
          {room.status === 'open' ? 'Sala abierta' : room.status === 'error' ? 'Sin conexión con la sala' : 'Abriendo sala…'}
        </span>
      </div>
    </div>
  );
}

function PlayersStep({ host }: { host: HostGame }) {
  const { teams, setTeams, room, playMode, config, effectiveTeams } = host;
  const coop = MODE_RULES[config.mode].coop;
  const online = (teamId: string) => room.players.filter((p) => p.teamId === teamId).map((p) => p.name);
  const unassigned = room.players.filter((p) => !p.teamId || !effectiveTeams.some((t) => t.id === p.teamId));

  return (
    <>
      {playMode === 'multi' && <RoomCard host={host} />}
      {room.status === 'error' && (
        <div className="notice error">No se pudo abrir la sala ({room.error}). Comprueba la conexión; podéis jugar igualmente en este dispositivo.</div>
      )}

      {coop ? (
        <div className="team-row">
          <span className="team-swatch" style={{ '--team': 'var(--d00)' } as CSSProperties} />
          <strong style={{ paddingLeft: 6 }}>Todos juntos</strong>
          <span />
          <div className="members">
            {teams.flatMap((t) =>
              t.members.map((m, i) => (
                <span key={`${t.id}-${i}`} className="member">
                  {m}
                  <button
                    type="button"
                    onClick={() => setTeams(teams.map((x) => (x.id === t.id ? { ...x, members: x.members.filter((_, j) => j !== i) } : x)))}
                    aria-label={`Quitar a ${m}`}
                  >
                    <X size={14} />
                  </button>
                </span>
              )),
            )}
            {room.players.map((p) => (
              <span key={p.clientId} className="member online">
                <Smartphone size={13} /> {p.name}
              </span>
            ))}
            <MemberAdder onAdd={(n) => setTeams(teams.map((t, i) => (i === 0 ? { ...t, members: [...t.members, n] } : t)))} placeholder="Añadir jugador" />
          </div>
        </div>
      ) : (
        <>
          <AnimatePresence initial={false}>
            {teams.map((t, i) => (
              <TeamRow
                key={t.id}
                team={t}
                canRemove={teams.length > 1}
                online={online(t.id)}
                onChange={(nt) => setTeams(teams.map((x, j) => (j === i ? nt : x)))}
                onRemove={() => setTeams(teams.filter((_, j) => j !== i))}
              />
            ))}
          </AnimatePresence>
          <button className="btn ghost" onClick={() => setTeams([...teams, newTeam(teams)])} disabled={teams.length >= 8}>
            <UserPlus size={18} /> Añadir equipo
          </button>
          <p className="small muted center">¿Jugáis cada uno por vuestra cuenta? Cread un equipo por persona.</p>
        </>
      )}

      {playMode === 'multi' && unassigned.length > 0 && !coop && (
        <div className="panel stack" style={{ gap: 10 }}>
          <span className="label">Conectados sin equipo</span>
          {unassigned.map((p) => (
            <div key={p.clientId} className="row" style={{ flexWrap: 'nowrap' }}>
              <span className={`status-dot ${p.connected ? 'on' : ''}`} />
              <span className="grow">{p.name}</span>
              <select value="" onChange={(e) => room.assignPlayer(p.clientId, e.target.value || null)} style={{ width: 'auto' }} aria-label={`Equipo de ${p.name}`}>
                <option value="">Elegir equipo</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button className="icon-btn" onClick={() => room.removePlayer(p.clientId)} aria-label={`Expulsar a ${p.name}`}>
                <X size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* ---------- Paso 4: música ---------- */

const TEST_SONG = CATALOG.find((s) => s.id === 'queen--bohemian-rhapsody') ?? CATALOG[0];

function SoundTest() {
  const [on, setOn] = useState(false);
  useEffect(() => () => stopAudio(), []);
  return (
    <div className="panel stack" style={{ gap: 12 }}>
      <div className="row spread" style={{ flexWrap: 'nowrap' }}>
        <div>
          <div className="section-title">Probar sonido</div>
          <p className="small muted">Sube el volumen y quita el modo silencio.</p>
        </div>
        <button
          className="btn sm ghost"
          onClick={() => {
            if (on) stopAudio();
            else unlockAudio();
            setOn(!on);
          }}
        >
          {on ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} {on ? 'Parar' : 'Probar'}
        </button>
      </div>
      {on && (
        <>
          <p className="small text-2 center">
            Debería sonar «{TEST_SONG.title}» de {TEST_SONG.artist}
          </p>
          <Player song={TEST_SONG} />
        </>
      )}
    </div>
  );
}

function CustomSongsModal({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const [text, setText] = useState(value);
  const parsed = useMemo(() => parseSongLines(text, true), [text]);
  return (
    <Modal title="Mis canciones" onClose={onClose}>
      <p className="small text-2" style={{ marginBottom: 12 }}>
        Una canción por línea: <code>Título;Artista;Año</code>. Puedes añadir géneros y países al final, separados por punto y coma.
      </p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={'Mi canción favorita;Mi grupo;2004\nOtra canción;Otro grupo;1987;pop;ES'} />
      <p className="small" style={{ margin: '10px 0' }}>
        <span style={{ color: 'var(--ok)' }}>{parsed.songs.length} canciones válidas</span>
        {parsed.errors.length > 0 && <span style={{ color: 'var(--bad)' }}> · {parsed.errors.length} líneas con errores</span>}
      </p>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>
          Cancelar
        </button>
        <button
          className="btn primary"
          onClick={() => {
            onSave(text);
            onClose();
          }}
        >
          Guardar
        </button>
      </div>
    </Modal>
  );
}

function Count({ n }: { n: number }) {
  return <span className="chip-count">{n}</span>;
}

function MusicStep({ host }: { host: HostGame }) {
  const { config, setConfig, pool, freshCount, playedCount, resetPlayed, customRaw, effectiveTeams } = host;
  const [editCustom, setEditCustom] = useState(false);
  const set = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => setConfig({ ...config, [key]: value });
  const customCount = useMemo(() => parseSongLines(customRaw, true).songs.length, [customRaw]);
  const base = useMemo(() => sourceSongs(config, customRaw), [config, customRaw]);
  /** Cuántas canciones quedarían cambiando solo este filtro y dejando el resto como está. */
  const countWith = (patch: Partial<GameConfig>) => filterSongs(base, { ...config, ...patch }).length;
  const needed = minDeckSize(effectiveTeams.length, config.cardsToWin);
  const coop = MODE_RULES[config.mode].coop;

  const activeDecades = DECADES.filter((d) => d + 9 >= config.yearFrom && d <= config.yearTo);
  const allDecades = activeDecades.length === DECADES.length;
  const pickDecade = (d: number) => {
    if (config.yearFrom === d && config.yearTo === d + 9) return setConfig({ ...config, yearFrom: 1950, yearTo: THIS_YEAR });
    if (allDecades) return setConfig({ ...config, yearFrom: d, yearTo: d + 9 });
    setConfig({ ...config, yearFrom: Math.min(config.yearFrom, d), yearTo: Math.max(config.yearTo, Math.min(d + 9, THIS_YEAR)) });
  };

  return (
    <>
      <div className="pool-count panel" aria-live="polite">
        <div className="pool-count-main">
          <strong>{pool.length}</strong>
          <span className="text-2">
            {pool.length === 1 ? 'canción' : 'canciones'} con estos filtros <span className="muted">de {base.length}</span>
          </span>
        </div>
        {playedCount > 0 && (
          <div className="small muted">
            {freshCount === pool.length
              ? 'Ninguna ha sonado aún en este dispositivo.'
              : `${freshCount} sin sonar todavía en este dispositivo. Salen primero.`}{' '}
            {freshCount < pool.length && (
              <button type="button" className="link-btn" onClick={resetPlayed}>
                Olvidar las ya jugadas
              </button>
            )}
          </div>
        )}
      </div>
      {pool.length < needed && (
        <div className="notice error">Hacen falta al menos {needed}. Amplía décadas, estilos o países, o baja las cartas para ganar.</div>
      )}

      <div className="field">
        <span className="label">Décadas {allDecades && '· todas'}</span>
        <div className="chips">
          {DECADES.map((d) => (
            <button
              key={d}
              className={`chip decade${activeDecades.includes(d) && !allDecades ? ' on' : ''}`}
              style={{ '--tint': `var(--d${String(d).slice(2)})` } as CSSProperties}
              onClick={() => pickDecade(d)}
            >
              {String(d).slice(2)}s <Count n={countWith({ yearFrom: d, yearTo: d + 9 })} />
            </button>
          ))}
        </div>
      </div>

      {config.source !== 'custom' && (
        <>
          <div className="field">
            <span className="label">Estilos {config.genres.length === 0 && '· todos'}</span>
            <div className="chips">
              {Object.entries(GENRES).map(([k, label]) => (
                <button key={k} className={`chip${config.genres.includes(k) ? ' on' : ''}`} onClick={() => set('genres', toggle(config.genres, k))}>
                  {label} <Count n={countWith({ genres: [k] })} />
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label">Países</span>
            <div className="chips">
              {COUNTRY_PRESETS.map((p) => {
                const on = p.countries.length === config.countries.length && p.countries.every((c) => config.countries.includes(c));
                return (
                  <button key={p.label} className={`chip${on ? ' on' : ''}`} onClick={() => set('countries', p.countries)}>
                    {p.label} <Count n={countWith({ countries: p.countries })} />
                  </button>
                );
              })}
            </div>
            <details className="more">
              <summary>
                <ChevronRight size={18} /> Elegir países uno a uno
              </summary>
              <div className="chips" style={{ marginTop: 8 }}>
                {Object.entries(COUNTRIES).map(([k, label]) => (
                  <button key={k} className={`chip${config.countries.includes(k) ? ' on' : ''}`} onClick={() => set('countries', toggle(config.countries, k))}>
                    {label} <Count n={countWith({ countries: [k] })} />
                  </button>
                ))}
              </div>
            </details>
          </div>
        </>
      )}

      <div className="field">
        <span className="label">Canciones</span>
        <div className="chips">
          {(
            [
              ['catalog', 'Catálogo'],
              ['custom', `Mis canciones (${customCount})`],
              ['both', 'Las dos'],
            ] as [SongSource, string][]
          ).map(([v, label]) => (
            <button key={v} className={`chip${config.source === v ? ' on' : ''}`} onClick={() => set('source', v)}>
              {label}
            </button>
          ))}
          <button className="chip" onClick={() => setEditCustom(true)}>
            <Pencil size={14} /> Editar mis canciones
          </button>
        </div>
      </div>

      <details className="more panel">
        <summary>
          <ChevronRight size={18} /> Reglas de la partida
        </summary>
        <div style={{ marginTop: 6 }}>
          <div className="setting">
            <div>
              <strong>Cartas para ganar</strong>
              <div className="desc">{coop ? 'Meta del equipo' : 'Gana quien llegue primero'}</div>
            </div>
            <Stepper label="cartas para ganar" value={config.cardsToWin} min={3} max={20} onChange={(v) => set('cardsToWin', v)} />
          </div>
          <div className="setting">
            <div>
              <strong>Tiempo por turno</strong>
              <div className="desc">Al acabarse, cuenta como fallo</div>
            </div>
            <Stepper
              label="segundos por turno"
              value={config.turnSeconds}
              min={0}
              max={180}
              step={15}
              onChange={(v) => set('turnSeconds', v)}
              format={(v) => (v === 0 ? 'Sin' : `${v}s`)}
            />
          </div>
          <div className="setting">
            <div>
              <strong>Margen de años</strong>
              <div className="desc">Modo fácil: da por buena la posición si falla por ±N años</div>
            </div>
            <Stepper label="años de margen" value={config.yearTolerance} min={0} max={5} onChange={(v) => set('yearTolerance', v)} format={(v) => (v === 0 ? '0' : `±${v}`)} />
          </div>
          {!coop && (
            <div className="setting">
              <div>
                <strong>Desafíos</strong>
                <div className="desc">Otros equipos pueden gastar una ficha para intentar robar la carta</div>
              </div>
              <Switch label="Desafíos" checked={config.challenges} onChange={(v) => set('challenges', v)} />
            </div>
          )}
        </div>
      </details>

      <SoundTest />

      <AnimatePresence>
        {editCustom && <CustomSongsModal key="custom" value={customRaw} onSave={host.setCustomRaw} onClose={() => setEditCustom(false)} />}
      </AnimatePresence>
    </>
  );
}

/* ---------- Asistente ---------- */

const STEPS = [
  { id: 'device', title: '¿Cómo vais a jugar?', lead: 'Elegid si todo pasa por un dispositivo o si cada equipo usa su móvil.' },
  { id: 'mode', title: 'Elige el modo', lead: 'Las reglas oficiales, de más fácil a más difícil, y una para jugar todos juntos.' },
  { id: 'players', title: '¿Quién juega?', lead: '' },
  { id: 'music', title: 'Elige la música', lead: 'Filtra por décadas, estilos y países. Sin filtros suena de todo.' },
] as const;

export function Wizard({ host, onBack, onStart }: { host: HostGame; onBack: () => void; onStart: () => void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const { playMode, setPlayMode, config, setConfig, room, pool, effectiveTeams } = host;
  const coop = MODE_RULES[config.mode].coop;
  const current = STEPS[step];
  const last = step === STEPS.length - 1;
  const canStart = pool.length >= minDeckSize(effectiveTeams.length, config.cardsToWin) && effectiveTeams.length > 0;

  // La sala online solo existe en el modo multidispositivo
  const { open: openRoom, close: closeRoom, code: roomCode } = room;
  useEffect(() => {
    if (playMode === 'multi' && step >= 2) openRoom();
    if (playMode === 'single' && roomCode) closeRoom();
  }, [playMode, step, openRoom, closeRoom, roomCode]);

  const go = (delta: number) => {
    if (step + delta < 0) return onBack();
    setDir(delta);
    setStep(step + delta);
    window.scrollTo({ top: 0 });
  };

  const lead =
    current.id === 'players'
      ? coop
        ? 'Apuntad a todos: el turno irá rotando entre vosotros.'
        : playMode === 'multi'
          ? 'Cada equipo se une con su móvil y elige su equipo. También podéis añadir nombres aquí.'
          : 'Poned nombre a los equipos. Los jugadores son opcionales.'
      : current.lead;

  return (
    <div className="wizard">
      <div className="wizard-head">
        <button className="icon-btn" onClick={() => go(-1)} aria-label={step === 0 ? 'Volver al inicio' : 'Paso anterior'}>
          <ArrowLeft size={20} />
        </button>
        <div className="progress-steps" aria-label={`Paso ${step + 1} de ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <span key={s.id} style={{ '--fill': i <= step ? 1 : 0 } as CSSProperties} />
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={current.id}
          custom={dir}
          initial={{ opacity: 0, x: dir * 36, filter: 'blur(4px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, x: dir * -36, filter: 'blur(4px)' }}
          transition={{ duration: 0.35, ease }}
          className="stack"
          style={{ gap: 22 }}
        >
          <div>
            <h1 className="step-title">{current.title}</h1>
            {lead && <p className="step-lead">{lead}</p>}
          </div>
          <div className="wizard-body">
            {current.id === 'device' && <DeviceStep value={playMode} onChange={setPlayMode} />}
            {current.id === 'mode' && <ModeStep value={config.mode} onChange={(mode) => setConfig({ ...config, mode })} />}
            {current.id === 'players' && <PlayersStep host={host} />}
            {current.id === 'music' && <MusicStep host={host} />}
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="wizard-foot">
        {last ? (
          <>
            <span className="small center foot-count" aria-live="polite">
              <ListMusic size={14} style={{ verticalAlign: '-2px' }} /> <strong className="num">{pool.length}</strong>{' '}
              {pool.length === 1 ? 'canción' : 'canciones'} en juego
              {host.playedCount > 0 && host.freshCount < pool.length && <span className="muted"> · {host.freshCount} nuevas</span>}
            </span>
            <button className="btn primary big block" disabled={!canStart} onClick={onStart}>
              <Trophy size={20} /> Empezar partida
            </button>
          </>
        ) : (
          <button className="btn primary big block" onClick={() => go(1)}>
            Siguiente <ArrowRight size={20} />
          </button>
        )}
        {current.id === 'players' && playMode === 'multi' && (
          <span className="small muted center">
            <Users size={14} style={{ verticalAlign: '-2px' }} /> {room.players.length} {room.players.length === 1 ? 'móvil conectado' : 'móviles conectados'}
          </span>
        )}
      </div>
    </div>
  );
}
