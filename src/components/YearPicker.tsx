import { ChevronsLeft, ChevronsRight, Minus, Plus } from 'lucide-react';

const MAX_YEAR = new Date().getFullYear();

export function YearPicker({ value, onChange, label = '¿En qué año salió?' }: { value: number; onChange: (y: number) => void; label?: string }) {
  const set = (y: number) => onChange(Math.max(1900, Math.min(MAX_YEAR, y)));
  return (
    <div className="year-picker">
      <span className="label">{label}</span>
      <div className="row center" style={{ flexWrap: 'nowrap' }}>
        <button type="button" className="icon-btn" onClick={() => set(value - 10)} aria-label="Restar 10 años">
          <ChevronsLeft size={20} />
        </button>
        <button type="button" className="icon-btn" onClick={() => set(value - 1)} aria-label="Restar un año">
          <Minus size={20} />
        </button>
        <input
          className="value"
          type="number"
          inputMode="numeric"
          value={value}
          min={1900}
          max={MAX_YEAR}
          onChange={(e) => e.target.value && set(Number(e.target.value))}
          aria-label="Año exacto"
        />
        <button type="button" className="icon-btn" onClick={() => set(value + 1)} aria-label="Sumar un año">
          <Plus size={20} />
        </button>
        <button type="button" className="icon-btn" onClick={() => set(value + 10)} aria-label="Sumar 10 años">
          <ChevronsRight size={20} />
        </button>
      </div>
    </div>
  );
}
