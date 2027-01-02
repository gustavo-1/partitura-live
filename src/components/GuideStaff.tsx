import { useEffect, useState } from 'react';
import { diatonic, whiteOf } from '../music/landmarks';

/** Nota desenhada na pauta (semibreve). `x` em pixels. */
export interface GNote {
  midi: number;
  x: number;
  tone?: 'ink' | 'ghost' | 'ok' | 'bad' | 'guide' | 'hint';
  label?: string;
  labelPos?: 'below' | 'right';
  /** acidente desenhado antes da nota (♯, ♭…) */
  acc?: string;
}

interface Props {
  clef: 'treble' | 'bass' | 'grand';
  width: number;
  /** distância entre as linhas (px) */
  space?: number;
  notes?: GNote[];
  /** degraus mostrados (padrão: a pauta com folga para as suplementares) */
  range?: [number, number];
  /** clicar na pauta para escolher uma posição (linha ou espaço) */
  pick?: { range: [number, number]; x: number; onPick: (midi: number) => void };
  /** bolinhas numeradas do caminho (contando degraus) */
  steps?: { midi: number; x: number; n: number }[];
  /** pauta de 11 linhas: a linha do Dó central, pontilhada, entre as duas claves */
  middleLine?: boolean;
  className?: string;
}

const LINES = { treble: [30, 32, 34, 36, 38], bass: [18, 20, 22, 24, 26] };
const DEFAULT_RANGE = { treble: [25, 43], bass: [13, 31], grand: [13, 43] } as const;
export const CLEF_SPACES = 3.4; // largura reservada para a clave, em espaços

