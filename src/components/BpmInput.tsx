import { useState } from 'react';
import { Icon } from './Icon';

export const BPM_MIN = 20;
export const BPM_MAX = 300;

/** Campo de andamento: digite qualquer valor (Enter ou sair do campo aplica). */
export function BpmInput({ bpm, onSet, className = '' }: { bpm: number; onSet: (bpm: number) => void; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Math.round(Number(draft.replace(',', '.')));
    if (Number.isFinite(v) && v > 0) onSet(Math.max(BPM_MIN, Math.min(BPM_MAX, v)));
    setDraft(null);
  };
  return (
    <label className={'bpm-input ' + className} title="Andamento (toque para digitar)">
      <Icon name="metronome" size={14} />
      <input
        type="text"
        inputMode="numeric"
        aria-label="Andamento em bpm"
        value={draft ?? String(bpm)}
        onFocus={(e) => {
          setDraft(String(bpm));
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setDraft(null);
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
      />
      <span>bpm</span>
    </label>
  );
}

