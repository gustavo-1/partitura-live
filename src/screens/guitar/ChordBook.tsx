import { useState } from 'react';
import { usePracticeTime } from '../../lib/usePracticeTime';
import { Icon } from '../../components/Icon';
import { back } from '../../lib/router';
import { CHORDS, chordLongName } from '../../guitar/chords';
import { ChordDiagram } from '../../components/guitar/ChordDiagram';
import { strumChord } from '../../guitar/play';
import { GuitarActivityView } from './activities';

const GROUPS: { title: string; chords: string[] }[] = [
  { title: 'Primeiros acordes', chords: ['Em', 'D', 'A7', 'G', 'D7', 'C'] },
  { title: 'Maiores e menores', chords: ['A', 'Am', 'E', 'Dm', 'F', 'Bm'] },
  { title: 'Com sétima', chords: ['E7', 'G7', 'C7', 'B7', 'Am7', 'Em7', 'Fmaj7'] },
  { title: 'Suspensos e com nona', chords: ['Dsus2', 'Dsus4', 'Asus2', 'Cadd9'] },
];

export default function ChordBook() {
  usePracticeTime();
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div>
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => (sel ? setSel(null) : back('/treino'))} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>{sel ? `${sel} — ${chordLongName(sel)}` : 'Dicionário de acordes'}</h1>
      </div>
      {sel ? (
        <div className="card">
          <GuitarActivityView key={sel} activity={{ type: 'chord', chord: sel }} onComplete={() => undefined} />
          {(CHORDS[sel]?.length ?? 0) > 1 && (
            <div style={{ marginTop: 14 }}>
              <b className="small">Outras formas</b>
              <div className="gsong-chords">
                {CHORDS[sel].slice(1).map((s, i) => (
                  <div key={i} className="stack" style={{ alignItems: 'center', gap: 2 }}>
                    <ChordDiagram chord={sel} variant={i + 1} size={96} onClick={() => void strumChord(sel, i + 1)} />
                    <span className="tiny muted">{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        GROUPS.map((g) => (
          <section key={g.title} style={{ marginBottom: 16 }}>
            <h2>{g.title}</h2>
            <div className="chord-grid">
              {g.chords.map((c) => (
                <button key={c} className="chord-tile" onClick={() => setSel(c)} aria-label={`${c}: ${chordLongName(c)}`}>
                  <ChordDiagram chord={c} size={90} />
                </button>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
