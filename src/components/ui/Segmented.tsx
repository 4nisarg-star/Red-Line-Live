import type { KeyboardEvent } from 'react';

interface Props {
  options: string[];
  value: number;
  onChange: (index: number) => void;
  label: string;
}

export function Segmented({ options, value, onChange, label }: Props) {
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    onChange((value + step + options.length) % options.length);
  };
  return (
    <div className="seg" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o, i) => (
        <button key={o} type="button" role="radio" aria-checked={i === value} tabIndex={i === value ? 0 : -1} onClick={() => onChange(i)}>
          {o}
        </button>
      ))}
    </div>
  );
}
