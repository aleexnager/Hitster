import { motion } from 'motion/react';
import { useMemo } from 'react';

const COLORS = ['var(--d50)', 'var(--d60)', 'var(--d70)', 'var(--d80)', 'var(--d90)', 'var(--d00)', 'var(--d20)'];

/** Ráfaga de confeti desde un punto (fracción del viewport). Se pinta una vez y desaparece. */
export function Confetti({ count = 70, originY = 0.4 }: { count?: number; originY?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.random() * Math.PI) / 1.2 + Math.PI * 1.08;
        const speed = 260 + Math.random() * 380;
        return {
          id: i,
          color: COLORS[i % COLORS.length],
          dx: Math.cos(angle) * speed,
          dy: Math.sin(angle) * speed,
          rot: Math.random() * 720 - 360,
          delay: Math.random() * 0.08,
        };
      }),
    [count],
  );
  const ox = typeof window !== 'undefined' ? window.innerWidth / 2 : 0;
  const oy = typeof window !== 'undefined' ? window.innerHeight * originY : 0;
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p) => (
        <motion.i
          key={p.id}
          style={{ background: p.color, x: ox, y: oy }}
          initial={{ opacity: 1, scale: 0.6 }}
          animate={{ x: ox + p.dx, y: [oy, oy + p.dy, oy + p.dy + 520], rotate: p.rot, opacity: [1, 1, 0], scale: 1 }}
          transition={{ duration: 1.7, delay: p.delay, ease: [0.16, 1, 0.3, 1], times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  );
}
