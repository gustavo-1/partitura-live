import { allGuitarLessons, GUITAR_CURRICULUM, type GActivity } from '../../guitar/curriculum';
import { useStore } from '../../lib/store';
import { progress, type Progress } from '../../state/progress';
import { navigate } from '../../lib/router';
import { Icon, Stars, type IconName } from '../../components/Icon';
import { ProgressBar } from '../../components/ui';
import { InstrumentSwitch } from '../../components/InstrumentSwitch';

function lessonIcon(acts: GActivity[]): IconName {
  const t = new Set(acts.map((a) => a.type));
  if (t.has('song')) return 'music';
  if (t.has('changes')) return 'bolt';
  if (t.has('strum')) return 'metronome';
  if (t.has('chord')) return 'hand';
  if (t.has('tune')) return 'tuner';
  return 'book';
}

export function nextGuitarLessonId(p: Progress): string | null {
  const n = allGuitarLessons().find((x) => !(p.lessons[x.lesson.id]?.stars > 0));
  return n ? n.lesson.id : null;
}

export function GuitarPath() {
  const p = useStore(progress);
  const all = allGuitarLessons();
  const nextId = nextGuitarLessonId(p);
  const nextIndex = all.findIndex((x) => x.lesson.id === nextId);
  const done = all.filter((x) => p.lessons[x.lesson.id]?.stars > 0).length;
  return (
    <div>
      <div className="page-header">
        <h1 style={{ flex: 1 }}>Trilha do violão</h1>
        <InstrumentSwitch compact />
      </div>
      <p className="muted">
        Do primeiro acorde às primeiras músicas. Cada lição segue o mesmo caminho: ouvir o modelo, treinar a troca de acordes sozinha, tocar junto
        devagar e só então a música.
      </p>
      <div className="card flat" style={{ marginBottom: 22 }}>
        <div className="row between">
          <b>
            {done} de {all.length} lições
          </b>
          <span className="muted small">{Math.round((done / all.length) * 100)}%</span>
        </div>
        <div style={{ marginTop: 8 }}>
          <ProgressBar value={done / all.length} />
        </div>
      </div>
      {GUITAR_CURRICULUM.map((u, ui) => {
        const uDone = u.lessons.filter((l) => p.lessons[l.id]?.stars > 0).length;
        return (
          <section key={u.id} className="unit">
            <div className="unit-head">
              <div className="unit-badge" style={{ background: u.color }}>
                {ui + 1}
              </div>
              <div style={{ flex: 1 }}>
                <h2 style={{ margin: 0 }}>{u.title}</h2>
                <div className="small muted">{u.description}</div>
              </div>
              <span className="chip">
                {uDone}/{u.lessons.length}
              </span>
            </div>
            <div className="lesson-list">
              {u.lessons.map((l) => {
                const lp = p.lessons[l.id];
                const idx = all.findIndex((x) => x.lesson.id === l.id);
                const isNext = l.id === nextId;
                const locked = !lp && nextIndex >= 0 && idx > nextIndex;
                return (
                  <button
                    key={l.id}
                    className={'lesson-item' + (lp?.stars ? ' done' : '') + (isNext ? ' next' : '') + (locked ? ' locked' : '')}
                    onClick={() => {
                      if (locked && !confirm('Esta lição vem mais adiante na trilha. Quer abrir mesmo assim?')) return;
                      navigate('/violao/licao/' + l.id);
                    }}
                  >
                    <span className="lesson-icon" style={isNext ? { background: u.color, color: 'white' } : undefined}>
                      <Icon name={lp?.stars ? 'check' : locked ? 'lock' : lessonIcon(l.activities)} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b>{l.title}</b>
                      <div className="small muted">{l.summary}</div>
                    </span>
                    {lp ? <Stars n={lp.stars} /> : isNext ? <span className="chip accent">Próxima</span> : null}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      <div className="card flat small muted">Próximas unidades: batida do pop, ritmos brasileiros, dedilhado, tablatura com notas no braço, samba, baião, pestana e bossa.</div>
    </div>
  );
}
