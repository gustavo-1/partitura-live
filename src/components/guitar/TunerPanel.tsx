import { useEffect, useRef, useState } from 'react';
import { usePitch } from '../../guitar/usePitch';
import { STANDARD_TUNING, STRING_NAMES, stringNumber } from '../../guitar/chords';
import { playGuitarNote, preloadGuitar } from '../../audio/guitar';
import { resumeAudio } from '../../audio/context';
import { bumpDay } from '../../state/progress';

const freqOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const IN_TUNE = 5; // cents

/**
 * Afinador do violão: reconhece a corda mais próxima (ou a escolhida), mostra o ponteiro em cents
 * e diz para que lado girar a tarraxa.
 */
export function TunerPanel({ onAllTuned }: { onAllTuned?: () => void }) {
  const [manual, setManual] = useState<number | null>(null); // índice da corda escolhida
  const [tuned, setTuned] = useState<boolean[]>(Array(6).fill(false));
  const okSince = useRef<{ s: number; t: number } | null>(null);
  const { pitch, state, level } = usePitch(true, { range: [65, 400], minClarity: 0.8 });
  useEffect(() => {
    void preloadGuitar();
  }, []);

  // corda alvo: a escolhida ou a mais próxima do som
  let target = manual;
  if (target === null && pitch) {
    let best = 0;
    for (let i = 1; i < 6; i++)
      if (Math.abs(pitch.freq / freqOf(STANDARD_TUNING[i]) - 1) < Math.abs(pitch.freq / freqOf(STANDARD_TUNING[best]) - 1)) best = i;
    target = best;
  }
  const cents = pitch && target !== null ? 1200 * Math.log2(pitch.freq / freqOf(STANDARD_TUNING[target])) : null;
  const ok = cents !== null && Math.abs(cents) <= IN_TUNE;

  useEffect(() => {
    if (!ok || target === null) {
      okSince.current = null;
      return;
    }
    const now = performance.now();
    if (!okSince.current || okSince.current.s !== target) okSince.current = { s: target, t: now };
    else if (now - okSince.current.t > 700 && !tuned[target]) {
      const next = tuned.map((v, i) => v || i === target);
      setTuned(next);
      if (next.every(Boolean)) {
        bumpDay('tuned');
        onAllTuned?.();
      }
    }
  }, [ok, target, pitch, tuned, onAllTuned]);

  const clamp = cents === null ? 0 : Math.max(-50, Math.min(50, cents));
  const msg =
    state === 'denied'
      ? 'O navegador bloqueou o microfone. Libere o acesso nas configurações do site para usar o afinador.'
      : state === 'unsupported' || state === 'error'
        ? 'Não foi possível usar o microfone neste aparelho.'
        : !pitch
          ? level > 0.05
            ? 'Toque uma corda solta de cada vez, deixando soar.'
            : 'Toque uma corda solta. O afinador escuta pelo microfone.'
          : ok
            ? 'Afinada! ✓'
            : cents! < 0
              ? `Grave demais: aperte a tarraxa da ${stringNumber(target!)}ª corda devagar`
              : `Aguda demais: afrouxe a tarraxa da ${stringNumber(target!)}ª corda devagar`;

  return (
    <div className="tuner">
      <div className={'tuner-note' + (ok ? ' ok' : '')} aria-live="polite">
        {target !== null ? (
          <>
            <b>{STRING_NAMES[target]}</b>
            <span>{stringNumber(target)}ª corda</span>
          </>
        ) : (
          <span className="muted">—</span>
        )}
      </div>
      <div className="tuner-gauge" aria-hidden="true">
        <div className="tuner-scale">
          <span>−50</span>
          <span>0</span>
          <span>+50</span>
        </div>
        <div className="tuner-zone" />
        {cents !== null && <div className={'tuner-needle' + (ok ? ' ok' : '')} style={{ left: `${50 + clamp}%` }} />}
      </div>
      <div className="tuner-cents">{cents !== null ? `${Math.round(cents) > 0 ? '+' : ''}${Math.round(cents)} cents` : ' '}</div>
      <p className={'tuner-msg' + (ok ? ' ok' : '')}>{msg}</p>
      <div className="tuner-strings" role="group" aria-label="Cordas">
        {STANDARD_TUNING.map((m, i) => (
          <button
            key={i}
            className={'tuner-string' + (manual === i ? ' on' : '') + (tuned[i] ? ' done' : '') + (target === i ? ' target' : '')}
            onClick={async () => {
              await resumeAudio();
              setManual((x) => (x === i ? null : i));
              playGuitarNote(m, undefined, 2.5, 0.75);
            }}
            title={`${stringNumber(i)}ª corda — ${STRING_NAMES[i]} (toque para ouvir a nota)`}
          >
            <b>{STRING_NAMES[i]}</b>
            <span>{tuned[i] ? '✓' : `${stringNumber(i)}ª`}</span>
          </button>
        ))}
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>
        {manual === null ? 'Automático: o afinador descobre qual corda você tocou.' : 'Corda fixa: toque nela de novo para voltar ao automático.'}{' '}
        Toque num botão para ouvir a nota de referência.
      </p>
    </div>
  );
}
