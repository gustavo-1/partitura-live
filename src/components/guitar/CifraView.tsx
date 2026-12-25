import { useEffect, useRef } from 'react';
import type { GuitarSong } from '../../guitar/song';

interface Props {
  song: GuitarSong;
  /** compasso atual (destacado), ou -1 */
  current?: number;
  onBar?: (bar: number) => void;
  onChord?: (chord: string) => void;
  /** transposição só do nome (capotraste etc.) */
  rename?: (chord: string) => string;
}

/**
 * Cifra interativa: acordes em cima da letra, compasso por compasso.
 * Toque num acorde para ver o desenho; toque num compasso para começar dali.
 */
export function CifraView({ song, current = -1, onBar, onChord, rename = (c) => c }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const curLine = current >= 0 ? song.bars[current]?.line : -1;
  useEffect(() => {
    if (curLine < 0) return;
    const el = ref.current?.querySelector(`[data-line="${curLine}"]`) as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight - 160) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [curLine]);
  return (
    <div className="cifra" ref={ref}>
      {song.lines.map((line, li) => (
        <div key={li}>
          {line.section && <div className="cifra-section">{line.section}</div>}
          <div className={'cifra-line' + (li === curLine ? ' current' : '')} data-line={li}>
            {line.pickup && <span className="cifra-pickup">{line.pickup}</span>}
            {line.bars.map((bar) => (
              <span
                key={bar.index}
                className={'cifra-bar' + (bar.index === current ? ' on' : '')}
                onClick={onBar ? () => onBar(bar.index) : undefined}
                data-bar={bar.index}
              >
                {bar.segs.map((seg, si) => (
                  <span key={si} className="cifra-seg">
                    <span
                      className={'cifra-chord' + (seg.chord ? '' : ' blank')}
                      role={seg.chord && onChord ? 'button' : undefined}
                      onClick={
                        seg.chord && onChord
                          ? (e) => {
                              e.stopPropagation();
                              onChord(seg.chord!);
                            }
                          : undefined
                      }
                    >
                      {seg.chord ? rename(seg.chord) : ' '}
                    </span>
                    <span className="cifra-text">{seg.text.trim() ? seg.text : '   '}</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
