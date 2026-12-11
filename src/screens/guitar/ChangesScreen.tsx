import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { back } from '../../lib/router';
import { useStore } from '../../lib/store';
import { changeKey, progress } from '../../state/progress';
import { allGuitarLessons } from '../../guitar/curriculum';
import { ChangesAct } from './activities';
import { usePracticeTime } from '../../lib/usePracticeTime';

/** Pares da trilha, na ordem em que aparecem. */
function lessonPairs(): [string, string][] {
  const out: [string, string][] = [];
  for (const { lesson } of allGuitarLessons())
    for (const a of lesson.activities) if (a.type === 'changes' && !out.some(([x, y]) => changeKey(x, y) === changeKey(a.a, a.b))) out.push([a.a, a.b]);
  return out;
}

export default function ChangesScreen() {
  usePracticeTime();
  const p = useStore(progress);
  const pairs = lessonPairs();
  const stat = (a: string, b: string) => p.changes?.[changeKey(a, b)];
  // sugestão: o par treinado com menor recorde (ou o mais antigo)
  const trained = pairs.filter(([a, b]) => stat(a, b));
  const suggestion = [...trained].sort((x, y) => (stat(...x)!.best - stat(...y)!.best) || stat(...x)!.last - stat(...y)!.last)[0] ?? pairs[0];
  const [pair, setPair] = useState<[string, string]>(suggestion);
  const [run, setRun] = useState(0);
  return (
    <div>
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => back('/treino')} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>Minuto de trocas</h1>
      </div>
      <p className="small muted">
        Escolha um par. Sugestão: o par mais lento ({suggestion.join(' ↔ ')}). Treinar a troca sozinha, em dias diferentes, é o que deixa a música
        fluir.
      </p>
      <div className="chip-choices" role="radiogroup" aria-label="Par de acordes" style={{ marginBottom: 12 }}>
        {pairs.map(([a, b]) => {
          const s = stat(a, b);
          const on = changeKey(a, b) === changeKey(...pair);
          return (
            <button
              key={a + b}
              role="radio"
              aria-checked={on}
              className={'chip-btn' + (on ? ' on' : '')}
              onClick={() => {
                setPair([a, b]);
                setRun((r) => r + 1);
              }}
            >
              {a} ↔ {b}
              {s ? ` · ${s.best}` : ''}
            </button>
          );
        })}
      </div>
      <div className="card">
        <ChangesAct key={run} activity={{ type: 'changes', a: pair[0], b: pair[1], seconds: 60 }} onComplete={() => undefined} />
      </div>
    </div>
  );
}
