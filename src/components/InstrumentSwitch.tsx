import { useStore } from '../lib/store';
import { settings } from '../state/settings';

/** Piano | Violão: troca Trilha, Músicas e Treino (conta, amigos e XP são os mesmos). */
export function InstrumentSwitch({ compact }: { compact?: boolean }) {
  const st = useStore(settings);
  return (
    <div className={'seg instrument-switch' + (compact ? ' compact' : '')} role="radiogroup" aria-label="Instrumento">
      {(
        [
          ['piano', '🎹', 'Piano'],
          ['violao', '🎸', 'Violão'],
        ] as const
      ).map(([v, ic, label]) => (
        <button key={v} role="radio" aria-checked={st.instrument === v} className={st.instrument === v ? 'on' : ''} onClick={() => settings.set({ instrument: v })}>
          {ic} {label}
        </button>
      ))}
    </div>
  );
}
