import { useState } from 'react';
import { navigate } from '../lib/router';
import { today } from '../state/progress';
import { pickOfDay } from '../lib/daily';

export interface TodayRoutes {
  /** ~2 min com o instrumento */
  two: string;
  /** ~5 min: a próxima lição */
  five: string;
  /** ~10 min: uma música */
  ten: string;
  /** só o celular, sem o instrumento (alterna por dia) */
  phone: { href: string; label: string }[];
}

/**
 * "Quanto tempo você tem agora?": dois toques até tocar. O app escolhe a atividade pelo tempo e
 * por ter ou não o instrumento por perto, para a pessoa não gastar energia decidindo.
 */
export function TodayPicker({ instrument, routes }: { instrument: 'piano' | 'violao'; routes: TodayRoutes }) {
  const [hasInst, setHasInst] = useState(true);
  const guitar = instrument === 'violao';
  const name = guitar ? 'violão' : 'teclado';
  const phone = pickOfDay(routes.phone, today()); // o treino sem instrumento muda a cada dia
  return (
    <div className="card today-picker">
      <b>Quanto tempo você tem agora?</b>
      <div className="today-tabs" role="tablist">
        <button role="tab" aria-selected={hasInst} className={'chip' + (hasInst ? ' on' : '')} onClick={() => setHasInst(true)}>
          {guitar ? '🎸' : '🎹'} Com o {name}
        </button>
        <button role="tab" aria-selected={!hasInst} className={'chip' + (!hasInst ? ' on' : '')} onClick={() => setHasInst(false)}>
          📱 Só o celular
        </button>
      </div>
      {hasInst ? (
        <>
          <div className="today-times">
            <button className="btn" onClick={() => navigate(routes.two)}>
              <b>2 min</b>
              <span className="tiny muted">{guitar ? 'trocas de acorde' : 'revisão'}</span>
            </button>
            <button className="btn" onClick={() => navigate(routes.five)}>
              <b>5 min</b>
              <span className="tiny muted">uma lição</span>
            </button>
            <button className="btn" onClick={() => navigate(routes.ten)}>
              <b>10 min</b>
              <span className="tiny muted">uma música</span>
            </button>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>
            {guitar
              ? 'Lugar barulhento? Tudo funciona sem microfone: você mesmo marca quando o acorde soou limpo.'
              : 'Sem silêncio ou sem teclado? Dá para tocar no teclado da tela ou no do computador.'}
          </p>
        </>
      ) : (
        <>
          <button className="btn primary block" onClick={() => navigate(phone.href)}>
            <b>2 min de {phone.label}</b>
          </button>
          <p className="tiny muted" style={{ margin: 0 }}>
            Para o ônibus, a fila ou o intervalo. Também conta para a meta e para a sequência.
          </p>
        </>
      )}
    </div>
  );
}
