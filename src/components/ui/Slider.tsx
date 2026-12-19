import type { CSSProperties } from 'react';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Text shown beside the slider for the current value */
  format: (value: number) => string;
  onChange: (value: number) => void;
}

/** A slider drawn like UISlider: a thin track that fills with the accent, and a white round thumb. */
export function Slider({ label, value, min, max, step = 0.01, format, onChange }: Props) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider-wrap">
      <input
        className="slider"
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--p': `${p}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="slider-val">{format(value)}</span>
    </div>
  );
}
