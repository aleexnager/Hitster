import { Plus } from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { Song } from '../game/types';
import { MysteryCard, SongCard } from './SongCard';

export interface SlotMark {
  slot: number;
  label: string;
  color: string;
}

interface Props {
  cards: Song[];
  selectable?: boolean;
  selectedSlot?: number | null;
  onSelect?: (slot: number) => void;
  marks?: SlotMark[];
  /** En la revelación: huecos correctos y el elegido. */
  correctSlots?: number[];
  revealSlot?: number | null;
  /** Carta recién ganada: entra con animación. */
  newCardId?: string | null;
}

const spring = { type: 'spring', stiffness: 520, damping: 40 } as const;

export function Timeline({ cards, selectable, selectedSlot, onSelect, marks = [], correctSlots, revealSlot, newCardId }: Props) {
  const slot = (i: number) => {
    const isSelected = selectedSlot === i;
    const slotMarks = marks.filter((m) => m.slot === i);
    const classes = ['slot'];
    if (selectable) classes.push('selectable');
    if (isSelected) classes.push('selected');
    if (correctSlots?.includes(i)) classes.push('correct');
    else if (revealSlot === i || (correctSlots && slotMarks.length)) classes.push('wrong');
    return (
      <motion.button
        layout
        transition={spring}
        key={`slot-${i}`}
        type="button"
        className={classes.join(' ')}
        disabled={!selectable}
        onClick={() => onSelect?.(i)}
        aria-label={i === 0 ? 'Antes de la primera carta' : i === cards.length ? 'Después de la última carta' : `Entre ${cards[i - 1].year} y ${cards[i].year}`}
        aria-pressed={isSelected}
      >
        {isSelected ? (
          <motion.div layoutId="mystery" transition={spring}>
            <MysteryCard />
          </motion.div>
        ) : (
          selectable && <Plus size={16} strokeWidth={2.5} />
        )}
        {slotMarks.length > 0 && (
          <span className="marks">
            {slotMarks.map((m) => (
              <span key={m.label} className="mark" style={{ '--team': m.color } as CSSProperties}>
                {m.label}
              </span>
            ))}
          </span>
        )}
      </motion.button>
    );
  };

  if (!cards.length && !selectable) return <p className="empty-timeline">Sin cartas todavía</p>;

  return (
    <LayoutGroup>
      <div className="timeline">
        {slot(0)}
        {cards.flatMap((c, i) => [
          <motion.div
            key={c.id}
            layout
            transition={spring}
            initial={c.id === newCardId ? { scale: 0.4, opacity: 0, y: -40 } : false}
            animate={{ scale: 1, opacity: 1, y: 0 }}
          >
            <SongCard song={c} />
          </motion.div>,
          slot(i + 1),
        ])}
      </div>
    </LayoutGroup>
  );
}
