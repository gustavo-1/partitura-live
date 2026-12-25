import { countLabels, handDirection, type Stroke, type StrumPattern } from '../../guitar/strum';

function Arrow({ dir, faded }: { dir: 'down' | 'up'; faded?: boolean }) {
  return (
    <svg viewBox="0 0 20 32" className={'ss-arrow' + (faded ? ' faded' : '')} aria-hidden="true">
      {dir === 'down' ? <path d="M10 2 V26 M3 19 L10 28 L17 19" /> : <path d="M10 30 V6 M3 13 L10 4 L17 13" />}
    </svg>
  );
}

function strokeLabel(s: Stroke): string {
  switch (s.kind) {
    case 'down':
      return 'para baixo';
    case 'up':
      return 'para cima';
    case 'ghost':
      return 'no ar';
    case 'mute':
      return 'abafado';
    case 'bass':
      return 'polegar no baixo';
    case 'alt':
      return 'polegar no outro baixo';
    case 'pluck':
      return (s.fingers ?? []).join(' ');
    default:
      return 'pausa';
  }
}

/**
 * Faixa da batida: a contagem "1 e 2 e…" e o que a mão faz em cada casa.
 * Casas sem toque ("·") mostram a seta apagada: a mão continua indo e voltando.
 */
export function StrumStrip({ pattern, active = -1, compact }: { pattern: StrumPattern; active?: number; compact?: boolean }) {
  const labels = countLabels(pattern);
  return (
    <div
      className={'strum-strip' + (compact ? ' compact' : '')}
      style={{ gridTemplateColumns: `repeat(${pattern.slots.length}, minmax(0, 1fr))` }}
      role="img"
      aria-label={`${pattern.name}: ${pattern.slots.map(strokeLabel).join(', ')}`}
    >
      {pattern.slots.map((s, i) => {
        const beat = i % pattern.perBeat === 0;
        return (
          <div key={i} className={'ss-slot' + (i === active ? ' on' : '') + (beat ? ' beat' : '') + (s.kind === 'ghost' ? ' ghost' : '')}>
            <span className="ss-accent">{s.accent ? '>' : ''}</span>
            <span className="ss-glyph">
              {s.kind === 'down' || s.kind === 'up' ? (
                <Arrow dir={s.kind} />
              ) : s.kind === 'ghost' ? (
                <Arrow dir={handDirection(i)} faded />
              ) : s.kind === 'mute' ? (
                <b className="ss-x">×</b>
              ) : s.kind === 'bass' ? (
                <b className="ss-p">P</b>
              ) : s.kind === 'alt' ? (
                <b className="ss-p">P2</b>
              ) : s.kind === 'pluck' ? (
                <b className="ss-p">{s.fingers?.length === 3 && s.fingers.join('') === 'ima' ? 'ima' : s.fingers?.join('+')}</b>
              ) : (
                <span className="ss-rest">–</span>
              )}
            </span>
            <span className="ss-count">{labels[i]}</span>
          </div>
        );
      })}
    </div>
  );
}
