import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { BpmInput, BPM_MAX, BPM_MIN } from '../../components/BpmInput';
import { StrumTimer } from '../../components/guitar/StrumTimer';
import { back } from '../../lib/router';
import { useStore } from '../../lib/store';
import { usePracticeTime } from '../../lib/usePracticeTime';
import { progress } from '../../state/progress';
import { getPattern } from '../../guitar/strum';

/** Batidas do treino (as de dedilhado ficam para o treino de dedilhado). */
const IDS = ['t4', 't3', 'colcheias', 'pop', 'abafado', 'marchinha', 'valsa', 'toada', 'baixo-alternado', 'arpejo', 'arpejo-3'];

export default function StrumScreen() {
  usePracticeTime();
  const p = useStore(progress);
  const [id, setId] = useState('t4');
  const [bpm, setBpm] = useState(70);
  const pattern = getPattern(id)!;
  const best = p.strums?.[id];
  return (
    <div>
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => back('/treino')} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>Batida no tempo</h1>
      </div>
      <p className="small muted">
        Segure um acorde que você já sabe (ou abafe as cordas com a mão esquerda) e toque a batida junto com o clique. O microfone mostra cada batida:
        no tempo, adiantada ou atrasada. Comece devagar — firmeza no tempo vem antes de velocidade.
      </p>
      <div className="chip-choices" role="radiogroup" aria-label="Batida" style={{ marginBottom: 10 }}>
        {IDS.map((pid) => {
          const pt = getPattern(pid)!;
          const s = p.strums?.[pid];
          return (
            <button key={pid} role="radio" aria-checked={pid === id} className={'chip-btn' + (pid === id ? ' on' : '')} onClick={() => setId(pid)}>
              {pt.name}
              {s ? ` · ${Math.round(s.best * 100)}%` : ''}
            </button>
          );
        })}
      </div>
      <div className="card">
        <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
          <b>{pattern.name}</b>
          <BpmInput bpm={bpm} onSet={(b) => setBpm(Math.max(BPM_MIN, Math.min(BPM_MAX, b)))} className="chip" />
        </div>
        <p className="tiny muted" style={{ marginTop: 0 }}>
          {pattern.desc}
          {best ? ` Seu melhor: ${Math.round(best.best * 100)}% a ${best.bpm} bpm.` : ''}
        </p>
        <StrumTimer pattern={pattern} bpm={bpm} />
      </div>
    </div>
  );
}
