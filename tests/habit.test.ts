import { describe, expect, it } from 'vitest';
import { buildIcs, firstOccurrence, googleCalendarUrl, rrule, type Reminder } from '../src/lib/calendar';
import { pickOfDay } from '../src/lib/daily';

const r: Reminder = { time: '20:30', days: 'todos', place: 'depois do jantar, na sala' };

describe('lembrete no calendário', () => {
  it('marca hoje se o horário ainda não passou, senão amanhã', () => {
    expect(firstOccurrence(r, new Date(2026, 11, 25, 10, 0)).getDate()).toBe(25);
    const d = firstOccurrence(r, new Date(2026, 11, 25, 21, 0));
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([26, 20, 30]);
  });

  it('dias úteis pulam o fim de semana', () => {
    // 26/12/2026 é sábado
    const d = firstOccurrence({ ...r, days: 'uteis' }, new Date(2026, 11, 25, 21, 0));
    expect(d.getDay()).toBe(1);
    expect(d.getDate()).toBe(28);
    expect(rrule({ ...r, days: 'uteis' })).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  });

  it('gera um .ics válido, com repetição, alarme e texto escapado', () => {
    const ics = buildIcs(r, 'violao', 'https://exemplo.app/#/', new Date(2026, 11, 25, 10, 0));
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-1)).toBe('END:VCALENDAR');
    expect(lines).toContain('DTSTART:20261225T203000');
    expect(lines).toContain('DTEND:20261225T203500');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain('LOCATION:depois do jantar\\, na sala');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('Violão');
  });

  it('monta o link do Google Agenda com datas e repetição', () => {
    const u = new URL(googleCalendarUrl(r, 'piano', 'https://exemplo.app/#/', new Date(2026, 11, 25, 10, 0)));
    expect(u.hostname).toBe('calendar.google.com');
    expect(u.searchParams.get('dates')).toBe('20261225T203000/20261225T203500');
    expect(u.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY');
    expect(u.searchParams.get('details')).toContain('https://exemplo.app/#/');
  });
});

describe('treino sem instrumento do dia', () => {
  it('é o mesmo o dia todo e varia entre dias', () => {
    const list = ['a', 'b', 'c'];
    expect(pickOfDay(list, '2026-12-25')).toBe(pickOfDay(list, '2026-12-25'));
    const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'].map((d) => pickOfDay(list, d));
    expect(new Set(week).size).toBeGreaterThan(1);
  });
});
