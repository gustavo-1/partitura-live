import { parseLine, playable, type Cifra } from '../guitar/cifra';
import { transposeChord } from '../guitar/chords';

/** Os acordes da cifra, parte por parte, no tom em que a música soa (para o teclado). */
export function CifraChords({ cifra }: { cifra: Cifra }) {
  const name = (sym: string) => (cifra.capo ? transposeChord(playable(sym), cifra.capo, true) : playable(sym));
  return (
    <div className="card cifra-chords">
      {cifra.sections.map((s, i) => (
        <div key={i}>
          {s.name && <div className="cifra-section">{s.name}</div>}
          {s.lines.map((l, k) => (
            <div key={k} className="cifra-chips">
              {parseLine(l).map((c, j) => (
                <span key={j} className="chip chord-chip">
                  {name(c.sym)}
                </span>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
