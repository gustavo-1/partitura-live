import { useState } from 'react';
import { useStore } from '../lib/store';
import { settings } from '../state/settings';
import { buildIcs, downloadIcs, googleCalendarUrl, type Reminder } from '../lib/calendar';
import { installState, promptInstall } from '../lib/install';
import { Seg } from './ui';

function appLink(): string {
  return location.origin + location.pathname + '#/';
}

/** Escolher horário e lugar e mandar para o calendário. Usado no cartão da tela inicial e nas configurações. */
export function ReminderForm({ onDone }: { onDone?: () => void }) {
  const st = useStore(settings);
  const [r, setR] = useState<Reminder>(st.reminder ?? { time: '20:00', days: 'todos', place: '' });
  const save = () => settings.set({ reminder: r });
  return (
    <div className="reminder-form">
      <div className="row nowrap" style={{ gap: 8 }}>
        <label className="small">
          Horário <input type="time" value={r.time} onChange={(e) => setR({ ...r, time: e.target.value || '20:00' })} aria-label="Horário" />
        </label>
        <Seg<Reminder['days']>
          value={r.days}
          onChange={(days) => setR({ ...r, days })}
          options={[
            { value: 'todos', label: 'Todo dia' },
            { value: 'uteis', label: 'Dias úteis' },
          ]}
        />
      </div>
      <input
        type="text"
        maxLength={80}
        value={r.place}
        onChange={(e) => setR({ ...r, place: e.target.value })}
        placeholder="Quando/onde? Ex.: depois do jantar, na sala"
        aria-label="Quando ou onde"
      />
      <div className="row" style={{ gap: 8 }}>
        <a
          className="btn sm primary"
          href={googleCalendarUrl(r, st.instrument, appLink())}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            save();
            onDone?.();
          }}
        >
          Google Agenda
        </a>
        <button
          className="btn sm"
          onClick={() => {
            downloadIcs(buildIcs(r, st.instrument, appLink()));
            save();
            onDone?.();
          }}
        >
          Outro calendário (.ics)
        </button>
      </div>
      {st.reminder && (
        <span className="tiny muted">
          Combinado: {st.reminder.days === 'uteis' ? 'dias úteis' : 'todo dia'} às {st.reminder.time}
          {st.reminder.place ? `, ${st.reminder.place}` : ''}.
        </span>
      )}
    </div>
  );
}

/**
 * Cartão "caber na rotina": horário combinado (intenção de implementação), instrumento à vista
 * e instalar o app. Aparece depois da primeira prática e some quando a pessoa fecha.
 */
export function HabitCard() {
  const st = useStore(settings);
  const inst = useStore(installState);
  const [open, setOpen] = useState(false);
  if (st.habitCardDismissed) return null;
  const guitar = st.instrument === 'violao';
  const showInstall = !inst.installed && (inst.canPrompt || inst.ios);
  const close = () => settings.set({ habitCardDismissed: true });
  return (
    <div className="card habit-card">
      <div className="row between nowrap">
        <b>Faça caber na rotina</b>
        <button className="btn sm ghost" onClick={close} aria-label="Fechar">
          Agora não
        </button>
      </div>
      <ul className="habit-list small">
        <li>
          <span aria-hidden>📅</span>
          <span>
            <b>Combine um horário.</b> Quem decide antes “quando e onde” pratica bem mais.{' '}
            {st.reminder ? (
              <>
                Combinado: {st.reminder.time}
                {st.reminder.place ? `, ${st.reminder.place}` : ''}.
              </>
            ) : (
              !open && (
                <button className="link-btn" onClick={() => setOpen(true)}>
                  Escolher horário
                </button>
              )
            )}
          </span>
        </li>
        {open && !st.reminder && (
          <li className="habit-form">
            <ReminderForm onDone={() => setOpen(false)} />
          </li>
        )}
        <li>
          <span aria-hidden>{guitar ? '🎸' : '🎹'}</span>
          <span>
            <b>Deixe à vista.</b>{' '}
            {guitar ? 'Violão fora da capa, num suporte perto de onde você fica.' : 'Teclado montado e ligado na tomada, com a tampa aberta.'} Ver o
            instrumento é o lembrete que mais funciona.
          </span>
        </li>
        {showInstall && (
          <li>
            <span aria-hidden>📲</span>
            <span>
              <b>Tenha o app na tela inicial.</b>{' '}
              {inst.canPrompt ? (
                <button className="link-btn" onClick={() => void promptInstall()}>
                  Instalar agora
                </button>
              ) : (
                'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.'
              )}
            </span>
          </li>
        )}
      </ul>
    </div>
  );
}
