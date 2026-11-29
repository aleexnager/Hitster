import { CircleHelp, Download, Play, QrCode, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { SongCard } from '../components/SongCard';
import { CATALOG } from '../data/catalog';
import { HowTo } from './HowTo';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const ease = [0.16, 1, 0.3, 1] as const;
const FAN_IDS = ['abba--dancing-queen', 'nirvana--smells-like-teen-spirit', 'rosalia--malamente'];

export function Home({ onCreate, onJoin, onResume }: { onCreate: () => void; onJoin: () => void; onResume?: () => void }) {
  const [help, setHelp] = useState(false);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const fan = useMemo(() => FAN_IDS.map((id) => CATALOG.find((s) => s.id === id)).filter((s) => !!s), []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  return (
    <div className="home">
      <div>
        <motion.h1 className="wordmark" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }}>
          Temazos<span className="dot">.</span>
        </motion.h1>
        <motion.p className="tagline" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease, delay: 0.08 }}>
          Suena una canción. Adivinad cuándo salió y ordenadla en vuestra línea del tiempo.
        </motion.p>
      </div>

      <div className="fan" aria-hidden>
        {fan.map((song, i) => (
          <motion.div
            key={song.id}
            style={{ position: 'absolute', top: 10 }}
            initial={{ opacity: 0, y: 60, rotate: 0, x: 0 }}
            animate={{ opacity: 1, y: i === 1 ? -6 : 10, rotate: (i - 1) * 12, x: (i - 1) * 92 }}
            transition={{ type: 'spring', stiffness: 160, damping: 18, delay: 0.25 + i * 0.09 }}
          >
            <SongCard song={song} />
          </motion.div>
        ))}
      </div>

      <motion.div className="home-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.35 }}>
        {onResume && (
          <button className="resume" onClick={onResume} style={{ color: 'var(--text)', textAlign: 'left' }}>
            <Play size={22} color="var(--cyan)" fill="var(--cyan)" />
            <span className="grow">
              <strong>Continuar partida</strong>
              <span className="small text-2" style={{ display: 'block' }}>
                Hay una partida a medias en este dispositivo
              </span>
            </span>
          </button>
        )}
        <button className="btn primary big" onClick={onCreate}>
          <Sparkles size={20} /> Crear partida
        </button>
        <button className="btn ghost big" onClick={onJoin}>
          <QrCode size={20} /> Unirme a una partida
        </button>
        <div className="row center" style={{ gap: 4 }}>
          <button className="btn quiet" onClick={() => setHelp(true)}>
            <CircleHelp size={18} /> Cómo se juega
          </button>
          {installEvt && (
            <button
              className="btn quiet"
              onClick={() => {
                void installEvt.prompt();
                setInstallEvt(null);
              }}
            >
              <Download size={18} /> Instalar app
            </button>
          )}
        </div>
      </motion.div>
      <AnimatePresence>{help && <HowTo key="help" onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  );
}
