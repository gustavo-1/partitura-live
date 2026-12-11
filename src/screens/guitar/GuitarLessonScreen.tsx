import { useCallback, useMemo, useState } from 'react';
import { allGuitarLessons, findGuitarLesson, guitarWarmup, type GActivity } from '../../guitar/curriculum';
import { navigate } from '../../lib/router';
import { useStore } from '../../lib/store';
import { bumpDay, progress, recordLesson, starsFor } from '../../state/progress';
import { Icon, Stars } from '../../components/Icon';
import { ProgressBar } from '../../components/ui';
import { usePracticeTime } from '../../lib/usePracticeTime';
import { Confetti } from '../../components/Celebration';
import { GuitarActivityView } from './activities';

const SKIPPABLE: GActivity['type'][] = ['chord', 'changes', 'strum', 'song', 'tune'];

export default function GuitarLessonScreen({ id }: { id: string }) {
  const found = findGuitarLesson(id);
  usePracticeTime();
  const p = useStore(progress);
  const [finished, setFinished] = useState<{ acc: number; stars: number } | null>(null);
  const [run, setRun] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const warmup = useMemo(() => (found ? guitarWarmup(found.lesson.id) : []), [found?.lesson.id, run]);
  const next = found ? (allGuitarLessons()[found.index + 1] ?? null) : null;
  if (!found) return <div className="empty">Lição não encontrada.</div>;
  const { lesson, unit } = found;

  if (finished) {
    const prev = p.lessons[lesson.id]?.stars ?? 0;
    return (
      <div className="lesson-shell">
        {finished.stars >= 2 && <Confetti />}
        <div className="result-hero">
          <Stars n={finished.stars} />
          <div className="big">{Math.round(finished.acc * 100)}%</div>
          <h2>{finished.stars >= 2 ? 'Lição concluída!' : finished.stars === 1 ? 'Concluída — dá para melhorar!' : 'Vale a pena repetir esta lição'}</h2>
          <p className="muted">
            {lesson.title}
            {prev > finished.stars && ` · seu recorde continua ${'★'.repeat(prev)}`}
          </p>
          <p className="small muted" style={{ maxWidth: 420, margin: '0 auto' }}>
            Amanhã, repita o minuto de trocas desta lição: treinar em dias diferentes fixa mais do que repetir muitas vezes hoje.
          </p>
          <div className="stack" style={{ maxWidth: 360, margin: '20px auto 0' }}>
            {next && finished.stars > 0 && (
              <button className="btn primary lg block" onClick={() => navigate('/violao/licao/' + next.lesson.id)}>
                Próxima: {next.lesson.title} <Icon name="next" />
              </button>
            )}
            <button
              className={'btn block' + (finished.stars === 0 ? ' primary lg' : '')}
              onClick={() => {
                setFinished(null);
                setRun((r) => r + 1);
              }}
            >
              <Icon name="restart" /> Refazer lição
            </button>
            <button className="btn ghost block" onClick={() => navigate('/trilha')}>
              Voltar para a trilha
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Runner
      key={run}
      acts={[...warmup, ...lesson.activities]}
      warm={warmup.length}
      heading={
        <span style={{ fontWeight: 650, color: unit.color }}>
          {unit.title} · {lesson.title}
        </span>
      }
      onExit={() => navigate('/trilha')}
      onFinish={(acc) => {
        recordLesson(lesson.id, acc);
        if (starsFor(acc) > 0) bumpDay('glessons');
        setFinished({ acc, stars: starsFor(acc) });
      }}
    />
  );
}

function Runner({
  acts,
  warm,
  heading,
  onExit,
  onFinish,
}: {
  acts: GActivity[];
  warm: number;
  heading: React.ReactNode;
  onExit: () => void;
  onFinish: (acc: number) => void;
}) {
  const [step, setStep] = useState(0);
  const [scores, setScores] = useState<(number | null)[]>([]);
  const [current, setCurrent] = useState<number | null | undefined>(undefined);
  const onComplete = useCallback((s: number | null) => setCurrent(s), []);
  const act = acts[step];
  const advance = (override?: number | null) => {
    const sc = [...scores];
    sc[step] = override !== undefined ? override : current === undefined ? null : current;
    setScores(sc);
    setCurrent(undefined);
    if (step + 1 >= acts.length) {
      const scored = sc.filter((x, i): x is number => typeof x === 'number' && i >= warm);
      onFinish(scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : 1);
    } else setStep(step + 1);
  };
  if (!act) return null;
  const skippable = SKIPPABLE.includes(act.type);
  return (
    <div className="lesson-shell">
      <div className="lesson-top">
        <button className="btn ghost icon" onClick={onExit} aria-label="Sair">
          <Icon name="x" />
        </button>
        <ProgressBar value={step / acts.length} />
      </div>
      <div className="lesson-heading small">
        {heading}
        {step < warm && <span className="chip warm-chip">Aquecimento</span>}
      </div>
      <div className="lesson-body">
        <GuitarActivityView key={step} activity={act} onComplete={onComplete} />
      </div>
      <div className="lesson-footer">
        {skippable && current === undefined && (
          <button className="btn ghost" onClick={() => advance(null)}>
            Pular
          </button>
        )}
        <button className="btn primary lg" disabled={!(current !== undefined || act.type === 'info')} onClick={() => advance()}>
          {step + 1 >= acts.length ? 'Concluir' : 'Continuar'}
        </button>
      </div>
    </div>
  );
}