let fontPromise: Promise<void> | null = null;
/** A fonte musical (Bravura) vem com o VexFlow; carrega uma vez para desenhar as claves. */
function useMusicFont(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    fontPromise ??= import('./score/renderScore').then((m) => m.ensureMusicFonts()).catch(() => undefined);
    void fontPromise.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/**
 * Pauta desenhada à mão (SVG) para o treino de leitura: notas em qualquer posição horizontal
 * (alinhadas às teclas do teclado), notas-guia coloridas, caminho em degraus e escolha de posição por toque.
 */
export function GuideStaff({ clef, width, space = 12, notes = [], range, pick, steps, middleLine, className }: Props) {
  const fontReady = useMusicFont();
  const [hover, setHover] = useState<number | null>(null);
  const S = space;
  const [dMin, dMax] = range ?? DEFAULT_RANGE[clef];
  const top = S * 0.8;
  const y = (d: number) => top + ((dMax - d) * S) / 2;
  const height = y(dMin) + S * 0.8 + (notes.some((n) => n.label && n.labelPos !== 'right') ? S * 1.3 : 0);
  const staves = clef === 'grand' ? (['treble', 'bass'] as const) : ([clef] as const);
  const lines = staves.flatMap((s) => LINES[s]);
  const x0 = S * 0.6;

  // linhas suplementares de uma nota
  const ledgers = (d: number): number[] => {
    if (lines.includes(d) || staves.some((s) => d > LINES[s][0] && d < LINES[s][4])) return [];
    const out: number[] = [];
    if (clef === 'grand' && d > 26 && d < 30) return d === 28 ? [28] : [];
    const topLine = Math.max(...lines);
    const bottomLine = Math.min(...lines);
    if (d > topLine) for (let e = topLine + 2; e <= d; e += 2) out.push(e);
    if (d < bottomLine) for (let e = bottomLine - 2; e >= d; e -= 2) out.push(e);
    return out;
  };

  const color: Record<NonNullable<GNote['tone']>, string> = {
    ink: 'var(--ink)',
    ghost: 'var(--muted)',
    ok: 'var(--ok)',
    bad: 'var(--bad)',
    guide: 'var(--accent)',
    hint: 'var(--lh, #f59e0b)',
  };

  const head = (x: number, d: number, tone: NonNullable<GNote['tone']>, key: string | number) => (
    <g key={key} opacity={tone === 'ghost' ? 0.45 : 1}>
      {ledgers(d).map((e) => (
        <line key={e} x1={x - S * 1.25} x2={x + S * 1.25} y1={y(e)} y2={y(e)} stroke="var(--ink)" strokeWidth={1.3} />
      ))}
      <ellipse cx={x} cy={y(d)} rx={S * 0.82} ry={S * 0.52} fill={color[tone]} />
      <ellipse cx={x} cy={y(d)} rx={S * 0.4} ry={S * 0.27} fill="var(--surface)" transform={`rotate(-35 ${x} ${y(d)})`} />
    </g>
  );

  return (
    <svg
      className={'guide-staff ' + (className ?? '')}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Pauta"
    >
      {/* linhas da pauta */}
      {lines.map((d) => (
        <line key={d} x1={x0} x2={width - 2} y1={y(d)} y2={y(d)} stroke="var(--ink)" strokeWidth={1.1} opacity={0.75} />
      ))}
      {middleLine && clef === 'grand' && (
        <line x1={x0} x2={width - 2} y1={y(28)} y2={y(28)} stroke="var(--accent)" strokeWidth={1} strokeDasharray="3 5" opacity={0.55} />
      )}
      {/* claves */}
      {fontReady &&
        staves.map((s) => (
          <text key={s} x={x0 + S * 0.3} y={y(s === 'treble' ? 32 : 24)} fontFamily="Bravura" fontSize={S * 4} fill="var(--ink)" aria-hidden="true">
            {s === 'treble' ? '' : ''}
          </text>
        ))}
      {/* área de toque: cada linha e cada espaço */}
      {pick &&
        Array.from({ length: pick.range[1] - pick.range[0] + 1 }, (_, i) => pick.range[0] + i).map((d) => (
          <rect
            key={'p' + d}
            className="guide-pick"
            data-d={d}
            x={x0 + S * CLEF_SPACES}
            y={y(d) - S / 4}
            width={width - x0 - S * CLEF_SPACES}
            height={S / 2}
            fill="transparent"
            onPointerEnter={() => setHover(d)}
            onPointerLeave={() => setHover((h) => (h === d ? null : h))}
            onClick={() => pick.onPick(whiteOf(d))}
          />
        ))}
      {pick && hover !== null && head(pick.x, hover, 'ghost', 'hover')}
      {/* caminho em degraus */}
      {steps?.map((s) => (
        <g key={'s' + s.n}>
          <circle cx={s.x} cy={y(diatonic(s.midi))} r={S * 0.42} fill="var(--accent)" opacity={0.85} />
          <text x={s.x} y={y(diatonic(s.midi)) + S * 0.3} textAnchor="middle" fontSize={S * 0.8} fontWeight={700} fill="#fff">
            {s.n}
          </text>
        </g>
      ))}
      {/* notas */}
      {notes.map((n, i) => {
        const d = diatonic(n.midi);
        const tone = n.tone ?? 'ink';
        return (
          <g key={i} style={{ pointerEvents: 'none' }}>
            {head(n.x, d, tone, 'h')}
            {n.acc && (
              <text x={n.x - S * 1.1} y={y(d) + S * 0.55} textAnchor="end" fontSize={S * 1.9} fill={color[tone]}>
                {n.acc}
              </text>
            )}
            {n.label &&
              (n.labelPos === 'right' ? (
                <text x={n.x + S * 1.1} y={y(d) + S * 0.35} fontSize={S * 0.95} fill={color[tone]} fontWeight={600} className="guide-halo">
                  {n.label}
                </text>
              ) : (
                <text x={n.x} y={height - S * 0.35} textAnchor="middle" fontSize={S * 0.9} fill={color[tone]} fontWeight={600}>
                  {n.label}
                </text>
              ))}
          </g>
        );
      })}
    </svg>
  );
}
