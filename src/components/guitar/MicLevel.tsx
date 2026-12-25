import { Icon } from '../Icon';

/** Medidor de volume do microfone: mostra que o app está ouvindo (e se o som chega). */
export function MicLevel({ level, on, listening }: { level: number; on: boolean; listening?: boolean }) {
  const label = on ? (listening ? 'Ouvindo o acorde' : 'Microfone ligado') : 'Microfone desligado';
  return (
    <span className={'mic-level' + (on ? ' on' : '') + (listening ? ' listening' : '')} role="img" aria-label={label} title={label}>
      <Icon name="mic" size={14} />
      <span className="mic-level-bar" aria-hidden="true">
        <span style={{ width: `${Math.round(Math.min(1, level) * 100)}%` }} />
      </span>
    </span>
  );
}
