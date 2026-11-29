import { MAX_TOKENS } from '../game/engine';

export function Tokens({ n, showEmpty = false }: { n: number; showEmpty?: boolean }) {
  return (
    <span className="tokens" role="img" aria-label={`${n} ${n === 1 ? 'ficha' : 'fichas'}`}>
      {Array.from({ length: showEmpty ? MAX_TOKENS : n }, (_, i) => (
        <span key={i} className={`coin${i >= n ? ' empty' : ''}`} />
      ))}
    </span>
  );
}
