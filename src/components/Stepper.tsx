import { Minus, Plus } from 'lucide-react';

export function Stepper({ value, min, max, step = 1, onChange, format, label }: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  label: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`Menos ${label}`}>
        <Minus size={18} />
      </button>
      <output aria-live="polite">{format ? format(value) : value}</output>
      <button type="button" className="icon-btn" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`Más ${label}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}
