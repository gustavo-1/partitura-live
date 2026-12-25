/** Lembrete de prática no calendário da própria pessoa: sem servidor e sem permissão de notificação. */

export interface Reminder {
  /** horário local, "HH:MM" */
  time: string;
  days: 'todos' | 'uteis';
  /** onde/depois de quê (intenção de implementação), texto livre */
  place: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Próxima ocorrência (hoje, se o horário ainda não passou) respeitando os dias escolhidos. */
export function firstOccurrence(r: Reminder, now = new Date()): Date {
  const [h, m] = r.time.split(':').map(Number);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 0, m || 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  if (r.days === 'uteis') while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}

/** Data/hora "flutuante" (sem fuso): o calendário usa o fuso do aparelho. */
function stamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

export function rrule(r: Reminder): string {
  return r.days === 'uteis' ? 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' : 'RRULE:FREQ=DAILY';
}

export function reminderTitle(instrument: 'piano' | 'violao'): string {
  return `🎵 ${instrument === 'violao' ? 'Violão' : 'Teclado'}: 2 minutos`;
}

function details(r: Reminder, link: string): string {
  return [r.place ? `Combinado: ${r.place}.` : '', 'Bastam 2 minutos. Abra e toque:', link].filter(Boolean).join('\n');
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function buildIcs(r: Reminder, instrument: 'piano' | 'violao', link: string, now = new Date()): string {
  const start = firstOccurrence(r, now);
  const end = new Date(start.getTime() + 5 * 60_000);
  const utc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Partitura Live//Lembrete//PT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:pl-lembrete-${start.getTime()}@partitura-live`,
    `DTSTAMP:${utc}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    rrule(r),
    `SUMMARY:${icsEscape(reminderTitle(instrument))}`,
    `DESCRIPTION:${icsEscape(details(r, link))}`,
    r.place ? `LOCATION:${icsEscape(r.place)}` : '',
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(reminderTitle(instrument))}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

export function googleCalendarUrl(r: Reminder, instrument: 'piano' | 'violao', link: string, now = new Date()): string {
  const start = firstOccurrence(r, now);
  const end = new Date(start.getTime() + 5 * 60_000);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: reminderTitle(instrument),
    dates: `${stamp(start)}/${stamp(end)}`,
    details: details(r, link),
    recur: rrule(r),
  });
  if (r.place) q.set('location', r.place);
  try {
    q.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    /* sem fuso conhecido: o Google usa o da conta */
  }
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}

export function downloadIcs(text: string, name = 'lembrete-partitura-live.ics') {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
