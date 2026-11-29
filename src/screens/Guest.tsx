import { ArrowLeft, Check, LogIn, RefreshCw, Smartphone, WifiOff } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GameView } from '../components/GameView';
import type { GameAction } from '../game/types';
import { getClientId, GuestSession, normalizeCode, type GuestStatus, type SyncPayload } from '../net/session';
import { load, save } from '../storage';

const NAME_KEY = 'temazos.playerName';
const ease = [0.16, 1, 0.3, 1] as const;

export function JoinForm({ initialCode, onJoin, onBack }: { initialCode?: string; onJoin: (code: string, name: string) => void; onBack: () => void }) {
  const [code, setCode] = useState(initialCode ?? '');
  const [name, setName] = useState(() => load(NAME_KEY, ''));
  const valid = normalizeCode(code).length === 4 && name.trim().length > 0;
  return (
    <div className="wizard">
      <div className="wizard-head">
        <button className="icon-btn" onClick={onBack} aria-label="Volver al inicio">
          <ArrowLeft size={20} />
        </button>
      </div>
      <div>
        <h1 className="step-title">Unirme a una partida</h1>
        <p className="step-lead">Pide el código de 4 caracteres a quien tiene el dispositivo principal, o escanea su QR.</p>
      </div>
      <form
        className="stack"
        style={{ gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          save(NAME_KEY, name.trim());
          onJoin(normalizeCode(code), name.trim());
        }}
      >
        <label className="field">
          <span className="label">Código de sala</span>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(normalizeCode(e.target.value).slice(0, 4))}
            placeholder="ABCD"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            style={{ fontFamily: 'var(--font-display)', fontSize: '2.2rem', letterSpacing: '0.3em', textAlign: 'center', fontWeight: 800, minHeight: 72 }}
          />
        </label>
        <label className="field">
          <span className="label">Tu nombre</span>
          <input type="text" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Por ejemplo, Lucía" autoFocus={!!initialCode} />
        </label>
        <button className="btn primary big" type="submit" disabled={!valid}>
          <LogIn size={20} /> Entrar
        </button>
      </form>
    </div>
  );
}

const STATUS_TEXT: Record<GuestStatus, string> = {
  connecting: 'Conectando con la sala…',
  connected: 'Conectado',
  reconnecting: 'Conexión perdida, reintentando…',
  'not-found': 'No hay ninguna sala abierta con ese código.',
  error: 'Error de conexión.',
};

function Waiting({ children }: { children: ReactNode }) {
  return (
    <div className="home" style={{ textAlign: 'center', justifyItems: 'center' }}>
      <div className="disc-wrap">
        <div className="disc spin" />
      </div>
      {children}
    </div>
  );
}

export function GuestRoom({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const [status, setStatus] = useState<GuestStatus>('connecting');
  const [sync, setSync] = useState<SyncPayload | null>(null);
  const session = useRef<GuestSession | null>(null);
  const clientId = getClientId();

  useEffect(() => {
    const s = new GuestSession(code, name, { onSync: setSync, onStatus: setStatus });
    session.current = s;
    return () => s.destroy();
  }, [code, name]);

  const me = sync?.players.find((p) => p.clientId === clientId);
  const myTeam = sync?.teams.find((t) => t.id === me?.teamId);
  const dispatch = (action: GameAction) => session.current?.send({ t: 'action', action });

  if (status === 'not-found' || status === 'error') {
    return (
      <div className="home" style={{ textAlign: 'center', justifyItems: 'center' }}>
        <WifiOff size={48} color="var(--bad)" />
        <div>
          <h2 style={{ fontSize: '1.8rem' }}>{STATUS_TEXT[status]}</h2>
          <p className="text-2" style={{ marginTop: 8 }}>
            Comprueba el código y que los dos dispositivos tengáis internet.
          </p>
        </div>
        <button className="btn ghost" onClick={onLeave}>
          <ArrowLeft size={18} /> Volver
        </button>
      </div>
    );
  }

  if (!sync) {
    return (
      <Waiting>
        <p className="text-2">{STATUS_TEXT[status]}</p>
        <button className="btn quiet" onClick={onLeave}>
          Cancelar
        </button>
      </Waiting>
    );
  }

  const banner = status !== 'connected' && (
    <div className="toast">
      <RefreshCw size={16} className="spin-icon" /> {STATUS_TEXT[status]}
    </div>
  );

  if (!myTeam) {
    return (
      <div className="wizard">
        {banner}
        <div>
          <h1 className="step-title">¡Hola, {name}!</h1>
          <p className="step-lead">Sala {code}. ¿En qué equipo juegas?</p>
        </div>
        <div className="stack">
          {sync.teams.map((t, i) => (
            <motion.button
              key={t.id}
              className="option"
              style={{ '--tint': t.color } as CSSProperties}
              onClick={() => session.current?.send({ t: 'pickTeam', teamId: t.id })}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease, delay: i * 0.05 }}
            >
              <span className="glyph" style={{ background: t.color }} />
              <span>
                <h3>{t.name}</h3>
                <p>{sync.players.filter((p) => p.teamId === t.id).map((p) => p.name).join(' · ') || 'Nadie todavía'}</p>
              </span>
              <span className="check" />
            </motion.button>
          ))}
        </div>
        <button className="btn quiet" onClick={onLeave}>
          Salir
        </button>
      </div>
    );
  }

  if (!sync.game) {
    const mates = sync.players.filter((p) => p.teamId === myTeam.id).map((p) => p.name);
    return (
      <Waiting>
        {banner}
        <div>
          <span className="badge-go" style={{ background: myTeam.color, color: '#13081f' }}>
            <Check size={16} strokeWidth={3} /> {myTeam.name}
          </span>
          <h2 style={{ fontSize: '1.8rem', marginTop: 14 }}>Esperando a que empiece la partida</h2>
          <p className="text-2" style={{ marginTop: 8 }}>
            {mates.join(' · ')}
          </p>
        </div>
        <div className="actions">
          <button className="btn sm ghost" onClick={() => session.current?.send({ t: 'pickTeam', teamId: '' })}>
            Cambiar de equipo
          </button>
          <button className="btn sm quiet" onClick={onLeave}>
            Salir
          </button>
        </div>
      </Waiting>
    );
  }

  return (
    <>
      {banner}
      <div className="row small text-2 center" style={{ marginBottom: 10, gap: 8 }}>
        <Smartphone size={15} />
        <span className="dot" style={{ '--team': myTeam.color } as CSSProperties} /> Juegas en {myTeam.name} · Sala {code}
      </div>
      <GameView game={sync.game} myTeamId={myTeam.id} isHost={false} dispatch={dispatch} onExit={onLeave} />
    </>
  );
}
