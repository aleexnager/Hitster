import { Coins, Ear, Hand, ListOrdered, Swords, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { Modal } from '../components/Modal';
import { MODE_RULES } from '../game/engine';
import type { GameMode } from '../game/types';

const STEPS: { icon: ReactNode; text: ReactNode }[] = [
  { icon: <ListOrdered size={18} />, text: <>Cada equipo empieza con <strong>una carta boca arriba</strong> en su línea del tiempo.</> },
  { icon: <Ear size={18} />, text: <>En tu turno suena una canción misteriosa. <strong>Decidid en qué hueco va</strong>: antes, entre o después de vuestras cartas.</> },
  { icon: <Hand size={18} />, text: <>Si aciertas, <strong>te quedas la carta</strong>. Si fallas, se descarta. Si coincide el año con otra carta, vale a cualquier lado.</> },
  { icon: <Swords size={18} />, text: <><strong>¡Temazo!</strong> Antes de revelar, otro equipo puede gastar una ficha y apostar por otro hueco. Si el equipo en turno falla y el desafiante acierta, se la roba.</> },
  { icon: <Coins size={18} />, text: <><strong>Fichas:</strong> saltar canción (1), desafiar (1) o comprar una carta directamente (3). Máximo 5.</> },
  { icon: <Trophy size={18} />, text: <>Gana quien reúna primero <strong>10 cartas</strong> (configurable).</> },
];

export function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Cómo se juega" onClose={onClose}>
      <ol className="rules-list">
        {STEPS.map((s, i) => (
          <li key={i}>
            <span className="n">{s.icon}</span>
            <span>{s.text}</span>
          </li>
        ))}
      </ol>
      <h3 style={{ fontSize: '1.2rem', margin: '24px 0 12px' }}>Modos</h3>
      <div className="stack" style={{ gap: 10 }}>
        {(Object.keys(MODE_RULES) as GameMode[]).map((m) => (
          <div key={m} className="panel" style={{ padding: 14 }}>
            <strong>{MODE_RULES[m].label}</strong>
            <p className="small text-2" style={{ marginTop: 4 }}>
              {MODE_RULES[m].summary}
            </p>
          </div>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 18 }}>
        El año de cada carta es el de la primera publicación de la canción. Las canciones suenan como vista previa de 30 segundos, así que hace falta internet.
      </p>
    </Modal>
  );
}
