import { chordLongName, chordShape, shapeSpan, type ChordShape } from '../../guitar/chords';

export type StringState = 'ok' | 'bad' | 'wait' | undefined;

interface Props {
  chord: string;
  variant?: number;
  shape?: ChordShape;
  /** largura em px */
  size?: number;
  /** mostra o nome em cima */
  title?: boolean;
  /** situação de cada corda (conferência corda por corda) */
  states?: StringState[];
  /** destaca dedos que ficam no lugar na troca (dedo-âncora) */
  anchors?: number[];
  onClick?: () => void;
  className?: string;
}

/**
 * Diagrama de acorde: as 6 cordas na vertical (6ª à esquerda), casas na horizontal, pestana em cima.
 * Bolinhas com o número do dedo; "×" = não tocar; "○" = corda solta.
 */
export function ChordDiagram({ chord, variant = 0, shape, size = 104, title = true, states, anchors, onClick, className }: Props) {
  const s = shape ?? chordShape(chord, variant);
  if (!s) return <span className="chip">{chord}</span>;
  const { first, last } = shapeSpan(s);
  const base = last <= 4 ? 1 : first;
  const nFrets = Math.max(4, last - base + 1);
  const padX = size * 0.16;
  const top = (title ? size * 0.3 : size * 0.08) + size * 0.13;
  const sx = (size - 2 * padX) / 5;
  const sy = sx * 1.25;
  const h = top + nFrets * sy + size * 0.06;
  const x = (i: number) => padX + i * sx;
  const yFret = (f: number) => top + (f - base + 0.5) * sy;
  const r = sx * 0.41;
  return (
    <svg
      className={'chord-diagram' + (onClick ? ' clickable' : '') + (className ? ' ' + className : '')}
      width={size}
      height={h}
      viewBox={`0 0 ${size} ${h}`}
      role={onClick ? 'button' : 'img'}
      aria-label={`${chord}: ${chordLongName(chord)}`}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
    >
      {title && (
        <text x={size / 2} y={size * 0.2} textAnchor="middle" className="cd-title" fontSize={size * 0.19}>
          {chord}
        </text>
      )}
      {/* casas */}
      {Array.from({ length: nFrets + 1 }, (_, i) => (
        <line key={'f' + i} x1={x(0)} x2={x(5)} y1={top + i * sy} y2={top + i * sy} className="cd-line" strokeWidth={i === 0 && base === 1 ? 4 : 1.2} />
      ))}
      {/* cordas (as graves mais grossas) */}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={'s' + i} x1={x(i)} x2={x(i)} y1={top} y2={top + nFrets * sy} className="cd-line" strokeWidth={1.6 - i * 0.15} />
      ))}
      {base > 1 && (
        <text x={x(0) - sx * 0.35} y={top + sy * 0.62} textAnchor="end" fontSize={size * 0.12} className="cd-base">
          {base}ª
        </text>
      )}
      {/* soltas, não tocar e situação de cada corda */}
      {s.frets.map((f, i) => {
        const st = states?.[i];
        const yy = top - sy * 0.42;
        if (f === null)
          return (
            <text key={'m' + i} x={x(i)} y={yy + r * 0.45} textAnchor="middle" fontSize={r * 1.7} className="cd-x">
              ×
            </text>
          );
        if (f === 0) return <circle key={'m' + i} cx={x(i)} cy={yy} r={r * 0.62} className={'cd-open' + (st ? ' st-' + st : '')} />;
        return st ? <circle key={'m' + i} cx={x(i)} cy={yy} r={r * 0.35} className={'cd-dot-state st-' + st} /> : null;
      })}
      {/* pestana */}
      {s.barre && (
        <rect
          x={x(s.barre.from) - r}
          y={yFret(s.barre.fret) - r}
          width={x(s.barre.to) - x(s.barre.from) + 2 * r}
          height={2 * r}
          rx={r}
          className="cd-finger"
        />
      )}
      {/* dedos */}
      {s.frets.map((f, i) => {
        if (f === null || f === 0) return null;
        const finger = s.fingers[i];
        const st = states?.[i];
        const anchor = finger !== null && anchors?.includes(finger);
        return (
          <g key={'d' + i}>
            <circle cx={x(i)} cy={yFret(f)} r={r} className={'cd-finger' + (anchor ? ' anchor' : '') + (st ? ' st-' + st : '')} />
            {finger !== null && (
              <text x={x(i)} y={yFret(f) + r * 0.42} textAnchor="middle" fontSize={r * 1.2} className="cd-num">
                {finger}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
